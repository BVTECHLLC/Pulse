"""Synthetic mailbox tests. Run offline from the opspilot directory."""
from datetime import timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import email_filter as api
from app.core.deps import current_user
from app.core.db import Base, get_db
from app.models import Role, IntegrationConnection, M365Connection
from app.services import guardian as svc
from app.services.guardian_policy import decide, target, replies
from app.services.guardian_graph import Mail, MailFault, stamp


def message(sender="user@example.org", mid="m1", auth="pass", subject="Hello"):
    return {"id": mid, "from": {"emailAddress": {"address": sender}}, "subject": subject,
            "receivedDateTime": stamp(svc.now()-timedelta(seconds=15)),
            "parentFolderId": "inbox-id", "internetMessageHeaders": [
                {"name":"Authentication-Results","value":"spf=pass; dmarc="+auth+" action=none header.from="+sender.split("@")[-1]+";"}]}


class PolicyTest(unittest.TestCase):
    def setUp(self):
        self.s = {"rules": {}, "gov": True, "strict": True}

    def test_alignment(self):
        self.s["rules"]["user@example.org"] = "allow"
        self.assertEqual(decide(message(),self.s)[0], "keep")
        self.assertEqual(decide(message(auth="fail"),self.s)[0], "hold")
        m = message()
        m["internetMessageHeaders"] *= 2
        self.assertEqual(decide(m,self.s)[0], "hold")
        m["internetMessageHeaders"] = []
        self.assertEqual(decide(m,self.s)[0], "hold")

    def test_boundaries(self):
        self.s.update(strict=False, rules={"agency.gov":"block"})
        self.assertEqual(decide(message("x@sub.agency.gov"),self.s)[0],"block")
        self.assertEqual(decide(message("x@badagency.gov"),self.s)[0],"hold")
        self.assertEqual(decide(message("x@agency.gov.example"),self.s)[0],"keep")
        self.s["rules"]["x@agency.gov"]="allow"
        self.assertEqual(decide(message("x@agency.gov"),self.s)[0],"block")
        self.s["rules"]["x@other.gov"]="allow"
        self.assertEqual(decide(message("x@other.gov"),self.s)[0],"keep")

    def test_domains(self):
        self.s["rules"]["example.org"]="allow"
        self.assertEqual(decide(message("user@sub.example.org"),self.s)[0],"hold")
        self.assertEqual(decide(message(),self.s)[0],"keep")
        self.assertEqual(target("Jane@Example.ORG"),"jane@example.org")
        for value in ("gov","*.example.org","@gmail.com","a@b@c","x@user.com\nBcc:bad","x@foo/..", "x@y.1"):
            with self.assertRaises(ValueError):
                target(value)

    def test_replies(self):
        mb = "desk@business.example"
        m = message(mb,subject="Re: hello")
        m["toRecipients"]=[{"emailAddress":{"address":"user@example.org"}}]
        self.assertFalse(replies([m],mb))
        m["internetMessageHeaders"].append({"name":"In-Reply-To","value":"<x>"})
        self.assertEqual(set(replies([m],mb)),{"user@example.org"})
        self.assertFalse(replies([dict(m,bccRecipients=[{}])],mb))
        self.assertFalse(replies([dict(m,subject="Promotion")],mb))
        m["internetMessageHeaders"].append({"name":"List-Unsubscribe","value":"<test>"})
        self.assertFalse(replies([m],mb))

    def test_content(self):
        self.assertEqual(decide(message(),self.s)[0],"hold")
        self.assertEqual(decide(message(subject="SEO services"),self.s)[0],"block")
        self.s["rules"]["user@example.org"]="allow"
        self.assertEqual(decide(message(subject="SEO services"),self.s)[0],"hold")
        self.s["relays"]=["user@example.org"]
        self.assertEqual(decide(message(),self.s)[0],"hold")


class Fake:
    def __init__(self):
        self.items=[message()]
        self.moves=[]
        self.fail=False
    def inbox(self,*args):
        yield self.items, False
    def contacts(self,*args,**kw):
        return {"prior@example.org"}
    def move(self,mid,verdict):
        if self.fail:
            raise MailFault("denied")
        self.moves.append((mid,verdict))
        return True
    def folder(self,v):
        return "mail-"+v
    def queue(self):
        return []


class OwnerTest(unittest.TestCase):
    def setUp(self):
        engine=create_engine("sqlite://",connect_args={"check_same_thread":False},poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.db=Session(engine,expire_on_commit=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        self.mb="desk@business.example"
        self.cfg={"mailbox":self.mb,"tenant_id":"business.example","client_id":"mock","client_secret":"mock"}
        self.row=IntegrationConnection(provider="m365_mailbox",name="sample",enabled=True,config=self.cfg)
        self.db.add(self.row)
        self.db.commit()
        self.p=svc.add(self.db,0,self.mb,"test")
        self.s=svc.open_state(self.p)
        self.g=Fake()
        fake=patch.object(svc,"Mail",return_value=self.g)
        fake.start()
        self.addCleanup(fake.stop)
        app=FastAPI()
        app.include_router(api.router)
        self.owner=SimpleNamespace(role=Role.OWNER,email="ops@business.example")
        app.dependency_overrides[current_user]=lambda:self.owner
        app.dependency_overrides[get_db]=lambda:self.db
        self.api=TestClient(app)
        self.addCleanup(self.api.close)

    def post(self,op,**kwargs):
        args=dict(op=op,profile=self.p.id,rev=self.p.revision)
        args.update(kwargs)
        return self.api.post("/api/email-filter/action",json=args,headers={"X-Pulse-Guard":"1"})

    def test_console(self):
        self.assertIn("Inbox Guardian",self.api.get("/email-filter").text)
        self.assertNotIn(self.mb,self.api.get("/email-filter").text)
        self.assertEqual(self.api.get("/api/email-filter/state").json()["state"]["mode"],"preview")
        self.assertNotIn("client_secret",self.api.get("/api/email-filter/state").text)
        self.assertEqual(self.post("rule",target="user@example.org",value="allow").status_code,200)
        self.assertEqual(self.post("preview",target="user@example.org").json()["result"]["verdict"],"keep")
        self.assertNotIn("user@example.org",self.p.sealed)
        self.assertEqual(self.post("rule",target="user@example.org",value="remove").status_code,200)
        self.assertEqual(self.post("scan").json()["state"]["stats"]["hold"],1)
        self.assertEqual(self.g.moves,[])

    def test_guards(self):
        self.assertEqual(self.api.post("/api/email-filter/action",json={"op":"scan"}).status_code,403)
        self.assertEqual(self.post("scan",rev=999).status_code,409)
        self.assertEqual(self.post("scan",profile=999).status_code,404)
        self.assertEqual(self.post("rule",target="gov",value="allow").status_code,422)
        for role in (Role.TECH,Role.GUEST,Role.CLIENT_ADMIN,Role.CLIENT_VIEWER):
            self.owner.role=role
            self.assertEqual(self.api.get("/api/email-filter/state").status_code,403)
            self.assertEqual(self.post("scan").status_code,403)

    def test_retry_release(self):
        self.s["mode"]="live"
        self.g.fail=True
        svc.scan(self.db,self.p,self.s)
        self.assertEqual(self.s["error"],"denied")
        self.assertFalse(self.s["seen"])
        self.g.fail=False
        svc.scan(self.db,self.p,self.s)
        svc.scan(self.db,self.p,self.s)
        self.assertEqual(self.g.moves,[("m1","hold")])
        svc.release(self.g,self.s,"m1")
        svc.scan(self.db,self.p,self.s)
        self.assertEqual(self.g.moves,[("m1","hold"),("m1","keep")])

    def test_partial_access(self):
        self.s.update(learn=True, mode="live")
        with patch.object(self.g, "contacts", side_effect=MailFault("denied")):
            svc.scan(self.db,self.p,self.s)
            self.assertIn("Reply refresh failed",self.s["error"])
            self.assertEqual(self.g.moves,[("m1","hold")])

    def test_budget(self):
        self.g.items=[message(mid=str(i)) for i in range(23)]
        self.s["mode"]="live"
        svc.scan(self.db,self.p,self.s)
        self.assertEqual(len(self.g.moves),15)
        self.assertTrue(self.s["backlog"])
        svc.scan(self.db,self.p,self.s)
        self.assertEqual(len(self.g.moves),23)

    def test_new_mail_only(self):
        response=self.post("settings",mode="live",strict=True,learn=True,gov=True)
        self.assertEqual(response.status_code,200)
        self.assertEqual(self.post("learn").json()["state"]["replies"],["prior@example.org"])
        self.assertIsNotNone(self.post("scan").json()["state"]["error"])  # fake outside window
        self.assertFalse(self.g.moves)

    def test_isolation(self):
        self.db.add(M365Connection(client_id=77,tenant_id="tenant.example",status="connected"))
        self.db.commit()
        conn=self.db.query(M365Connection).first()
        result=self.post("create",connection=conn.id,mailbox="ops@tenant.example")
        self.assertEqual(result.status_code,200)
        self.assertEqual(result.json()["state"]["rules"],{})
        other=self.db.get(svc.Profile,result.json()["selected"])
        conn.tenant_id="changed.example"
        self.db.commit()
        with self.assertRaises(MailFault):
            svc.client(self.db,other)
        other.sealed=self.p.sealed
        with self.assertRaises(MailFault):
            svc.open_state(other)

    def test_release_guard(self):
        m=Mail("business.example",self.mb,"mock","mock")
        m.folder=lambda verdict:verdict
        with patch.object(m,"call",return_value={"parentFolderId":"sentitems"}) as calls:
            with self.assertRaises(MailFault):
                m.move("sample","keep")
            self.assertEqual(calls.call_count,1)
            self.assertFalse(m.move("sample","hold"))

    def test_pagination(self):
        m=Mail("business.example",self.mb,"mock","mock")
        with patch.object(m,"call",return_value={"value":[], "@odata.nextLink":"https://unrelated.example/other"}) as calls:
            with self.assertRaises(MailFault):
                list(m.inbox("a","b"))
            self.assertEqual(calls.call_count,1)

    def test_house_enrollment(self):
        cfg = dict(self.cfg, mailbox="help@bvtech.org")
        self.row.config=cfg
        self.db.delete(self.p)
        self.db.commit()
        with patch.object(svc,"get_settings",return_value=SimpleNamespace(
                is_prod=True, PUBLIC_BASE_URL="https://portal.bvtech.org")):
            with patch.object(self.g,"folder",return_value=None):
                svc.bootstrap(self.db)
                self.assertFalse(self.db.query(svc.Profile).count())
            svc.bootstrap(self.db)
            p=self.db.query(svc.Profile).one()
            s=svc.open_state(p)
            self.assertEqual(s["mode"],"live")
            self.assertTrue(s["learn"] and s["strict"] and s["gov"])
            m=message(cfg["mailbox"],auth="none")
            self.assertEqual(decide(m,s)[0],"hold")
            m["internetMessageHeaders"].append({"name":"X-MS-Exchange-Organization-AuthAs","value":"Internal"})
            self.assertEqual(decide(m,s)[0],"keep")
            self.assertEqual(decide(message("unknown@agency.gov"),s)[0],"hold")
            svc.set_mode(s,"off",True,True,False)
            svc.persist(self.db,p,s)
            svc.bootstrap(self.db)
            self.assertEqual(svc.open_state(self.db.query(svc.Profile).one())["mode"],"off")

    def test_unconfigured(self):
        with self.assertRaises(MailFault):
            svc.add(self.db,0,"other@business.example","test")
        with self.assertRaises(MailFault):
            svc.add(self.db,1234,"unknown@tenant.example","test")


if __name__ == "__main__":
    unittest.main()
