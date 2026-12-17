"""Offline scheduler tests. Never contact a provider or run a real job."""
import os
import secrets
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock, patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

for _setting in ("SECRET_KEY", "AGENT_ENROLL_SECRET"):
    os.environ.setdefault(_setting, secrets.token_urlsafe(48))
os.environ.setdefault("DATABASE_URL", "sqlite://")

from app.models import SchedulerRun, SocialPost
from app.services import scheduler, scheduler_guard
from app.services.delivery_status import linkedin_summary
from scripts import backup_tick

NOW = datetime(2026, 12, 17, 16, tzinfo=timezone.utc)


@patch.dict(os.environ, SCHEDULER_ENABLED="1")
class Reliability(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        for model in (SchedulerRun, SocialPost):
            model.__table__.create(engine)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(self.db.close)

    def record(self, source, age=0, **kw):
        row = SchedulerRun(source=source, ran_at=NOW - timedelta(seconds=age), **kw)
        self.db.add(row)
        self.db.commit()
        return row

    def test_manual_cannot_mask_outage(self):
        self.record("manual")
        self.assertEqual(scheduler.health(self.db, NOW)["state"], "missing")
        self.record("auto", 800)
        self.record("manual")
        self.assertEqual(scheduler.health(self.db, NOW)["state"], "stale")
        self.record("auto", 800, duration_ms=799000)
        self.assertEqual(scheduler.health(self.db, NOW)["last_tick_age_seconds"], 1)
        self.record("auto", ok=False)
        self.assertEqual(scheduler.health(self.db, NOW)["state"], "failed")
        self.record("running", 370)
        self.assertEqual(scheduler.health(self.db, NOW)["state"], "stalled")
        self.record("running", 3)
        self.assertEqual(scheduler.health(self.db, NOW)["state"], "running")
        self.record("auto", -100)
        self.assertEqual(scheduler.health(self.db, NOW)["state"], "clock_skew")

    @patch("app.services.heartbeat.run_all")
    def test_serialization(self, run):
        run.return_value = {"posts_published": 1, "private": "untrusted"}
        with scheduler_guard.exclusive(self.db) as acquired:
            self.assertTrue(acquired)
            self.assertEqual(scheduler.tick(self.db)["reason"], "busy")
        scheduler.tick(self.db)
        self.assertEqual(scheduler.tick(self.db)["reason"], "recent")
        run.assert_called_once()
        row = self.db.query(SchedulerRun).one()
        self.assertEqual(row.source, "auto")
        self.assertEqual(scheduler._history(row), {"posts_published": 1})
        self.assertFalse(self.db.info)

    @patch("app.services.heartbeat.run_all", side_effect=RuntimeError("untrusted"))
    def test_failed_tick(self, run):
        result = scheduler.tick(self.db)
        self.assertNotIn("untrusted", str(result))
        self.assertFalse(self.db.query(SchedulerRun).one().ok)
        self.assertNotIn("untrusted", str(scheduler.status(self.db)))

    def test_supervisor(self):
        for alive in (True, False):
            worker = Mock()
            worker.is_alive.return_value = alive
            with patch.object(scheduler, "_thread", worker), patch.object(
                    scheduler, "_launch") as launch, patch.object(scheduler, "_stop") as stop:
                stop.wait.side_effect = [False, True]
                stop.is_set.return_value = False
                scheduler._supervise()
                self.assertEqual(launch.call_count, int(not alive))

    def test_evidence(self):
        cfg = {"enabled": True, "hour_utc": 14, "channels": {"linkedin": True},
               "linkedin_mode": "story_arc", "last": {"linkedin": "2026-12-17"}}
        def report():
            self.db.commit()
            return linkedin_summary(self.db, NOW, cfg)
        self.assertEqual(report()["plan"], "before_start")
        self.assertTrue(report()["runner_processed_utc"])
        self.assertEqual(report()["status"], "unverified")
        row = SocialPost(body="synthetic", channels=["linkedin"], status="queued")
        self.db.add(row)
        self.assertEqual(report()["status"], "queued")
        row.status, row.posted_at = "posted", NOW
        row.channels = ["linkedin", "gbp"]
        row.result = "linkedin=error; gbp=ok"
        self.assertEqual(report()["status"], "unverified")
        row.result = "linkedin=(posted); gbp=ok"
        self.assertEqual(report()["status"], "accepted_without_id")
        row.result = "linkedin=urn:li:share:123; gbp=ok"
        self.assertEqual(report()["status"], "provider_receipt")
        for ident in (123, 124):
            self.db.add(SocialPost(body="synthetic", channels=["linkedin"], status="posted",
                                   posted_at=NOW, result=f"linkedin=urn:li:share:{ident}"))
        self.assertEqual(report()["distinct_receipts"], 2)
        self.assertEqual(report()["status"], "multiple_receipts")
        self.assertNotIn("123", str(report()))
        rest = linkedin_summary(self.db, NOW + timedelta(days=8), cfg)
        self.assertEqual((rest["plan"], rest["distinct_receipts"]), ("rest", 0))

    def test_external_backup_requires_production_authorization(self):
        from fastapi import HTTPException
        from app.api.routes import content_autopilot as route
        key = secrets.token_hex(32)
        request = Mock(headers={})
        with patch("app.core.config.get_settings", return_value=Mock(is_prod=True)), \
                patch.object(route.content_autopilot, "run_daily") as run, \
                patch.dict(os.environ, CONTENT_TICK_KEY=""), \
                patch.dict(route._TICK_STATE, last=0.0):
            with self.assertRaises(HTTPException) as missing:
                route.external_tick(request, self.db)
            self.assertEqual(missing.exception.status_code, 503)
            os.environ["CONTENT_TICK_KEY"] = key
            with self.assertRaises(HTTPException) as unauthorized:
                route.external_tick(request, self.db)
            self.assertEqual(unauthorized.exception.status_code, 401)
            request.headers["x-tick-key"] = key
            with scheduler_guard.exclusive(self.db):
                with self.assertRaises(HTTPException) as busy:
                    route.external_tick(request, self.db)
                self.assertEqual(busy.exception.status_code, 409)
            run.assert_not_called()
            run.return_value = {"ran": True, "results": {}}
            self.assertTrue(route.external_tick(request, self.db)["ran"])
            run.assert_called_once_with(self.db)

    def test_no_redirect_or_retry(self):
        self.assertIsNone(backup_tick.NoRedirect().redirect_request())
        pulse = {"state": "stale", "daily_enabled": True, "post_hour_utc": 14,
                 "ticking": False, "observed_at": NOW.isoformat()}
        fetch = Mock(side_effect=[{"ok": True, "autopilot": pulse}, TimeoutError()])
        with self.assertRaises(TimeoutError):
            backup_tick.check(fetch, NOW, True, secrets.token_hex(16))
        self.assertEqual(fetch.call_count, 2)

    def test_backup(self):
        for state, age, enabled, authorized, calls in [
                ("healthy", 0, True, True, 1), ("running", 0, True, True, 1),
                ("stalled", 0, True, True, 1), ("unknown", 0, True, True, 1),
                ("failed", 700, True, True, 1), ("stale", 0, True, False, 1),
                ("stale", 0, False, True, 1), ("stale", 0, True, True, 2)]:
            pulse = {"state": state, "daily_enabled": enabled, "post_hour_utc": 14,
                     "ticking": state in ("healthy", "running"),
                     "observed_at": (NOW - timedelta(seconds=age)).isoformat()}
            fetch = Mock(side_effect=[{"ok": True, "autopilot": pulse},
                                      {"ran": True, "results": {"site": True}}])
            result = backup_tick.check(fetch, NOW, authorized, secrets.token_hex(16))
            self.assertEqual(fetch.call_count, calls)
            self.assertEqual(result == "processed", calls == 2)


if __name__ == "__main__":
    unittest.main()
