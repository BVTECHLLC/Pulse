"""All I/O is mocked, including website publication, delivery and notifications."""
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import Mock, patch

from app.services import (autopost, content_autopilot as engine, jp_site,
                          publication_week as policy, weekly_cyber)

MON = datetime(2026, 12, 21, 15, 35, tzinfo=timezone.utc)


class PublicationTests(unittest.TestCase):
    def test_calendar(self):
        self.assertFalse(policy.eligible("jp", date(2026, 12, 20), {}))
        self.assertFalse(policy.eligible("linkedin", date(2026, 12, 25), {}))
        self.assertTrue(policy.eligible("txplants", date(2026, 12, 25), {}))
        self.assertFalse(policy.eligible("news", date(2027, 1, 1), {"bvtech": "2026-12-28"}, force=True))
        self.assertTrue(policy.eligible("jp", date(2027, 1, 4), {"jp": "2026-12-28"}))
        lessons = [policy.lesson(MON.date() + timedelta(weeks=i)) for i in range(6)]
        self.assertEqual(len({p["text"] for p in lessons}), 6)
        for post in lessons:
            self.assertNotRegex(post["text"].lower(), r"yesterday|tomorrow|part \d")
            self.assertTrue(post["link"].startswith("https://bvtech.org/"))

    def test_weekly_runner_and_force_cap(self):
        cfg = {"enabled": True, "hour_utc": 14, "last": {}, "last_error": {},
               "channels": {ch: ch in policy.WEEKLY for ch in engine.CHANNELS}}
        runners = {ch: Mock(return_value=(True, "done")) for ch in engine.CHANNELS}
        with (patch.object(engine, "get_config", return_value=cfg),
              patch.object(engine, "_mark"), patch.object(engine, "_RUNNERS", runners),
              patch.object(engine, "email_daily_digest"), patch.object(jp_site, "configured", return_value=False),
              patch.object(autopost, "deliver_all_due", return_value=[]),
              patch.object(jp_site, "update_kev_ticker"),
              patch.object(weekly_cyber, "ensure_weekly_feature", return_value={"ok": True}) as report):
            for i in range(7):
                engine.run_daily(Mock(), MON + timedelta(days=i))
            engine.run_daily(Mock(), MON + timedelta(days=3), force=True)
            report.assert_called_once()
            runners["jp"].assert_called_once()
            runners["linkedin"].assert_called_once()
            runners["bvtech"].assert_not_called()
            engine.run_daily(Mock(), MON + timedelta(days=7))
            runners["bvtech"].assert_called_once()
            self.assertEqual(runners["linkedin"].call_count, 2)
            self.assertEqual(runners["jp"].call_count, 2)
            report.assert_called_once()

    def test_linkedin_delivery_is_independent_of_queue_dates(self):
        cfg = {"gap_hours": 20, "gbp_gap_hours": 168, "last": {"linkedin": "2026-12-20"}}
        with patch.object(autopost, "_last_posted_channel", return_value=MON):
            self.assertNotIn("linkedin", autopost._due_channels(None, cfg, MON + timedelta(days=2)))
            self.assertIn("linkedin", autopost._due_channels(None, cfg, MON + timedelta(days=7)))
            self.assertEqual(engine.public_receipts(None, cfg)["linkedin"], "2026-12-21")
        with patch.object(autopost, "_last_posted_channel", return_value=None):
            self.assertNotIn("linkedin", engine.public_receipts(None, cfg))

    def test_article_gate(self):
        post = {"title": "Test your restore process before a deadline",
                "html": "<h2>Check the backup</h2><p>Do better.</p>"}
        self.assertTrue(policy.article_problem(post))
        post["html"] = "<h2>Check</h2><h2>Verify</h2>" + "I helped a client. " * 100
        self.assertTrue(policy.article_problem(post))

    def test_feed_requires_recent_real_entries(self):
        with patch.object(jp_site, "_KEV_FEED", return_value=[
                {"cveID": "CVE-2026-10001", "dateAdded": "2026-12-14"}]):
            self.assertIsNone(weekly_cyber.weekly_post(None, MON))
