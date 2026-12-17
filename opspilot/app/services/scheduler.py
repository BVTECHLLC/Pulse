"""Two-minute master timer. Only completed automatic runs count as completions."""
from __future__ import annotations

import json
import os
import threading
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from ..models import SchedulerRun
from .scheduler_guard import exclusive

INTERVAL_SEC = 120
FIRST_DELAY_SEC = 90
STALE_SEC = 360

_thread: threading.Thread | None = None
_supervisor: threading.Thread | None = None
_stop = threading.Event()
_lifecycle = threading.Lock()


def _aware(dt):
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def enabled_by_env() -> bool:
    return os.getenv("SCHEDULER_ENABLED", "1").strip().lower() not in (
        "0", "false", "no", "off")


def _latest(db):
    return (db.query(SchedulerRun).filter(SchedulerRun.source.in_(("auto", "running")))
            .order_by(SchedulerRun.id.desc()).first())


def _observed(run):
    # Stored ran_at is the start on completed rows, the latest checkpoint on active rows.
    t = _aware(run.ran_at)
    if run.source == "auto":
        t += timedelta(milliseconds=max(0, run.duration_ms or 0))
    return t


def health(db: Session, now: datetime) -> dict:
    last = _latest(db)
    age = None
    state = "missing"
    if last and last.ran_at:
        age = int((now - _observed(last)).total_seconds())
        if age < -5:
            state = "clock_skew"
        elif age >= STALE_SEC:
            state = "stalled" if last.source == "running" else "stale"
        elif last.source == "running":
            state = "running"
        else:
            state = "healthy" if last.ok else "failed"
    if not enabled_by_env():
        state = "disabled"
    return {"ticking": state in ("healthy", "running"), "state": state,
            "last_tick_age_seconds": max(age, 0) if age is not None else None,
            "observed_at": now.isoformat()}


def _recent_auto_run(db: Session, now: datetime) -> bool:
    last = _latest(db)
    if not last or not last.ran_at:
        return False
    # A dead process releases its advisory lock. Allow a cooldown before recovery.
    age = (now - _observed(last)).total_seconds()
    return -5 <= age < INTERVAL_SEC * 0.75


def _safe_summary(result):
    # Store bounded, numeric operational counters only. Never persist raw
    # provider bodies, customer details, exception strings or truncated JSON.
    allowed = ("sla_breaches_fired", "escalated", "scheduled_fired", "health_checked",
               "posts_published", "recurring_invoices", "reminders_sent",
               "jp_builds_checked", "incidents", "incidents_resolved", "ai_triaged")
    return {k: result[k] for k in allowed if type(result.get(k)) is int}


def tick(db: Session, *, source: str = "auto") -> dict:
    from . import heartbeat
    if source not in ("manual", "auto"):
        raise ValueError("Invalid scheduler source")
    with exclusive(db) as acquired:
        if not acquired:
            return {"ran": False, "reason": "busy"}
        now = datetime.now(timezone.utc)
        if source == "auto" and _recent_auto_run(db, now):
            return {"ran": False, "reason": "recent"}
        run = SchedulerRun(ran_at=now, source=source)
        if source == "auto":
            run.source, run.ok, run.summary = "running", False, "start"
            db.add(run)
            db.commit()
            db.info["_heartbeat_id"] = run.id
        t0 = time.monotonic()
        try:
            result = heartbeat.run_all(db, now)
            ok = True
        except Exception:
            db.rollback()
            ok = False
            result = {"error": "Heartbeat failed"}
        finally:
            db.info.pop("_heartbeat_id", None)
        run.source, run.ran_at, run.ok = source, now, ok
        if source == "auto":
            # Checkpoints advanced this column on a separate connection.
            flag_modified(run, "ran_at")
        run.duration_ms = int((time.monotonic() - t0) * 1000)
        run.summary = json.dumps(_safe_summary(result))
        db.add(run)
        # Persist the completion even when retention maintenance fails.
        db.commit()
        try:
            boundary = db.query(SchedulerRun.id).order_by(SchedulerRun.id.desc()).offset(500).first()
            if boundary:
                db.query(SchedulerRun).filter(SchedulerRun.id <= boundary[0]).delete(
                    synchronize_session=False)
                db.commit()
        except Exception:
            db.rollback()
        return result


def _loop() -> None:
    from ..core.db import SessionLocal
    if _stop.wait(FIRST_DELAY_SEC):
        return
    while not _stop.is_set() and enabled_by_env():
        try:
            with SessionLocal() as db:
                tick(db)
        except Exception:
            print("[autopilot] cycle unavailable, retrying at next interval")
        if _stop.wait(INTERVAL_SEC):
            return


def _supervise():
    """Replace exited workers. A live but slow worker must never be duplicated."""
    global _thread
    while not _stop.wait(30):
        with _lifecycle:
            if _stop.is_set() or not enabled_by_env():
                return
            if _thread is None or not _thread.is_alive():
                _thread = _launch(_loop, "pulse-autopilot")


def _launch(fn, name):
    thread = threading.Thread(target=fn, name=name, daemon=True)
    thread.start()
    return thread


def start() -> bool:
    global _thread, _supervisor
    with _lifecycle:
        if not enabled_by_env():
            return False
        _stop.clear()
        if _thread is None or not _thread.is_alive():
            _thread = _launch(_loop, "pulse-autopilot")
        if _supervisor is None or not _supervisor.is_alive():
            _supervisor = _launch(_supervise, "pulse-supervisor")
        return True


def stop() -> None:
    with _lifecycle:
        _stop.set()


def _history(row):
    try:
        data = json.loads(row.summary or "{}")
        return _safe_summary(data) if isinstance(data, dict) else {}
    except (ValueError, RecursionError):
        return {}


def status(db: Session) -> dict:
    rows = db.query(SchedulerRun).order_by(SchedulerRun.id.desc()).limit(10).all()
    running = _thread is not None and _thread.is_alive()
    health_data = health(db, datetime.now(timezone.utc))
    eta = None
    if running and health_data["state"] not in ("running", "stalled"):
        age = health_data["last_tick_age_seconds"]
        eta = FIRST_DELAY_SEC if age is None else max(0, INTERVAL_SEC - age)
    latest = _latest(db)
    phase = latest.summary if latest and latest.source == "running" else None
    return {"running": running, "enabled": enabled_by_env(),
            "interval_seconds": INTERVAL_SEC, "next_tick_eta_seconds": eta,
            "heartbeat": health_data,
            "phase": phase if phase in ("start", "rules", "publishing", "integrations",
                                        "content", "site", "mail", "academy") else None,
            "recent_runs": [{
                "ran_at": r.ran_at.isoformat() if r.ran_at else None,
                "source": r.source, "ok": r.ok, "duration_ms": r.duration_ms,
                "summary": _history(r),
            } for r in rows]}
