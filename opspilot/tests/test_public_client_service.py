"""Synthetic tenants only. Card processor, calendars and email have no network access."""
import hashlib
import hmac
import json
import time
import unittest
from datetime import timedelta
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.db import Base, get_db
from app.core.deps import current_user
from app.api.routes import payments, service_windows, tickets, invoices, resources
from app.models import (Client, Document, Invoice, InvoiceStatus, Payment, Role,
    ServiceNotice, SupportTicket, TicketStatus, User)
from app.services import client_service as svc, secure_config, stripe_pay, suppression


class Clients(unittest.TestCase):
    def setUp(self):
        self.sandbox = self.enterContext(patch.object(stripe_pay, "sandbox_enabled",return_value=True))
        self.engine = create_engine("sqlite://",poolclass=StaticPool,connect_args={"check_same_thread":False})
        Base.metadata.create_all(self.engine)
        self.db = db = Session(self.engine, expire_on_commit=False, autoflush=False)
        for cid in (1,2):
            db.add(Client(id=cid,name=f"Example {cid}"))
            db.add(Invoice(id=cid,client_id=cid,status=InvoiceStatus.SENT,total=85,currency="USD"))
        self.users = [User(id=i+1, email=f"person{i}@example.org",password_hash="fake",client_id=cid,role=role)
            for i,(role,cid) in enumerate([(Role.CLIENT_ADMIN,1),(Role.CLIENT_ADMIN,2),(Role.CLIENT_VIEWER,1),
                                         (Role.TECH,None),(Role.GUEST,None)])]
        db.add_all(self.users)
        db.commit()
        self.actor = self.users[0]
        secure_config.upsert_platform(db,"stripe","Stripe","payments",{"secret_key":"sk_test_mock","webhook_secret":"whsec_fixture"})
        app = FastAPI()
        for mod in (payments,service_windows,tickets,invoices,resources):
            app.include_router(mod.router)
        app.dependency_overrides[get_db] = lambda: db
        app.dependency_overrides[current_user] = lambda: self.actor
        self.c = TestClient(app)
        self.root = "/api/service/invoice/1"
        self.card = "/api/payments/invoices/1/checkout"

    def tearDown(self):
        self.c.close()
        self.db.close()
        self.engine.dispose()

    def webhook(self, *, live=False, **change):
        obj = dict(id="cs_test_A",mode="payment",metadata={"invoice_id":"1"},client_reference_id="1",
                   payment_status="paid",amount_total=8500,currency="usd")
        raw = json.dumps(dict(type="checkout.session.completed",livemode=live,data={"object":{**obj,**change}})).encode()
        stamp = str(int(time.time()))
        signature = hmac.new(b"whsec_fixture",stamp.encode()+b"."+raw,hashlib.sha256).hexdigest()
        return self.c.post("/api/payments/webhook",content=raw,headers={"stripe-signature":f"t={stamp},v1={signature}"})

    def test_test_credentials_do_not_unlock_real_ledger(self):
        self.sandbox.return_value = False
        self.assertFalse(self.c.get("/api/payments/invoices/1/options").json()["stripe"])
        self.assertEqual(self.c.post(self.card).status_code,503)
        self.assertEqual(self.webhook().status_code,503)
        self.assertEqual(self.db.query(Payment).count(),0)

    def test_checkout(self):
        first = dict(id="cs_test_A",url="https://checkout.stripe.com/c/pay/test")
        with patch.object(stripe_pay,"_post",return_value=first) as create, patch.object(stripe_pay,
                "existing_session",return_value=dict(**first,status="open",amount_total=8500,currency="usd",client_reference_id="1")):
            for index in (1,2,4):
                self.actor = self.users[index]
                self.assertIn(self.c.post(self.card).status_code,(403,404))
                self.assertIn(self.c.get(self.root).status_code,(403,404))
            self.actor=self.users[0]
            for status in (InvoiceStatus.DRAFT, InvoiceStatus.VOID, InvoiceStatus.PAID):
                self.db.get(Invoice,1).status=status
                self.db.commit()
                self.assertIn(self.c.post(self.card).status_code,(404,409))
            self.db.get(Invoice,1).status=InvoiceStatus.SENT
            self.db.commit()
            for _ in range(2):
                r=self.c.post(self.card,headers={"x-forwarded-host":"other.example"})
                self.assertEqual(r.status_code,200,r.text)
            create.assert_called_once()
            self.assertIn("/invoice/1?checkout=return",create.call_args.args[2]["success_url"])
            self.assertNotIn("other.example",create.call_args.args[2]["success_url"])
            self.assertEqual(self.webhook(payment_status="unpaid").json()["ignored"],"awaiting_settlement")
            for change in [dict(live=True),dict(currency="eur"),dict(amount_total=0),dict(amount_total=100),
                           dict(id="cs_unknown"),dict(client_reference_id="2")]:
                self.assertIn(self.webhook(**change).status_code,(400,409))
            self.assertEqual(self.db.query(Payment).count(),0)
            self.assertTrue(self.webhook().json()["reconciled"])
            self.assertFalse(self.webhook().json()["reconciled"])
            self.assertEqual(self.db.query(Payment).count(),1)
            self.assertEqual(self.db.query(ServiceNotice).filter_by(kind="paid").count(),1)

    @patch.object(service_windows,"check_free")
    def test_appointment(self, calendar_check):
        from icalendar import Calendar
        day=(svc.now().astimezone(svc.CT)+timedelta(days=3)).replace(hour=11,minute=0,second=0,microsecond=0)
        while day.weekday()>4:
            day+=timedelta(days=1)
        data={"slot":day.strftime("%Y-%m-%dT%H:%M")}
        self.assertEqual(self.c.post(self.root+"/offer",json=data).status_code,403)
        self.actor=self.users[3]
        with patch.object(service_windows,"check_free"):
            r=self.c.post(self.root+"/offer",json=data)
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(self.c.post("/api/service/invoice/2/offer",json=data).status_code,409)
        busy=self.c.get("/api/service/busy").json()
        self.assertEqual(set(busy),{"reserved"})
        choice={"slot":busy["reserved"][0],"review":True}
        self.actor=self.users[0]
        self.assertEqual(self.c.post(self.root+"/book",json=choice).status_code,409)
        self.assertEqual(self.webhook().status_code,409)
        first = dict(id="cs_test_A",url="https://checkout.stripe.com/c/pay/test")
        with patch.object(stripe_pay, "_post", return_value=first):
            self.assertEqual(self.c.post(self.card).status_code,200)
        self.assertEqual(self.webhook().status_code,200)
        self.actor=self.users[1]
        self.assertEqual(self.c.post(self.root+"/book",json=choice).status_code,404)
        self.actor=self.users[0]
        r=self.c.post(self.root+"/book",json=choice)
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(self.c.post(self.root+"/book",json=choice).json(),r.json())
        self.assertEqual(self.db.query(SupportTicket).count(),1)
        self.assertEqual(self.db.query(Document).count(),4)
        ics=self.c.get(self.root+"/calendar.ics")
        self.assertEqual(Calendar.from_ical(ics.content).walk("VEVENT")[0].decoded("dtstart"),day)
        self.assertEqual(self.db.query(ServiceNotice).count(),6)
        self.actor=self.users[3]
        self.assertEqual(self.c.post(self.root+"/withdraw",json=choice).status_code,409)

    def test_notification(self):
        u=self.users[0]
        t=SupportTicket(client_id=1,created_by_user_id=u.id,subject="Support",status=TicketStatus.OPEN)
        db=self.db
        db.add(t)
        db.flush()
        svc.on_resolution(db,t)
        self.assertFalse(db.query(ServiceNotice).first())
        svc.enqueue(db,"review",u,t.id,state="consented")
        self.actor=self.users[3]
        for status,expected in [("resolved","waiting"),("open","consented"),("closed","waiting")]:
            r=self.c.patch(f"/api/tickets/{t.id}",json={"status":status})
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(db.query(ServiceNotice).one().state,expected)
        n=db.query(ServiceNotice).one()
        n.due=svc.now()-timedelta(seconds=2)
        t.csat_rating=-1
        db.commit()
        self.assertIn("https://bvtech.org/review/",svc.prepare(db,n)[2])
        suppression.suppress(db,u.email)
        self.assertIsNone(svc.prepare(db,n))
        svc.welcome(db,u)
        db.commit()
        with patch.object(svc,"mailbox",return_value={"mailbox":"disabled"}),patch.object(svc,"deliver",return_value=False) as send:
            for _ in range(2):
                svc.process(db)
            send.assert_called_once()
            self.assertEqual(db.query(ServiceNotice).filter_by(kind="welcome").one().state,"uncertain")
            self.assertEqual(n.state,"skipped")

    def test_materials(self):
        u=self.users[0]
        svc.seed_guides(self.db,1)
        svc.seed_guides(self.db,1)
        self.assertEqual(self.db.query(Document).count(),4)
        self.assertEqual(self.c.get("/api/service/readiness").status_code,403)
        self.assertEqual(len(self.c.get("/api/service/start").json()["guides"]),4)
        svc.welcome(self.db,u)
        u.is_active=False
        self.assertIsNone(svc.prepare(self.db,self.db.query(ServiceNotice).one()))

    def test_org_setup(self):
        self.actor=self.users[3]
        payload={"name":"Training","contact_email":"ops@green-grove-test.org","verified_sso_admin":True}
        url="/api/clients/onboard"
        with patch.object(svc.email,"send_invite",side_effect=AssertionError("unexpected email")):
            self.assertEqual(self.c.post(url,json={**payload,"contact_email":"a@gmail.com"}).status_code,409)
            result=self.c.post(url,json=payload)
            self.assertEqual(result.status_code,201,result.text)
            self.assertIsNone(result.json()["temp_password"])
            self.assertTrue(result.json()["welcome_queued"])
            self.assertEqual(self.c.post(url,json={**payload,"contact_email":"b@green-grove-test.org"}).status_code,409)
        self.assertEqual(self.db.query(ServiceNotice).count(),1)
        self.assertEqual(self.db.query(Document).count(),4)
        self.assertEqual(self.c.get("/api/service/readiness").json()["catalog"]["total"],193)

    def test_roster(self):
        self.db.get(Client,1).sso_domains=["clientalpha.org"]
        self.db.commit()
        addr="staff@clientalpha.org"
        payload={"approved":True,"emails":[addr,addr.upper()]}
        url="/api/service/team/1"
        self.assertEqual(self.c.post(url,json=payload).status_code,403)
        self.actor=self.users[3]
        for bad in (dict(approved=False),dict(emails=[addr,"anyone@other.org"])):
            self.assertEqual(self.c.post(url,json={**payload,**bad}).status_code,409)
        self.assertEqual(self.db.query(ServiceNotice).count(),0)
        self.assertEqual(self.c.post(url,json=payload).json(),{"created":1,"existing":0})
        self.assertEqual(self.c.post(url,json=payload).json(),{"created":0,"existing":1})
        self.assertEqual(self.db.query(ServiceNotice).count(),1)
        member=self.db.query(User).filter_by(email=addr).one()
        self.assertEqual((member.role,member.client_id),(Role.CLIENT_VIEWER,1))
        self.db.get(Client,2).sso_domains=["clientalpha.org"]
        self.db.commit()
        self.assertEqual(self.c.post(url,json=payload).status_code,409)
