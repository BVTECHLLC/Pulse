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
        self.assertTrue(policy.eligible("linkedin", date(2026, 12, 25), {}))
        self.assertTrue(policy.eligible("txplants", date(2026, 12, 25), {}))
        self.assertFalse(policy.eligible("news", date(2027, 1, 1), {"bvtech": "2026-12-28"}, force=True))
        self.assertTrue(policy.eligible("jp", date(2027, 1, 4), {"jp": "2026-12-28"}))
        lessons = [policy.lesson(MON.date() + timedelta(weeks=i)) for i in range(18)]
        self.assertEqual(len({p["text"] for p in lessons}), 18)
        for post in lessons:
            self.assertNotRegex(post["text"].lower(), r"yesterday:|yesterday was|tomorrow|part \d")
            self.assertTrue(post["link"].startswith("https://bvtech.org/"))

    def test_weekly_runner_and_force_cap(self):
        cfg = {"enabled": True, "hour_utc": 14, "last": {}, "last_error": {},
               "channels": {ch: ch in policy.WEEKLY | {"linkedin"} for ch in engine.CHANNELS}}
        runners = {ch: Mock(return_value=(True, "done")) for ch in engine.CHANNELS}
        with (patch.object(engine, "get_config", return_value=cfg),
              patch.object(engine, "_mark"), patch.object(engine, "_RUNNERS", runners),
              patch.object(engine, "email_daily_digest"), patch.object(jp_site, "configured", return_value=False),
              patch.object(autopost, "deliver_all_due", return_value=[]),
              patch.object(jp_site, "update_kev_ticker"),
              patch.object(weekly_cyber, "ensure_weekly_feature", return_value={"ok": True}) as report):
            for i in range(7):
                engine.run_daily(Mock(), MON + timedelta(days=i))
            engine.run_daily(Mock(), MON + timedelta(days=6), force=True)
            report.assert_not_called()
            runners["jp"].assert_called_once()
            self.assertEqual(runners["linkedin"].call_count, 5)
            runners["bvtech"].assert_called_once()
            engine.run_daily(Mock(), MON + timedelta(days=7))
            runners["bvtech"].assert_called_once()
            self.assertEqual(runners["linkedin"].call_count, 6)
            self.assertEqual(runners["jp"].call_count, 2)
            report.assert_called_once()

    def test_linkedin_delivery_is_independent_of_queue_dates(self):
        cfg = {"gap_hours": 20, "gbp_gap_hours": 168, "last": {"linkedin": "2026-12-20"}}
        with patch.object(autopost, "_last_posted_channel", return_value=MON):
            self.assertIn("linkedin", autopost._due_channels(None, cfg, MON + timedelta(days=2)))
            self.assertIn("linkedin", autopost._due_channels(None, cfg, MON + timedelta(days=7)))
            self.assertEqual(engine.public_receipts(None, cfg)["linkedin"], "2026-12-21")
        with patch.object(autopost, "deliver_due", return_value=[{"ok": False}]) as retry:
            autopost.deliver_all_due(None, MON)
            retry.assert_called_once()
        with patch.object(autopost, "_last_posted_channel", return_value=None):
            self.assertNotIn("linkedin", engine.public_receipts(None, cfg))

    def test_article_gate(self):
        post = {"title": "Test your restore process before a deadline",
                "html": "<h2>Check the backup</h2><p>Do better.</p>"}
        self.assertTrue(policy.article_problem(post))
        post["html"] = "<h2>Check</h2><h2>Verify</h2>" + "I helped a client. " * 100
        self.assertTrue(policy.article_problem(post))
        self.assertEqual(policy.article_key({"html": "<p>Test dated 2026</p>"}),
                         policy.article_key({"html": "<div>TEST dated 2027!</div>"}))

    def test_editorial_clock_cannot_send_other_drafts(self):
        post = Mock(body="An unrelated draft", channels=["linkedin"], scheduled_for=MON,
                    created_by_user_id=None, image_url=None,
                    link="https://bvtech.org/")
        cfg = {"enabled": True, "hour_utc": 14, "channels": {"linkedin": True}}
        with (patch.object(autopost, "get_config", return_value={}),
              patch.object(engine, "get_config", return_value=cfg),
              patch.object(autopost, "_due_channels", return_value=["linkedin"]),
              patch.object(autopost, "_next_due_for_channels", return_value=post),
              patch.object(autopost, "publish_one", return_value={"ok": True}) as send):
            posters = {"linkedin": Mock()}
            for scheduled in (MON, None):
                post.scheduled_for = scheduled
                self.assertEqual(autopost.deliver_due(None, MON, posters=posters), [])
            approved = policy.lesson(MON.date())
            post.body, post.link, post.scheduled_for = approved["text"], approved["link"], MON
            self.assertEqual(autopost.deliver_due(None, MON - timedelta(hours=1), posters=posters), [])
            send.assert_not_called()
            self.assertTrue(autopost.deliver_due(None, MON, posters=posters))
            send.assert_called_once()

    def test_feed_requires_recent_real_entries(self):
        with patch.object(jp_site, "_KEV_FEED", return_value=[
                {"cveID": "CVE-2026-10001", "dateAdded": "2026-12-14"}]):
            self.assertIsNone(weekly_cyber.weekly_post(None, MON))

    def test_legacy_catalogue_hold_before_first_pin(self):
        pages = {"news/index.html": '<a href="/blog/bvtech-news-december-20.html">News</a>',
                 "blog/bvtech-news-december-20.html": "CVE-2026-10001 CVE-2026-10002"}
        with (patch.object(jp_site, "_fetch_file", side_effect=lambda cfg, path: pages.get(path)),
              patch.object(jp_site, "get_config", return_value={"configured": True}),
              patch.object(weekly_cyber.secure_config, "get_platform", return_value=None),
              patch.object(weekly_cyber, "weekly_post", return_value={"kev_ids": ["CVE-2026-10002"]}),
              patch.object(jp_site, "publish") as publish):
            result = weekly_cyber.ensure_weekly_feature(Mock(), MON, scheduled=True)
            self.assertIn("repeats", result["error"])
            publish.assert_not_called()
