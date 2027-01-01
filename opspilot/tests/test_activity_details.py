"""Offline regressions for the Central-day Pulse activity log."""
from datetime import date, datetime, timedelta, timezone
import json
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.models import (BlogPost, CrmActivity, CrmContact, IntegrationConnection,
                        SchedulerRun, ServiceNotice, SocialPost)
from app.services import activity_details as details, publication_board

DAY = date(2026, 12, 31)
WHEN = datetime(2027, 1, 1, 5, 59, 58, tzinfo=timezone.utc)


class DailyDetailsTests(unittest.TestCase):
    def setUp(self):
        self.network = self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        self.board = self.enterContext(patch.object(publication_board, "snapshot", return_value={
            "channels": [{"key": "linkedin", "state": "queued", "queued": 2,
                          "next_title": "DO_NOT_PRINT", "blocker": "DO_NOT_PRINT"}]}))

    def config(self, provider, cfg):
        self.db.add(IntegrationConnection(provider=provider, name=provider, config=cfg))

    def report(self):
        self.db.commit()
        with patch.object(self.db, "commit", side_effect=AssertionError("no commit")) as commit:
            report = "\n".join(details.lines(self.db, DAY))
            commit.assert_not_called()
        self.network.assert_not_called()
        self.assertNotIn("DO_NOT_PRINT", report)
        return report

    def test_dst_and_central_day(self):
        for day, hours in ((date(2027, 3, 14), 23), (date(2027, 11, 7), 25), (DAY, 24)):
            start, end = details._bounds(day)
            self.assertEqual(end - start, timedelta(hours=hours))
            self.assertTrue(details._today(start, day))
            self.assertFalse(details._today(end, day))
            self.assertFalse(details._today(start - timedelta(seconds=1), day))
        self.assertEqual(details._clock(WHEN.replace(tzinfo=None)), "23:59:58 CST")

    def test_crm_submission_hold_failure_and_legacy_reply(self):
        self.db.add(CrmContact(id=17, name="DO_NOT_PRINT", company="Repair Shop", email="sales@repair.example"))
        def record(kind, channel="houston_partner", direction="outbound", stamp=WHEN):
            self.db.add(CrmActivity(contact_id=17, created_at=stamp, direction=direction,
                         type="email" if kind in ("sent", "reply") else "note",
                         meta={"campaign": channel, "kind": kind, "editor": "groq", "example": "repair"},
                         body="DO_NOT_PRINT",
                         subject="Houston overflow" if kind == "sent" else "DO_NOT_PRINT"))
        for kind in ("sent", "invitation_hold", "failed", "unconfirmed"):
            record(kind)
        record("reply", "bvtech_acq", "inbound", WHEN + timedelta(seconds=1))
        record("sent", stamp=WHEN + timedelta(seconds=2))
        record("sent", stamp=WHEN - timedelta(days=1))
        text = self.report()
        self.assertIn("Houston IT partners — 1 failed, 1 held, 1 reply, 1 submitted, 1 unconfirmed", text)
        self.assertIn("sales@repair.example · Repair Shop · Houston overflow", text)
        self.assertIn("MSP clients — 0 recorded", text)
        self.assertIn("matched by prior contact", text)
        self.assertIn("example selected by Groq (repair)", text)
        self.assertEqual(text.count("Houston overflow"), 1)
        self.assertNotIn("counts unknown", text)

    def test_directory_import_is_not_a_submission(self):
        from app.services import houston_partners
        self.config(houston_partners.SOURCE, {"state": "imported", "reviewed": 4, "added": 1,
                    "skipped": {"protected": 2, "existing": 1}, "private_ids": "DO_NOT_PRINT"})
        self.db.add(CrmContact(name="Test", status="prospect", source=houston_partners.SOURCE))
        text = self.report()
        self.assertIn("4 reviewed · 1 imported", text)
        self.assertIn("2 protected", text)
        self.assertIn("1 prospect", text)
        self.assertIn("Houston IT partners — 0 recorded", text)

    def test_scheduler_counts_are_separate_from_actual_crm_entries(self):
        for eligible in (0, 1):
            self.db.add(SchedulerRun(ran_at=WHEN, source="auto", ok=True, summary=json.dumps({
                "partner_directory": "imported",
                "outbound": {"per_campaign": {"houston_partner": {"eligible": eligible, "sent": eligible,
                                                                   "plan": "DO_NOT_PRINT"}}}})))
        text = self.report()
        self.assertIn("Houston IT partners — 0 recorded", text)
        self.assertIn("Houston IT partners · 2 checks · 1 without eligible contacts · 1 submitted", text)
        self.assertIn("partner directory · imported · 2 times", text)

    def test_private_queue_distinguishes_reservation_from_transport(self):
        stamp = WHEN.isoformat()
        items = [{"status": s, "reserved_at": stamp, "updated_at": stamp, "email": "private@group.example",
                  "organization": "DO_NOT_PRINT", "consent_ref": "DO_NOT_PRINT", "source_url": "DO_NOT_PRINT",
                  "reason": "permission_changed"} for s in ("reserved", "held", "uncertain", "accepted")]
        self.config("email_suppression", {"emails": {"private@group.example": {"ts": stamp, "src": "m365_stop"}}})
        with patch.object(details.observer_delivery, "_read", return_value=items), patch.object(
                details.observer_responses, "snapshot", return_value={"complete": True,
                "addresses": {"private@group.example": {"stop_at": stamp}}}):
            text = self.report()
        self.assertIn("2 transport attempts", text)
        self.assertIn("1 provider accepted", text)
        self.assertIn("1 reserved only", text)
        self.assertIn("1 held", text)
        self.assertIn("1 opt-out", text)
        self.assertNotIn("private@", text)
        self.assertIn("***@group.example · m365 stop", text)

    def test_publication_receipts_and_deduplication(self):
        stamp = WHEN.isoformat()
        self.config("daily_site_editions", {
            "bvtech": {"day": str(DAY), "title": "Manage backups", "state": "live",
                       "slug": "manage-backups", "verified_at": stamp},
            "news": {"day": str(DAY), "title": "Daily KEV", "state": "committed", "slug": "kev-news"},
            "autumn": {"day": str(DAY), "state": "retry", "pending": {"title": "DO_NOT_PRINT"},
                       "issue": "archive_write"}})
        self.config("site_daily_guard", {"bvtech.org": {"at": stamp, "title": "Manage backups"}})
        self.db.add(BlogPost(title="Manage backups", url="https://bvtech.org/blog/manage-backups",
                             created_at=WHEN, status="posted"))
        self.db.add(SocialPost(channels=["linkedin"], posted_at=WHEN, status="posted",
                               body="New post\nDO_NOT_PRINT", result="linkedin=urn:li:share:123456789"))
        self.db.add(SocialPost(channels=["linkedin", "google_business"], posted_at=WHEN,
                               status="posted", body="Several destinations", result="DO_NOT_PRINT"))
        self.db.add(SocialPost(channels=["linkedin"], created_at=WHEN, status="failed",
                               body="DO_NOT_PRINT", result="DO_NOT_PRINT"))
        self.config("seo_boost", {"submissions": [{"at": stamp, "site": "bvtech", "count": 3, "code": 202}]})
        text = self.report()
        self.assertEqual(text.count("Manage backups"), 1)
        self.assertIn("public page verified", text)
        self.assertIn("public check pending · Daily KEV · https://bvtech.org/blog/kev-news", text)
        self.assertIn("retry · archive write", text)
        self.assertIn("https://www.linkedin.com/feed/update/urn:li:share:123456789/", text)
        self.assertIn("accepted by at least one destination", text)
        self.assertIn("current state failed", text)
        self.assertIn("LinkedIn · queued · 2 queued", text)
        self.assertIn("HTTP 202 · 3 URLs", text)
        self.assertEqual(details._public_url("https://bvtech.org@elsewhere.example/secret"), "")
        self.assertEqual(details._public_url("https://bvtech.org/blog/demo?x=DO_NOT_PRINT"),
                         " · https://bvtech.org/blog/demo")

    def test_errors_do_not_hide_the_rest_or_expose_provider_text(self):
        self.db.add(ServiceNotice(key="DO_NOT_PRINT", kind="welcome", state="accepted",
                                  client_id=1, user_id=2, source_id=1, changed=WHEN))
        self.db.add(SchedulerRun(ran_at=WHEN, source="auto", ok=False, summary=json.dumps({
            "failed_jobs": ["outbound"], "error": "DO_NOT_PRINT",
            "outbound": {"reason": "mailbox_restricted", "failed": 1, "detail": "DO_NOT_PRINT"},
            "observer_delivery": {"reason": "outside_send_window"}})))
        self.db.add(SchedulerRun(ran_at=WHEN, source="manual", ok=False, summary="DO_NOT_PRINT"))
        self.board.side_effect = RuntimeError("DO_NOT_PRINT")
        with patch.object(details.observer_delivery, "_read", side_effect=ValueError("DO_NOT_PRINT")):
            text = self.report()
        self.assertIn("Court invitations unavailable · counts unknown", text)
        self.assertIn("Publishing status unavailable · counts unknown", text)
        self.assertIn("1 automatic · 1 manual · 2 failed or incomplete", text)
        self.assertIn("outbound · mailbox restricted", text)
        self.assertIn("observer delivery · outside send window", text)
        self.assertIn("welcome · accepted", text)
