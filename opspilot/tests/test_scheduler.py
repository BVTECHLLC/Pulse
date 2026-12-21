"""Offline daily discovery, heartbeat concurrency and status regressions."""
from datetime import datetime, timedelta, timezone
import json
import os
from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.routes import automation
from app.core.db import Base
from app.models import SchedulerRun
from app.services import observer_research, observer_delivery, civic_observers, content_autopilot, heartbeat, outbound, prospecting, scheduler


class SchedulerTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"SCHEDULER_ENABLED": "1",
            "PULSE_DISABLE_SITE_REPAIR": "1", "PULSE_DISABLE_KEV_TICKER": "1"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("Network disabled")))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        SchedulerRun.__table__.create(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        self.enterContext(patch.object(observer_delivery, "EVENT_DATE", datetime(2099, 4, 26).date()))
        self.regional = self.enterContext(patch.object(observer_research, "discover_daily",
            return_value={"ran": True, "matched": 2, "url": "private"}))
        self.clients = self.enterContext(patch.object(prospecting, "discover_daily",
            return_value={"ran": True, "reason": "review_complete", "found": 7, "samples": ["private"]}))
        self.civic = self.enterContext(patch.object(civic_observers, "discover_daily",
            return_value={"ran": True, "reason": "complete", "checked": 4, "matched": 1, "url": "private"}))

    def test_automatic_runs_once_with_independent_reviews_and_no_identifiers(self):
        with patch.object(heartbeat, "run_all", return_value={"posts_published": 1}) as jobs:
            result = scheduler.tick(self.db)
            self.assertEqual(result["prospect_discovery"]["found"], 7)
            self.assertEqual(result["observer_discovery"]["matched"], 1)
            self.assertEqual(scheduler.tick(self.db)["reason"], "recent")
            self.assertEqual(self.db.query(SchedulerRun).count(), 1)
            self.assertNotIn("private", self.db.query(SchedulerRun).one().summary)
            self.clients.assert_called_once()
            self.civic.assert_called_once()
            self.regional.assert_called_once()
            self.assertEqual(result["observer_research"]["matched"], 2)
            jobs.assert_called_once()
            self.assertTrue(jobs.call_args.kwargs["automatic"])

    def test_discovery_rollbacks_and_heartbeat_errors_are_visible(self):
        self.clients.side_effect = RuntimeError("private failure")
        with patch.object(heartbeat, "run_all", side_effect=RuntimeError("secret")):
            result = scheduler.tick(self.db)
            self.assertEqual(result["observer_discovery"]["checked"], 4)
            self.assertEqual(result["failed_jobs"], ["heartbeat", "prospect_discovery"])
            row = self.db.query(SchedulerRun).one()
            self.assertFalse(row.ok)
            self.assertNotIn("secret", row.summary)
            self.assertNotIn("private", row.summary)
            self.assertEqual(scheduler.telemetry(self.db)["state"], "degraded")

    def test_disabled_or_manual_never_starts_research_or_prospect_delivery(self):
        Base.metadata.create_all(self.db.get_bind())
        content_autopilot.save_config(self.db, enabled=False)
        with patch.dict(os.environ, {"SCHEDULER_ENABLED": "0"}), patch.object(outbound, "tick") as send:
            self.assertEqual(scheduler.tick(self.db)["reason"], "disabled")
            result = scheduler.tick(self.db, source="manual")
            self.assertIn("sla_breaches_fired", result)
            self.assertEqual(result["outbound"]["reason"], "manual_check")
            self.assertIsNone(scheduler.telemetry(self.db)["last_tick_age_seconds"])
            self.assertEqual(scheduler.status(self.db)["recent_runs"][0]["source"], "manual")
            self.clients.assert_not_called()
            self.civic.assert_not_called()
            self.regional.assert_not_called()
            send.assert_not_called()

    def test_completion_freshness_across_many_newer_manual_checks_and_crashes(self):
        now = datetime(2026, 12, 1, 18, 0, tzinfo=timezone.utc)
        self.db.add(SchedulerRun(source="auto", ran_at=now-timedelta(seconds=501),
                                 ok=True, duration_ms=470000))
        for _ in range(13):
            self.db.add(SchedulerRun(source="manual", ran_at=now, duration_ms=0, summary='{"incomplete":'))
        self.db.commit()
        pulse = scheduler.telemetry(self.db, now)
        self.assertEqual(pulse["last_tick_age_seconds"], 31)
        self.assertTrue(pulse["fresh"])
        self.assertEqual(pulse["last_tick_duration_ms"], 470000)
        self.assertIn("error", scheduler.status(self.db)["recent_runs"][0]["summary"])
        self.assertEqual(scheduler.telemetry(self.db, now+timedelta(minutes=6))["state"], "stale")
        self.db.add(SchedulerRun(source="auto", ran_at=now, duration_ms=None, ok=False))
        self.db.commit()
        active = scheduler.telemetry(self.db, now+timedelta(seconds=50))
        self.assertEqual(active["in_progress_seconds"], 50)
        self.assertEqual(active["last_tick_age_seconds"], 81)
        stalled = scheduler.telemetry(self.db, now+timedelta(minutes=8))
        self.assertFalse(stalled["ticking"])
        self.assertEqual(stalled["state"], "overdue")

    def test_event_cutoff_leaves_business_search_running(self):
        result = scheduler._discover(self.db, datetime(2099,4,26,5,tzinfo=timezone.utc))
        self.assertEqual(result["observer_research"]["reason"], "event_closed")
        self.assertEqual(result["observer_discovery"]["reason"], "event_closed")
        self.civic.assert_not_called()
        self.regional.assert_not_called()
        self.clients.assert_called_once()

    def test_busy_manual_and_auto_do_not_start_another_job(self):
        user = SimpleNamespace(id=1, email="owner@example.test", role=SimpleNamespace(value="owner"))
        with scheduler.exclusive(self.db, scheduler.HEARTBEAT_LOCK), patch.object(heartbeat, "run_all") as jobs:
            self.assertEqual(scheduler.tick(self.db)["reason"], "busy")
            with patch.object(automation.audit, "record") as audit, self.assertRaises(HTTPException) as err:
                automation.run_checks(self.db, user)
            self.assertEqual(err.exception.status_code, 409)
            self.assertFalse(audit.call_args.kwargs["success"])
            jobs.assert_not_called()
            self.assertEqual(self.db.query(SchedulerRun).count(), 0)

    def test_session_lock_is_independent_and_released_even_on_failure(self):
        db = MagicMock()
        bind = db.get_bind.return_value
        bind.dialect.name = "postgresql"
        connection = bind.engine.connect.return_value.__enter__.return_value
        lease = connection.execution_options.return_value
        lease.scalar.side_effect = [True, True, False, True, OSError()]
        with self.assertRaisesRegex(RuntimeError, "simulated"):
            with scheduler.exclusive(db, 567) as acquired:
                self.assertTrue(acquired)
                db.commit()
                raise RuntimeError("simulated")
        self.assertEqual(len(lease.scalar.call_args_list), 2)
        self.assertIn("pg_try_advisory_lock", str(lease.scalar.call_args_list[0].args[0]))
        self.assertIn("pg_advisory_unlock", str(lease.scalar.call_args_list[1].args[0]))
        with scheduler.exclusive(db, 567) as acquired:
            self.assertFalse(acquired)
        self.assertEqual(lease.scalar.call_count, 3)
        with self.assertRaises(OSError), scheduler.exclusive(db, 567):
            pass
        lease.invalidate.assert_called_once()
        db.execute.assert_not_called()

    def test_summary_always_valid_and_preserves_key_counters(self):
        raw = scheduler._encode({"huge": "x" * 9000, "stale": float("nan"),
                                 "observer_discovery": {"checked": 8}, "posts_published": 1})
        receipt = json.loads(raw)
        self.assertTrue(receipt["truncated"])
        self.assertEqual(receipt["observer_discovery"], {"checked": 8})
        self.assertEqual(receipt["posts_published"], 1)
        self.assertLessEqual(len(raw), 4000)
