"""All mail, source checks and content providers here are offline fixtures."""
import base64
import hashlib
import os
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import MagicMock, patch
from datetime import datetime, timezone, timedelta
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.models import CrmContact, CrmActivity
from app.services import (houston_partners as p, outreach_guard as guard, secure_config,
                          outbound, deliverability, campaigns, activity_report as report, ai)

NOW = datetime(2027,1,4,16,0,tzinfo=timezone.utc)
DAY = NOW.replace(hour=7)
ROW = dict(email="info@fixture-houston.com",name="Test Networks",category="network",
           url="https://fixture-houston.com/contact", detail="Commercial Wi-Fi")


class PartnerTests(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        self.enterContext(patch.dict(os.environ, {"PULSE_OUTBOUND":"live","PULSE_ACTIVITY_REPORT":"on"}))
        self.enterContext(patch.object(report,"get_settings",return_value=SimpleNamespace(ENV="production")))
        self.enterContext(patch.object(guard,"_now",return_value=NOW))
        self.enterContext(patch.object(deliverability,"is_sendable",return_value=(True,"ok")))
        self.enterContext(patch.object(ai,"_providers",return_value=[]))
        secure_config.upsert_platform(self.db,"m365_mailbox","mail","System",{"mailbox":p.BOX})
        outbound.save_config(self.db,enabled=True,target=10,sender=p.BOX,
                             physical_address="100 Example Road, Test, TX 77000")
        guard._save(self.db,dict(mailbox=p.BOX,checked=NOW.isoformat(),
                     prior={"example":"prior_contact"},domains={},attempts=[]))
        self.graph = MagicMock()
        self.enterContext(patch.object(outbound,"_graph_and_mailbox",return_value=(self.graph,p.BOX)))
        self.send = MagicMock()

    def run_batch(self,at=NOW):
        return outbound.run_all_campaigns(self.db,self.send,at,scheduled=True)

    def test_exact_directory_only(self):
        raw = (",".join(ROW)+"\r\n"+",".join(ROW.values())+"\r\n").encode()
        me = {"emailAddress":{"address":p.BOX}}
        msg = dict(id="id",subject=p.SUBJECT,hasAttachments=True,from_=me,toRecipients=[me],isDraft=False)
        msg["from"] = msg.pop("from_")
        att = dict(name=p.FILE,contentBytes=base64.b64encode(raw).decode())
        self.graph._get.side_effect = [{"value":[msg]},{"value":[att]}]*2
        with self.assertRaises(ValueError):
            p.read_directory(self.graph)
        with patch.object(p,"DIGEST",hashlib.sha256(raw).hexdigest()):
            self.assertEqual(p.read_directory(self.graph),[ROW])

    def test_one_intro_no_crossover(self):
        p._store(self.db,[ROW,ROW],NOW)
        p._store(self.db,[ROW],NOW)
        self.assertEqual(self.db.query(CrmContact).count(),1)
        self.assertFalse(campaigns.select_contacts(self.db,ids=None,status=None,market=None,channel="email"))
        self.assertEqual(self.run_batch()["sent"],1)
        address,subject,body = self.send.call_args.args
        self.assertEqual(address,ROW["email"])
        self.assertIn("Houston",subject)
        for field in ("Wi-Fi","San Antonio","Test Networks","Reply STOP","77000","advertisement","https://"):
            self.assertIn(field,body)
        self.assertEqual(self.run_batch(NOW+timedelta(minutes=15))["sent"],0)
        self.send.assert_called_once()
        self.assertTrue(guard._read(self.db)["quality"][0]["accepted"])
        self.assertEqual(self.db.query(CrmActivity).filter_by(type="email").one().meta["campaign"],p.KEY)

    def test_stale_history_and_dnc(self):
        p._store(self.db,[ROW],NOW)
        self.assertEqual(self.run_batch(NOW+timedelta(hours=1))["sent"],0)
        self.db.query(CrmContact).one().do_not_contact=True
        self.db.commit()
        self.assertEqual(self.run_batch()["sent"],0)
        self.send.assert_not_called()

    def test_suppressed_alias_and_existing_crm(self):
        self.db.add(CrmContact(name="other",email="sales@fixture-houston.com",do_not_contact=True))
        self.db.commit()
        p._store(self.db,[ROW],NOW)
        self.assertEqual(p.summary(self.db)["added"],0)
        self.assertEqual(self.run_batch()["sent"],0)

    def test_identity_changes_do_not_send(self):
        p._store(self.db,[ROW],NOW)
        self.db.query(CrmContact).one().email="sales@fixture-other.com"
        self.db.commit()
        self.assertEqual(self.run_batch()["sent"],0)

    def test_another_mailbox_keeps_its_regular_work(self):
        other = "office@example.org"
        outbound.save_config(self.db,sender=other)
        record = guard._read(self.db)
        record["mailbox"] = other
        guard._save(self.db,record)
        secure_config.upsert_platform(self.db,"m365_mailbox","mail","System",{"mailbox":other})
        self.db.add(CrmContact(name="Fixture Co",email="info@fixture-other.com",status="new",
                               market="houston",tags=["outreach:approved"]))
        self.db.commit()
        result = self.run_batch()
        self.assertNotIn(p.KEY,result["per_campaign"])
        self.assertEqual(result["sent"],1)

    def test_weekends_disabled_unconfirmed(self):
        p._store(self.db,[ROW],NOW)
        self.assertFalse(outbound.select_due(self.db,NOW-timedelta(days=1),
                        campaign_key=p.KEY,scheduled=True))
        outbound.save_config(self.db,campaigns={p.KEY:False})
        self.assertEqual(self.run_batch()["sent"],0)
        outbound.save_config(self.db,campaigns={p.KEY:True})
        self.send.side_effect=TimeoutError
        self.assertEqual(self.run_batch()["failed"],1)
        self.assertEqual(self.run_batch(NOW+timedelta(minutes=15))["sent"],0)
        self.send.assert_called_once()

    def test_report_daily_once_to_owner(self):
        self.graph._get.return_value={"value":[]}
        self.assertEqual(report.tick(self.db,DAY),"accepted")
        self.assertEqual(report.tick(self.db,DAY),"accepted")
        self.graph.send_mail.assert_called_once()
        sender,recipients,subject,body = self.graph.send_mail.call_args.args
        self.assertEqual((sender,recipients),(p.BOX,[p.BOX]))
        self.assertEqual(subject,"BVTech daily activity | 2027-01-03")
        self.assertIn("Microsoft 365 Sent Items",body)
        self.assertNotIn("counts unknown",body)

    def test_uncertainty_blocks_replays(self):
        self.graph._get.return_value={"value":[]}
        self.graph.send_mail.side_effect=TimeoutError
        for _ in range(2):
            self.assertEqual(report.tick(self.db,DAY),"unconfirmed")
        self.graph.send_mail.assert_called_once()

    def test_backup_and_wrong_mailbox(self):
        self.graph._get.return_value={"value":[{"subject":report.PREFIX+"2027-01-03","isDraft":False,
                                     "toRecipients":[{"emailAddress":{"address":p.BOX}}]}]}
        self.assertEqual(report.tick(self.db,DAY),"already_sent")
        with patch.object(guard,"_mailbox",return_value="unrelated@example.org"):
            self.assertEqual(report.tick(self.db,DAY),"inactive")
        self.graph.send_mail.assert_not_called()
