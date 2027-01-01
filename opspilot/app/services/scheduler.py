"""One maintenance heartbeat across background workers and staff requests."""
from __future__ import annotations

import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

from ..models import SchedulerRun

INTERVAL_SEC = 120
FIRST_DELAY_SEC = 90
STALE_SEC = 3 * INTERVAL_SEC
HEARTBEAT_LOCK = 66153122
HISTORY_LOCK = 66153123
_history_thread: threading.Thread | None = None
_thread: threading.Thread | None = None
_stop = threading.Event()
_locks: dict[int, threading.Lock] = {}


@contextmanager
def exclusive(db: Session, key: int):
    """Nonblocking, survives commits by jobs. Use a distinct key per operation."""
    local = _locks.setdefault(key, threading.Lock())
    if not local.acquire(blocking=False):
        yield False
        return
    try:
        bind = db.get_bind()
        if bind.dialect.name != "postgresql":
            # The local SQLite deployment has one process.
            yield True
            return
        # A session-level lock belongs to a dedicated connection. Never share
        # it with the job, which commits and releases its own connection often.
        with bind.engine.connect() as lease:
            lease = lease.execution_options(isolation_level="AUTOCOMMIT")
            params = {"key": key}
            try:
                acquired = lease.scalar(text("SELECT pg_try_advisory_lock(:key)"), params)
            except BaseException:
                lease.invalidate()
                raise
            try:
                yield bool(acquired)
            finally:
                if acquired:
                    try:
                        if not lease.scalar(text("SELECT pg_advisory_unlock(:key)"), params):
                            raise RuntimeError("Maintenance lock was lost")
                    except BaseException:
                        # Never put an uncertain, possibly locked session back in the pool.
                        lease.invalidate()
                        raise
    finally:
        local.release()


def _aware(dt):
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def enabled_by_env() -> bool:
    return os.getenv("SCHEDULER_ENABLED", "1").strip().lower() not in (
        "0", "false", "no", "off")


def _completed_at(row):
    return _aware(row.ran_at) + timedelta(milliseconds=max(0, row.duration_ms or 0))


def _last_auto(db: Session):
    return (db.query(SchedulerRun).filter(SchedulerRun.source == "auto",
                                          SchedulerRun.duration_ms.isnot(None))
            .order_by(SchedulerRun.id.desc()).first())


def _recent_auto_run(db: Session, now: datetime) -> bool:
    last = _last_auto(db)
    return bool(last and now - _completed_at(last) < timedelta(seconds=INTERVAL_SEC * .75))


def telemetry(db: Session, now: datetime | None = None) -> dict:
    """Public timing fields only. Manual checks never refresh automatic health."""
    now = _aware(now or datetime.now(timezone.utc))
    enabled = enabled_by_env()
    last = _last_auto(db)
    ended = _completed_at(last) if last else None
    age = max(0, int((now - ended).total_seconds())) if ended else None
    running = (db.query(SchedulerRun).filter(SchedulerRun.source == "auto",
               SchedulerRun.duration_ms.is_(None), SchedulerRun.id > (last.id if last else 0))
               .order_by(SchedulerRun.id.desc()).first())
    elapsed = max(0, int((now - _aware(running.ran_at)).total_seconds())) if running else None
    fresh = age is not None and age < STALE_SEC
    if not enabled:
        state = "disabled"
    elif running:
        state = "running" if elapsed < STALE_SEC else "overdue"
    elif not last:
        state = "waiting"
    elif not fresh:
        state = "stale"
    else:
        state = "healthy" if last.ok else "degraded"
    return {
        "enabled": enabled, "state": state, "fresh": fresh,
        "ticking": state in {"running", "healthy", "degraded"},
        "last_tick_age_seconds": age, "last_tick_ok": last.ok if last else None,
        "last_tick_duration_ms": last.duration_ms if last else None,
        "last_tick_completed_at": ended.isoformat() if ended else None,
        "in_progress_seconds": elapsed,
    }


def _encode(result: dict) -> str:
    """Keep bounded, independently decodable records even for very large results."""
    packed = {}
    priority = ("error", "failed_jobs", "outbound", "partner_directory", "activity_report", "prospect_discovery",
                "observer_discovery", "observer_research", "observer_delivery",
                "observer_responses", "content_autopilot", "seo_boost")
    for key in dict.fromkeys((*priority, *result)):
        if key not in result:
            continue
        try:
            candidate = json.dumps({**packed, key: result[key]}, default=str,
                                   allow_nan=False, separators=(",", ":"))
        except (ValueError, TypeError, RecursionError):
            candidate = None
        if candidate is None or len(candidate) > 3960:
            packed["truncated"] = True
        else:
            packed[key] = result[key]
    return json.dumps(packed, default=str, allow_nan=False, separators=(",", ":"))


def _decode(summary):
    try:
        data = json.loads(summary or "{}")
        if isinstance(data, dict):
            return data
    except (ValueError, TypeError, RecursionError):
        pass
    return {"error": "Older run summary incomplete"}


def _discover(db: Session, now: datetime) -> dict:
    """Independently reserved daily searches. No names, URLs or contacts in logs."""
    records = {}
    for key in ("prospect_discovery", "observer_discovery", "observer_research"):
        try:
            if key == "prospect_discovery":
                from . import business_intake
                row = business_intake.automate(db, now)
            else:
                from . import civic_observers, observer_research, observer_delivery
                if now.astimezone(observer_delivery._CT).date() >= observer_delivery.EVENT_DATE:
                    row = {"ran": False, "reason": "event_closed"}
                else:
                    engine = civic_observers if key == "observer_discovery" else observer_research
                    row = engine.discover_daily(db, now)
            records[key] = {k: row[k] for k in (
                "ran", "reason", "market", "industry", "found", "created", "review",
                "skipped_existing", "rejected", "checked", "matched", "failed", "qualified", "held"
            ) if k in row}
            db.commit()
        except Exception:
            db.rollback()
            records[key] = {"ran": False, "reason": "unavailable"}
    # The public procurement feed cannot enqueue mail or affect the other sources.
    if db.get_bind().dialect.name == "postgresql":
        try:
            from . import procurement
            procurement.refresh(db, now)
            db.commit()
        except Exception:
            db.rollback()
            print("[autopilot] Public procurement lookup unavailable")
        # Run even if the map or a procurement feed was unavailable. A trade
        # route never creates a lead or establishes an invitation to send.
        try:
            from . import trade_sources
            result = trade_sources.run(db, now)
            records["trade_programs"] = {k: result[k] for k in (
                "ran", "reason", "checked", "available", "unconfirmed", "failed") if k in result}
            db.commit()
        except Exception:
            db.rollback()
            records["trade_programs"] = {"ran": False, "reason": "unavailable"}
    return records


def _discovery_worker(engine, now):
    # Never pass a SQLAlchemy session to another thread.
    with Session(bind=engine, autoflush=False, expire_on_commit=False) as db:
        return _discover(db, now)


def _work(db: Session, now: datetime, automatic: bool) -> dict:
    discovery = {}
    future = None
    with ThreadPoolExecutor(max_workers=1, thread_name_prefix="pulse-research") as pool:
        if automatic:
            # Run alongside publishing on the server. For in-memory SQLite,
            # use the same thread before any slow maintenance or mailbox job.
            if db.get_bind().dialect.name == "postgresql":
                future = pool.submit(_discovery_worker, db.get_bind().engine, now)
            else:
                discovery = _discover(db, now)
        try:
            from . import heartbeat
            result = heartbeat.run_all(db, now, automatic=automatic)
            if automatic:
                try:
                    from . import client_service
                    result["service_accepted"] = client_service.process(db)
                except Exception:
                    db.rollback()
                    result.setdefault("failed_jobs", []).append("client_service")
        except Exception as exc:
            db.rollback()
            result = {"error": "Maintenance failed", "failed_jobs": ["heartbeat"]}
            print(f"[autopilot] heartbeat failed ({type(exc).__name__})")
        if future:
            try:
                discovery = future.result()
            except Exception:
                discovery = {k: {"ran": False, "reason": "unavailable"}
                             for k in ("prospect_discovery", "observer_discovery", "observer_research")}
    for name, receipt in discovery.items():
        if receipt.get("reason") in {"unavailable", "directory_unavailable",
                                    "discovery_failed", "directory_declined"}:
            result.setdefault("failed_jobs", []).append(name)
    return {**result, **discovery}


def tick(db: Session, *, source: str = "auto") -> dict:
    """Manual checks never start discovery or trigger the outreach sender."""
    if source not in {"auto", "manual"}:
        raise ValueError("Unknown heartbeat source")
    automatic = source == "auto"
    if automatic and not enabled_by_env():
        return {"ran": False, "reason": "disabled"}
    with exclusive(db, HEARTBEAT_LOCK) as acquired:
        if not acquired:
            return {"ran": False, "reason": "busy"}
        now = datetime.now(timezone.utc)
        if automatic and _recent_auto_run(db, now):
            db.rollback()
            return {"ran": False, "reason": "recent"}
        started = time.monotonic()
        # Persist a start before network calls. A crash leaves an incomplete
        # receipt, never a successful completion or a permanent lock.
        run = SchedulerRun(ran_at=now, source=source, ok=False, duration_ms=None,
                           summary='{"state":"started"}')
        db.add(run)
        db.commit()
        try:
            result = _work(db, now, automatic)
        except Exception as exc:
            db.rollback()
            print(f"[autopilot] scheduler failed ({type(exc).__name__})")
            result = {"error": "Maintenance failed", "failed_jobs": ["scheduler"]}
        run.ok = not (result.get("error") or result.get("failed_jobs"))
        run.duration_ms = int((time.monotonic() - started) * 1000)
        run.summary = _encode(result)
        db.commit()
        try:
            # Keep a week of two-minute ticks, without building a giant IN clause.
            cutoff = db.query(SchedulerRun.id).order_by(SchedulerRun.id.desc()).offset(5040).first()
            if cutoff:
                db.query(SchedulerRun).filter(SchedulerRun.id <= cutoff[0]).delete(
                    synchronize_session=False)
                db.commit()
        except Exception:
            db.rollback()
        return result


def _loop() -> None:
    from ..core.db import SessionLocal
    if _stop.wait(FIRST_DELAY_SEC):
        return
    while not _stop.is_set():
        try:
            with SessionLocal() as db:
                tick(db, source="auto")
        except Exception as exc:
            print(f"[autopilot] cycle failed ({type(exc).__name__})")
        if _stop.wait(INTERVAL_SEC):
            return


def history_running():
    return bool(_history_thread and _history_thread.is_alive() and not _stop.is_set())


def sync_history(db, now=None):
    """Read only from Graph. This path cannot submit invitations or send mail."""
    from . import observer_responses, outbound, outreach_guard
    with exclusive(db, HISTORY_LOCK) as acquired:
        if not acquired:
            return "busy"
        now = now or datetime.now(timezone.utc)
        gm = outbound._graph_and_mailbox(db)
        if not gm or not outreach_guard._mailbox(db):
            return "no_transport"
        gate = outreach_guard.refresh(db, gm[0], gm[1], now, worker=True)
        db.commit()
        # A tenant throttle or an invalid grant also affects the reply scan.
        if gate.get("sync_reason") not in {"access_denied","throttled","graph_timeout","graph_unavailable"}:
            observer_responses.refresh(db, now, worker=True)
            db.commit()
        return gate.get("sync_reason") or gate.get("reason") or "current"


def _history_loop():
    from ..core.db import SessionLocal
    if _stop.wait(12):
        return
    while not _stop.is_set():
        try:
            with SessionLocal() as db:
                if enabled_by_env():
                    sync_history(db)
        except Exception as exc:
            print(f"[autopilot] mailbox background sync failed ({type(exc).__name__})")
        if _stop.wait(60):
            return


def start() -> bool:
    """Start the Autopilot thread (idempotent). Returns whether it's running."""
    global _thread, _history_thread
    if not enabled_by_env():
        return False
    if _thread is not None and _thread.is_alive():
        return True
    _stop.clear()
    _thread = threading.Thread(target=_loop, name="pulse-autopilot", daemon=True)
    _thread.start()
    # Keep SQLite and its single writer on the existing sequential path.
    from ..core.db import engine
    if engine.dialect.name == "postgresql" and not history_running():
        _history_thread = threading.Thread(target=_history_loop, name="pulse-mail-sync", daemon=True)
        _history_thread.start()
    return True


def stop() -> None:
    _stop.set()


def status(db: Session) -> dict:
    now = datetime.now(timezone.utc)
    pulse = telemetry(db, now)
    runs = (db.query(SchedulerRun)
            .order_by(SchedulerRun.id.desc()).limit(10).all())
    running = _thread is not None and _thread.is_alive() and not _stop.is_set()
    age = pulse["last_tick_age_seconds"]
    eta = None
    if running and pulse["in_progress_seconds"] is None:
        eta = max(0, INTERVAL_SEC - age) if age is not None else FIRST_DELAY_SEC
    return {
        **pulse, "running": running, "interval_seconds": INTERVAL_SEC,
        "next_tick_eta_seconds": eta,
        "recent_runs": [{
            "ran_at": _aware(r.ran_at).isoformat(),
            "source": r.source, "ok": r.ok, "duration_ms": r.duration_ms,
            "summary": _decode(r.summary),
        } for r in runs],
    }
