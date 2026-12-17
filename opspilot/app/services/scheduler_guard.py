"""Serialize recurring work across API workers without holding a business transaction."""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
from threading import Lock

from sqlalchemy import text
from sqlalchemy.orm import Session

from ..models import SchedulerRun

# Separate namespace from app data and migrations. The PostgreSQL connection is
# dedicated, detached from the pool and closed on every path, including failures.
_LOCK_ID = 0x4256545343484544
_local = Lock()


@contextmanager
def exclusive(db: Session):
    """Yield False on contention. Do not queue another job behind a slow send."""
    if not _local.acquire(blocking=False):
        yield False
        return
    try:
        bind = db.get_bind()
        if bind.dialect.name == "sqlite":
            # Single-process development and test databases only.
            yield True
            return
        if bind.dialect.name != "postgresql":
            raise RuntimeError("Unsupported scheduler database")
        with bind.engine.connect() as conn:
            conn.detach()
            locked = conn.scalar(text("SELECT pg_try_advisory_lock(:k)"), {"k": _LOCK_ID})
            conn.commit()
            if not locked:
                yield False
                return
            db.info["_heartbeat_connection"] = conn
            try:
                yield True
            finally:
                db.info.pop("_heartbeat_connection", None)
    finally:
        _local.release()


def checkpoint(db: Session, phase: str) -> None:
    """Publish automatic progress outside the job transaction on PostgreSQL."""
    conn = db.info.get("_heartbeat_connection")
    run_id = db.info.get("_heartbeat_id")
    if conn is None or run_id is None:
        return
    # Never reconnect a lost advisory-lock session and continue the batch.
    if conn.invalidated or conn.closed:
        raise RuntimeError("Scheduler lock unavailable")
    result = conn.execute(SchedulerRun.__table__.update().where(
        SchedulerRun.id == run_id, SchedulerRun.source == "running"
    ).values(ran_at=datetime.now(timezone.utc), summary=phase))
    if result.rowcount != 1:
        raise RuntimeError("Scheduler progress record unavailable")
    conn.commit()
