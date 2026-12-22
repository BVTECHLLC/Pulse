"""Read private invitation responses from Graph without creating sales records.

A bounded all-folder scan starts at the first invitation. Checkpoints are saved
only after a complete page and overlap on subsequent scans. Keep just the latest
UTC time by address fingerprint and response type, never message text or IDs.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import re
from urllib.parse import quote

from ..models import CrmActivity, CrmContact
from . import civic_observers, observer_delivery as delivery, outbound
from . import outreach_guard as guard, secure_config, suppression
from .outbound_campaigns import FAITH_TAG_SET

PROVIDER = "observer_responses"
FIELD = "private_receipts"
PAGES = 2
POLL = timedelta(minutes=5)
FRESH = timedelta(minutes=20)
MAILBOX = delivery.MAILBOX
_KINDS = {"reply_at", "automatic_at", "hold_at", "stop_at", "bounce_at"}


def _utc(value):
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return value.astimezone(timezone.utc) if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _tagged(tags):
    return bool({str(tag).strip().lower() for tag in tags or []}
                & (FAITH_TAG_SET | {"campaign:court_support"}))


def protected_addresses(db):
    """Include duplicates and historical groups even when an old send has no tag."""
    return delivery.private_addresses(db) | {
        suppression.normalize(addr) for addr, tags in db.query(CrmContact.email, CrmContact.tags)
        if addr and _tagged(tags)}


def _subject(value):
    # Only used in process to link an incoming message to the invitation.
    return re.sub(r"^(?:(?:re|aw|sv|fw|fwd)\s*:\s*|\[external\]\s*)+",
                  "", " ".join((value or "").casefold().split()))


def _targets(db):
    targets = {}

    def add(address, stamp, subject):
        address = suppression.normalize(address)
        if (not suppression.valid_email(address) or not stamp or
                address.endswith(("@bvtech.org", "@jordanpolasek.com", ".test", ".invalid"))):
            return
        start = _utc(stamp)
        target = targets.setdefault(address, {"since": start, "subjects": set()})
        target["since"] = min(target["since"], start)
        if _subject(subject):
            target["subjects"].add(_subject(subject))

    for row in delivery._read(db):
        if row.get("status") in {"accepted", "reserved", "uncertain"}:
            add(row["email"], row.get("reserved_at") or row["updated_at"], civic_observers.SUBJECT)
    sends = (db.query(CrmContact.email, CrmContact.tags, CrmActivity.created_at,
                      CrmActivity.subject, CrmActivity.meta)
             .join(CrmActivity, CrmActivity.contact_id == CrmContact.id)
             .filter(CrmActivity.direction == "outbound", CrmActivity.type == "email"))
    for address, tags, stamp, subject, meta in sends.yield_per(500):
        if _tagged(tags) or (isinstance(meta, dict) and meta.get("campaign") == "court_support"):
            add(address, stamp, subject)
    return targets


def _read(db):
    conn = secure_config.get_platform(db, PROVIDER)
    if not conn:
        return {"events": {}, "checked_at": None, "reason": "no_history"}
    if not str((conn.config or {}).get(FIELD, "")).startswith("enc::"):
        raise ValueError("Invalid response history")
    state = json.loads(secure_config.get_secret(conn.config, FIELD))
    if not isinstance(state.get("events"), dict):
        raise ValueError("Invalid response history")
    return state


def _save(db, state):
    secure_config.upsert_platform(db, PROVIDER, "Invitation response status", "System",
                                  {FIELD: json.dumps(state, separators=(",", ":"))})


def _status(state, now):
    checked = state.get("checked_at")
    reason = state.get("reason", "no_history")
    if reason == "current" and (not checked or not timedelta() <= now - _utc(checked) <= FRESH):
        reason = "stale"
    return {"complete": reason == "current", "checked_at": checked, "reason": reason,
            "sync_reason": state.get("sync_reason", reason), "sync_at": state.get("sync_at"),
            "pages_read": state.get("pages_read", 0), "messages_read": state.get("messages_read", 0),
            "last_batch_pages": state.get("last_batch_pages", 0), "retry_at": state.get("retry_at")}


def snapshot(db):
    """A read-only owner view. Only reconstruct addresses with a documented send."""
    try:
        state = _read(db)
        addresses = {}
        for addr, target in _targets(db).items():
            events = state["events"].get(guard.fingerprint(addr), {})
            timestamps = {k: _utc(v).isoformat() for k, v in events.items()
                          if k in _KINDS and _utc(v) >= target["since"]}
            if timestamps:
                addresses[addr] = timestamps
        return {**_status(state, guard._now()), "addresses": addresses}
    except Exception:
        return {"checked_at": None, "complete": False,
                "reason": "history_unavailable", "addresses": {}}


def _record(db, state, addr, key, received):
    events = state["events"].setdefault(guard.fingerprint(addr), {})
    if key in events and _utc(events[key]) >= received:
        return
    if key in {"stop_at", "bounce_at"}:
        if not suppression.suppress(db, addr, "m365_" + key.removesuffix("_at")):
            raise ValueError("Suppression unavailable")
    events[key] = received.isoformat()


def _classify(db, state, targets, message):
    if message["isDraft"] is True:
        return
    if message["isDraft"] is not False:
        raise ValueError("Missing draft state")
    sender = suppression.normalize(((message["from"] or {}).get("emailAddress") or {}).get("address"))
    if not sender or sender.endswith(("@bvtech.org", "@jordanpolasek.com")) and not guard._notice_sender(sender):
        return
    subject = message["subject"] or ""
    preview = message["bodyPreview"] or ""
    received = _utc(message["receivedDateTime"])
    if guard._notice_sender(sender) and outbound._re_ndr_subject(subject):
        disposition = guard.delivery_issue(subject, preview)
        for addr in guard.failure_targets(sender, preview, MAILBOX):
            if addr in targets and received >= targets[addr]["since"]:
                _record(db, state, addr, "bounce_at" if disposition == "bounce" else "hold_at", received)
        return
    if sender not in targets or received < targets[sender]["since"] or guard._notice_sender(sender):
        return
    if guard.automatic_reply(subject, preview):
        kind = "automatic_at"
    elif guard.wants_stop(subject, preview):
        kind = "stop_at"
    elif (_subject(subject) in targets[sender]["subjects"] or
          (not targets[sender]["subjects"] and re.match(r"^re\s*:", subject, re.I))):
        # A different subject from a busy role mailbox may be unrelated.
        kind = "reply_at"
    else:
        return
    _record(db, state, sender, kind, received)


def _path(start, end):
    fmt = "%Y-%m-%dT%H:%M:%SZ"
    return ("/users/" + quote(MAILBOX, safe="") + "/messages?$top=150"
            "&$select=from,isDraft,subject,bodyPreview,receivedDateTime"
            "&$filter=receivedDateTime%20ge%20" + start.strftime(fmt)
            + "%20and%20receivedDateTime%20lt%20" + end.strftime(fmt)
            + "&$orderby=receivedDateTime%20asc")


def _checkpoint(db, original, state):
    """A slow worker cannot replace the progress of a newer mailbox scan."""
    guard._lock(db)
    latest = _read(db)
    keys = ("cursor", "checked_at", "until", "first", "sync_at")
    if any(latest.get(k) != original.get(k) for k in keys):
        db.rollback()
        return latest
    _save(db, state)
    return state


def refresh(db, now, *, worker=False):
    """Bounded response scan. Never send or expose contact information."""
    now = _utc(now)
    try:
        state = _read(db)
        original = state.copy()
        targets = _targets(db)
    except Exception:
        db.rollback()
        return {"ran": False, "complete": False, "checked_at": None, "reason": "history_unavailable"}
    if not targets:
        return {"ran": False, "complete": False, "checked_at": None, "reason": "no_history"}
    previous = state.get("checked_at")
    retry_at = reason = ""
    resumed = False
    pages = messages = 0
    deadline = guard._ticks() + (8 if worker else 4)
    try:
        first = min(t["since"] for t in targets.values())
        # Allow a later import of older legacy sends to expand coverage.
        if not state.get("first") or first < _utc(state["first"]):
            previous = None
            state.update(first=first.isoformat(), checked_at=None, cursor="", reason="scanning")
        checked = _utc(state["checked_at"]) if state.get("checked_at") else None
        if (state["reason"] == "current" and checked and timedelta() <= now - checked < POLL):
            return {"ran": False, **_status(state, now)}
        if state.get("retry_at") and now < _utc(state["retry_at"]):
            return {"ran": False, **_status(state, now)}
        source = outbound._graph_and_mailbox(db)
        if not source or suppression.normalize(source[1]) != MAILBOX or guard._mailbox(db) != MAILBOX:
            state.update(reason="mailbox_unavailable", sync_reason="mailbox_unavailable",
                         last_batch_pages=0, sync_at=now.isoformat())
            state = _checkpoint(db, original, state)
            return {"ran": False, **_status(state, now)}
        start = max(first, checked - timedelta(minutes=10)) if checked else first
        if not state.get("cursor"):
            state["until"] = now.isoformat()
        end = _utc(state["until"])
        path = guard.validated_cursor(state.get("cursor"), MAILBOX)
        resumed = bool(path)
        path = path or _path(start, end)
        visited = set()
        for _ in range(8 if worker else PAGES):
            if pages and guard._ticks() >= deadline:
                break
            visited.add(path)
            try:
                page = source[0]._get(path)
            except Exception as exc:
                reason, retry_at = guard.page_error(exc, now, original.get("sync_failures", 0) if not pages else 0)
                raise
            if "error" in page or not isinstance(page["value"], list):
                raise ValueError("Incomplete Graph page")
            for item in page["value"]:
                _classify(db, state, targets, item)
            path = guard._next(page.get("@odata.nextLink"), MAILBOX)
            if path in visited or ("@odata.nextLink" in page and not path):
                raise guard.CursorError("Invalid continuation")
            pages += 1
            messages += len(page["value"])
            state["cursor"] = path
            if not path:
                state["checked_at"] = end.isoformat()
                state["reason"] = "catch_up" if resumed or now - end > FRESH else "current"
                break
            state["reason"] = "scanning"
    except Exception as exc:
        db.rollback()
        reason = reason or ("invalid_cursor" if isinstance(exc, guard.CursorError) else "malformed_page")
        if reason in ("cursor_expired", "invalid_cursor"):
            state["cursor"] = ""
        state.update(checked_at=previous, reason="scan_failed")
    state.update(guard.scan_stats(original, now, resumed, pages, messages,
                                  reason or state["reason"], retry_at))
    try:
        state = _checkpoint(db, original, state)
    except Exception:
        db.rollback()
        return {"ran": True, "complete": False, "checked_at": previous, "reason": "write_failed"}
    return {"ran": True, **_status(state, now)}
