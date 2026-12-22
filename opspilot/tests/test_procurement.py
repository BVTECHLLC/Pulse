from datetime import datetime, timezone, timedelta
from unittest import TestCase
from unittest.mock import patch
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.core.db import Base
from app.services import procurement as p, outbound, outreach_guard
from app.models import CrmContact

NOW = datetime(2026,12,22,0,30,tzinfo=timezone.utc)


class FormalBids(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine))
        self.enterContext(patch("socket.socket.connect",side_effect=AssertionError("network")))
        self.enterContext(patch.dict(p.os.environ,{"PULSE_PROCUREMENT":"on", "PULSE_PROSPECT":"on"}))

    def test_official_sources_expire_and_cannot_supply_untrusted_links(self):
        snap = p.snapshot(self.db,NOW)
        self.assertEqual(len(snap["items"]),4)
        self.assertEqual(snap["items"][0]["city"],"Houston")
        self.assertEqual(snap["state"],"pending")
        self.assertEqual(len(p.snapshot(self.db,NOW+timedelta(days=54))["items"]),0)
        for bad in ("https://example.org/", "https://publicdata.usac.org@bad.example/path",
                    "https://publicdata.usac.org/EPC/Prd/Form470/270008021/../foo.pdf"):
            self.assertTrue(p._official(bad,"270008021").startswith(p.BASE))
        self.assertEqual(p._official({"url":p.NOTICES[1][-1]},"270008021"),p.NOTICES[1][-1])

    def test_scope_separation_dedup_expiry_and_outage(self):
        bcols = ["application_number","billed_entity_name","billed_entity_city","billed_entity_state",
                 "certified_date_time","application_status","email","form_pdf"]
        scols = ["application_number","function","service_type","email"]
        def meta(cols):
            return {"columns":[{"fieldName":k} for k in cols]}
        def basic(n,city="Houston",status="Certified"):
            return dict(application_number=n,billed_entity_name="School "+n,billed_entity_city=city,
                        billed_entity_state="TX", certified_date_time="2026-12-13T18:56:00",
                        application_status=status,email="never@example.org")
        base = [basic("270000001"),basic("270000002","Dallas"),basic("270000003","Austin"),
                basic("270002167",status="Canceled"),basic("270000004","Katy")]
        def serve(n,fn):
            return {"application_number":n,"function":fn,"email":"never@example.org"}
        services = [serve("270000001","Cabling")]*2 + [serve("270000003","Firewall"),
                    serve("270000002","Switches"),serve("270000004","Other")]
        with patch.object(p,"_read",side_effect=[meta(bcols),base,meta(scols),services]) as read:
            p.refresh(self.db,NOW)
            p.refresh(self.db,NOW+timedelta(minutes=10))
            self.assertEqual(read.call_count,4)
            self.assertNotIn("email",str(read.call_args_list))
        snap = p.snapshot(self.db,NOW)
        self.assertEqual(snap["feed_count"],2)
        self.assertNotIn("Dallas",str(snap))
        self.assertNotIn("YES Prep",str(snap))
        self.assertNotIn("@",str(snap))
        self.assertEqual(snap["items"][-2]["city"],"Houston")
        self.assertEqual(snap["items"][-1]["due"],"")
        self.assertEqual(self.db.query(CrmContact).count(),0)
        with patch.object(p,"_read",side_effect=TimeoutError()):
            p.refresh(self.db,NOW+timedelta(days=1))
        self.assertEqual(p.snapshot(self.db,NOW+timedelta(days=1))["state"],"partial")
        self.assertEqual(p.snapshot(self.db,NOW+timedelta(days=60))["items"],[])

    def test_disabled_before_opening_and_schema_failures(self):
        with patch.object(p,"_read",return_value={}) as read:
            p.refresh(self.db,NOW+timedelta(hours=8))
            with patch.dict(p.os.environ,{"PULSE_PROSPECT":"off"}):
                p.refresh(self.db,NOW)
            read.assert_not_called()
            p.refresh(self.db,NOW)
        self.assertEqual(p.snapshot(self.db,NOW)["state"],"unavailable")

    def test_private_status_matches_stored_ceiling(self):
        from app.api.routes.campaigns import outbound_status
        from fastapi import Response
        outbound.save_config(self.db,target=36)
        with patch.object(outbound,"resolve_send_fn",return_value=(None,"offline")):
            headers=Response()
            s=outbound_status(headers,db=self.db,user=None)
            self.assertEqual(headers.headers["cache-control"],"private, no-store")
            self.assertEqual(s["config"]["target"],36)
            self.assertEqual(s["outreach_history"]["ceiling"],36)
            self.assertEqual(s["outreach_history"]["daily_limit"],10)
