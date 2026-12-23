"""Real scheduler, SQLite queue, mocked provider. No social network calls."""
import json
import unittest
from datetime import date, datetime, timedelta, timezone
from unittest.mock import Mock, patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.models import SocialPost
from app.services import (autopost, content_autopilot as content, linkedin_daily as daily,
                          jp_site, publishers, secure_config, publication_board as board)

UTC = timezone.utc
EVENING = datetime(2026, 12, 23, 1, 55, tzinfo=UTC)  # Tuesday, December 22 in Texas
REF = "urn:li:share:1234000000000"


class DailyProfile(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(self.db.close)
        content.save_config(self.db, enabled=True, hour_utc=14,
                            channels={ch: ch == "linkedin" for ch in content.CHANNELS})
        secure_config.upsert_platform(self.db, "pub_linkedin", "Test", "Marketing",
                                      {"person_urn": "urn:li:person:fixture", "access_token": "offline-only"})
        self.send = self.enterContext(patch.object(publishers, "post_linkedin", return_value=REF))
        self.enterContext(patch.object(content, "email_daily_digest"))
        self.enterContext(patch.object(autopost, "_notify_failure"))
        self.enterContext(patch("urllib.request.urlopen", side_effect=AssertionError("network")))
        self.enterContext(patch.object(content.ai, "complete", side_effect=AssertionError("model")))

    def summary(self, now=EVENING):
        return daily.summary(self.db, content.get_config(self.db), now)

    def test_late_tick_tuesday_does_not_claim_wednesday_or_replay(self):
        autopost._mark_channel_posted(self.db, "linkedin", datetime(2026,12,21,15,4,tzinfo=UTC))
        content.save_config(self.db, channels={ch: True for ch in content.CHANNELS})
        with (patch.object(jp_site, "update_kev_ticker") as ticker,
              patch("app.services.google_week.maintain"),
              patch.object(content, "_run_txplants") as garden):
            first = content.run_daily(self.db, EVENING)
            self.assertEqual(set(first["results"]), {"linkedin"})
            self.assertEqual(first["delivered"], 1, first)
            self.assertEqual(content.get_config(self.db)["last"]["linkedin"], "2026-12-22")
            for offset in (0, 2, 120, 245, 400):
                content.run_daily(self.db, EVENING + timedelta(minutes=offset))
            ticker.assert_not_called()
            garden.assert_not_called()
        self.send.assert_called_once_with("offline-only", "urn:li:person:fixture", daily.OPENING, "")
        self.assertEqual(self.summary()["linkedin_state"], "accepted")
        self.assertEqual(self.summary()["linkedin_public_post"], "https://www.linkedin.com/feed/update/"+REF+"/")
        self.assertNotIn("offline-only", json.dumps(self.summary()))
        self.assertNotIn("linkedin_public_post", self.summary(EVENING + timedelta(hours=5)))
        content.save_config(self.db, channels={ch: ch == "linkedin" for ch in content.CHANNELS})
        content.run_daily(self.db, EVENING + timedelta(hours=14))
        self.assertEqual(self.send.call_count, 1)  # respect minimum gap
        content.run_daily(self.db, EVENING + timedelta(days=1))
        self.assertEqual(self.send.call_count, 2)
        self.assertEqual(self.send.call_args.args[2], daily.edition(date(2026,12,23))["text"])

    def test_weekday_holidays_weekends_and_restarts(self):
        for i in range(12):
            now = datetime(2026,12,22,15,5,tzinfo=UTC) + timedelta(days=i)
            content.run_daily(self.db, now)
            self.db.expire_all()
            content.run_daily(self.db, now, force=True)
            self.assertEqual(self.summary(now)["linkedin_state"], "accepted" if now.weekday()<5 else "rest")
        self.assertEqual(len(set(call.args[2] for call in self.send.call_args_list)), 9)
        self.assertEqual(self.send.call_count, 9)
        for call in self.send.call_args_list[1:]:
            self.assertTrue(call.kwargs["image_bytes"].startswith(b"\x89PNG"))
            self.assertIn("https://portal.bvtech.org/guides/", call.args[3])

    def test_pauses_and_missed_days_do_not_release_stale_copy(self):
        content.save_config(self.db, enabled=False)
        self.assertFalse(content.run_daily(self.db, EVENING)["ran"])
        content.save_config(self.db, enabled=True)
        autopost.set_reauth(self.db, "linkedin", "test only")
        content.run_daily(self.db, EVENING)
        self.assertEqual(self.summary()["linkedin_state"], "reconnect")
        autopost.clear_reauth(self.db, "pub_linkedin")
        self.assertEqual(autopost.deliver_due(self.db, EVENING + timedelta(days=1)), [])
        content.run_daily(self.db, EVENING + timedelta(days=1))
        self.send.assert_called_once()
        self.assertNotEqual(self.send.call_args.args[2], daily.OPENING)

    def test_prior_receipt_or_ambiguous_request_blocks_delivery(self):
        self.send.side_effect = publishers.PublishError("503", status=503)
        content.run_daily(self.db, EVENING)
        self.assertEqual(self.summary()["linkedin_state"], "review")
        self.assertNotIn("linkedin_public_post", self.summary())
        for i in range(4):
            content.run_daily(self.db, EVENING + timedelta(minutes=i), force=True)
        self.send.assert_called_once()
        self.assertIsNone(autopost._last_posted_channel(self.db, "linkedin"))

    def test_target_guard_and_edit_hold(self):
        secure_config.upsert_platform(self.db, "pub_linkedin", "Test", "Marketing",
                                      {"org_urn": "urn:li:organization:1234"})
        content.run_daily(self.db, EVENING)
        self.assertEqual(self.summary()["linkedin_state"], "held")
        self.send.assert_not_called()
        secure_config.upsert_platform(self.db, "pub_linkedin", "Test", "Marketing", {"org_urn": ""})
        self.db.add(SocialPost(channels=["linkedin"], status="queued", body="Staff edit",
                               scheduled_for=EVENING))
        self.db.commit()
        content.run_daily(self.db, EVENING, force=True)
        self.send.assert_not_called()
        self.assertEqual(self.db.query(SocialPost).one().body, "Staff edit")

    def test_existing_delivery_suppresses_even_other_copy(self):
        autopost._mark_channel_posted(self.db, "linkedin", EVENING - timedelta(hours=10))
        content.run_daily(self.db, EVENING)
        self.send.assert_not_called()
        self.assertEqual(self.summary()["linkedin_state"], "other_receipt")
        self.assertNotIn("linkedin_public_post", self.summary())

    def test_allowlist_calendar_and_clock_boundaries(self):
        seen = set()
        for delta in range(370):
            day = daily.START + timedelta(days=delta)
            item = daily.edition(day)
            if day.weekday() >= 5:
                self.assertIsNone(item)
                continue
            self.assertNotIn(item["text"], seen)
            seen.add(item["text"])
            self.assertLess(len(item["text"])+len(item["link"]), 2800)
            for hour in [0, 4, 5, 14, 23]:
                self.assertEqual(jp_site.biz_now(daily.slot(day, hour)).date(), day)
        self.assertEqual(daily.edition(date(2026,12,23))["campaign"], "Payment changes")
        moment = datetime(2026,12,22,14,59,tzinfo=UTC)
        content.run_daily(self.db, moment)
        self.send.assert_not_called()
        content.run_daily(self.db, moment+timedelta(minutes=1))
        self.send.assert_called_once()

    def test_forecast_respects_actual_google_booking_gap(self):
        cfg = content.save_config(self.db, channels={"gbp": True})
        _, at = board._window("gbp", cfg, EVENING)
        self.assertEqual(at, datetime(2027,1,18,21,tzinfo=UTC))

    def test_txplants_bad_draft_has_one_clean_backup_and_no_control_fields(self):
        with (patch.object(jp_site, "configured", return_value=True),
              patch.object(content.ai, "complete", return_value="unusable"),
              patch.object(content.ai, "parse_article", return_value={"title":"Bad","html":"x","slug":"override"}),
              patch.object(jp_site, "post_exists", return_value=False),
              patch.object(jp_site, "publish", return_value={"ok":True}) as submit):
            ok, _ = content._run_txplants(self.db, EVENING)
            self.assertTrue(ok)
            submit.assert_called_once()
            self.assertEqual(set(submit.call_args.args[1]), {"html","title","excerpt","generated_footer"})
