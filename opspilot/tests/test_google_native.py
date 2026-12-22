"""Native scheduling reservations are separate from Google API receipts."""
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock, patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.routes import gbp as route
from app.core.db import Base
from app.models import SocialPost
from app.services import (autopost, content_autopilot as content, gbp, google_native,
                          google_week, publication_board, secure_config)


MON = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)
POST = {"name": "accounts/1/locations/2/localPosts/23", "state": "LIVE"}
CHANNEL = google_week.CHANNEL
SLOTS = (
    ("2026-12-21T10:00:00-06:00", "submitted", "Office support"),
    ("2026-12-28T10:00:00-06:00", "scheduled", "Network upgrades"),
    ("2027-01-04T10:00:00-06:00", "scheduled", "Backups"),
    ("2027-01-11T10:00:00-06:00", "scheduled", "Business email"),
)


class NativeCalendar(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        content.save_config(self.db, enabled=True, hour_utc=14,
                            channels={c: c == "gbp" for c in content.CHANNELS})
        secure_config.upsert_platform(self.db, "gbp", "Fixture", "Publishing", {
            "client_id": "local-testing-app", "client_secret": "local-testing-secret",
            "refresh_token": "stub", "account_name": "accounts/1", "location_name": "locations/2"})
        net = self.enterContext(patch("urllib.request.urlopen", side_effect=AssertionError("network")))
        self.addCleanup(net.assert_not_called)
        self.enterContext(patch.object(content, "email_daily_digest"))
        self.enterContext(patch.object(content.ai, "complete", return_value=""))
        self.read = self.enterContext(patch.object(gbp.GBPClient, "recent_posts", return_value=[]))
        self.post = self.enterContext(patch.object(gbp.GBPClient, "create_post", return_value=POST))

    def draft(self, channels=(CHANNEL,)):
        row = SocialPost(body="Sample draft", channels=list(channels), scheduled_for=MON,
                         status="queued", created_by_user_id=1)
        self.db.add(row)
        self.db.commit()
        return row

    def test_static_calendar_is_well_formed_and_unambiguous(self):
        slots = google_week.native_slots(MON)
        self.assertTrue(all(row["at"] and row["title"] for row in slots))
        self.assertEqual(len({row["week"] for row in slots}), len(slots))

    @patch.object(google_native, "NATIVE_SLOTS", SLOTS)
    def test_reserved_calendar_survives_reconnect_and_expires_at_exact_gap(self):
        for offset in (0, 2, 7, 11, 14, 21, 27):
            at = MON + timedelta(days=offset)
            content.run_daily(self.db, at, force=True)
            self.assertTrue(google_week.held(self.db, at))
            self.assertNotIn(CHANNEL, autopost._due_channels(self.db, autopost.get_config(self.db), at))
        self.assertEqual(0, self.db.query(SocialPost).count())
        self.post.assert_not_called()
        self.assertIsNone(autopost._last_posted_channel(self.db, CHANNEL))
        resumes = MON + timedelta(days=28)
        self.assertTrue(google_week.native_hold(resumes - timedelta(seconds=1)))
        self.assertFalse(google_week.native_hold(resumes))
        self.assertTrue(google_week.native_hold(resumes, 192))
        self.assertEqual(content.run_daily(self.db, resumes)["delivered"], 1)
        self.post.assert_called_once()

    @patch.object(google_native, "NATIVE_SLOTS", SLOTS)
    def test_owner_queue_and_immediate_routes_cannot_repeat_reserved_week(self):
        row = self.draft()
        self.assertFalse(autopost.publish_one(self.db, row, MON)["ok"])
        self.assertEqual(autopost.deliver_due(self.db, MON, operator_queue=True), [])
        with self.assertRaises(google_week.Deferred):
            google_week.submit(self.db, MON, google_week.client(self.db), row)
        with patch.object(gbp, "_utcnow", return_value=MON), self.assertRaises(HTTPException) as err:
            route.post(route.PostIn(summary="Test"), None, db=self.db, user=None)
        self.assertEqual(err.exception.status_code, 409)
        self.assertEqual((row.status, row.attempts), ("queued", 0))
        self.read.assert_not_called()
        self.post.assert_not_called()

    @patch.object(google_native, "NATIVE_SLOTS", SLOTS)
    def test_mixed_post_keeps_linkedin_and_personal_independent(self):
        work, network, personal = Mock(return_value="business"), Mock(return_value="li"), Mock(return_value="jp")
        posters = {CHANNEL: work, "linkedin": network, "google_business_personal": personal}
        row = self.draft(posters.keys())
        self.assertTrue(autopost.publish_one(self.db, row, MON, scheduled=True, posters=posters)["ok"])
        work.assert_not_called()
        personal.assert_called_once()
        network.assert_called_once()
        self.assertIsNone(autopost._last_posted_channel(self.db, CHANNEL))

    @patch.object(google_native, "NATIVE_SLOTS", SLOTS)
    def test_private_calendar_does_not_promote_reservations_to_posts(self):
        data = publication_board.snapshot(self.db, MON + timedelta(days=8))
        card = next(c for c in data["channels"] if c["key"] == "gbp")
        self.assertTrue(card["native_hold"])
        self.assertEqual(card["evidence"], "none")
        self.assertFalse(any(row["key"] == "gbp" for row in data["receipts"]))
        self.assertEqual(card["native_slots"][1]["state"], "unconfirmed")
        self.assertEqual(card["native_slots"][2], {
            "week": "2027-01-04", "at": "2027-01-04T16:00:00+00:00", "state": "scheduled",
            "title": "Backups"})
        self.assertGreaterEqual(datetime.fromisoformat(card["next_at"]), MON + timedelta(days=28))

    @patch.object(google_native, "NATIVE_SLOTS", ())
    def test_real_scheduled_time_takes_priority_over_old_creation_time_on_mixed_queue(self):
        self.read.return_value = [{"state": "SCHEDULED", "scheduledTime": "2026-12-23T12:30:00-06:00",
                                   "createTime": "2026-01-01T00:00:00Z"}]
        li = Mock(return_value="receipt")
        row = self.draft((CHANNEL, "linkedin"))
        result = autopost.publish_one(self.db, row, MON, posters={
            CHANNEL: autopost._gbp_poster(self.db), "linkedin": li})
        self.assertTrue(result["ok"])
        li.assert_called_once()
        self.post.assert_not_called()
        self.assertTrue(google_week.held(self.db, MON + timedelta(days=8)))
        self.assertIsNone(autopost._last_posted_channel(self.db, CHANNEL))

    @patch.object(google_native, "NATIVE_SLOTS", ())
    def test_scheduled_native_post_does_not_prevent_unrelated_earlier_week(self):
        self.read.return_value = [{"state": "SCHEDULED", "scheduledTime": "2027-01-11T16:00:00Z",
                                   "createTime": MON.isoformat()},
                                  {"state": "REJECTED", "createTime": MON.isoformat()}]
        self.assertEqual(content.run_daily(self.db, MON)["delivered"], 1)
        self.post.assert_called_once()

    @patch.object(google_native, "NATIVE_SLOTS", ())
    def test_missing_or_ambiguous_schedule_fails_closed(self):
        for malformed in (None, "", "bad", "2026-12-25", "2026-12-25T10:00:00"):
            item = {"state": "SCHEDULED", "createTime": "2025-01-01T16:00:00Z"}
            if malformed is not None:
                item["scheduledTime"] = malformed
            self.read.return_value = [item]
            with self.assertRaises(google_week.Deferred) as err:
                google_week.preflight(self.db, MON, google_week.client(self.db))
            self.assertEqual(err.exception.state, "unavailable")
        self.post.assert_not_called()

    def test_dst_week_and_elapsed_hours_are_distinct(self):
        # The 2026 clock change makes this Central Mon–Sun interval nearly 169 h.
        slot = ("2026-10-26T00:00:00-05:00", "scheduled", "Clock change")
        with patch.object(google_native, "NATIVE_SLOTS", (slot,)):
            self.assertTrue(google_week.native_hold(datetime.fromisoformat("2026-11-01T23:45:00-06:00")))
            self.assertFalse(google_week.native_hold(datetime.fromisoformat("2026-11-02T00:00:00-06:00")))

    def test_body_match_does_not_conflate_an_independent_scheduled_post_with_api_receipt(self):
        pending = dict(started=MON.isoformat(), body_hash=google_week._digest("Sample"))
        item = dict(createTime=MON.isoformat(), summary="Sample", scheduledTime=MON.isoformat())
        self.assertFalse(google_week._same(item, pending))
