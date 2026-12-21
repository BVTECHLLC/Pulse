"""One personal invitation per owner decision. No discovery, CRM writes or follow-ups.

Only an explicit schedule request can create a queued row. A durable reservation
and the shared mailbox counters commit together before submitting a single MIME
message. A reservation is never replayed, including after a crash or timeout.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import os
from uuid import uuid4
from zoneinfo import ZoneInfo

from sqlalchemy import func

from ..models import CrmActivity, CrmContact, IntegrationConnection
from . import civic_observers as civic, deliverability, email_guard, outbound
from . import outreach_guard as guard, secure_config, suppression

PROVIDER = "observer_delivery"
FIELD = "private_invitations"
MAILBOX = "help@bvtech.org"
_CT = ZoneInfo("America/Chicago")
_FIELDS = ("id", "organization", "email", "consent_ref", "status", "updated_at", "reason")


def _read(db):
    conn = secure_config.get_platform(db, PROVIDER)
    if conn is None:
        return []
    config = conn.config or {}
    if not str(config.get(FIELD, "")).startswith("enc::"):
        raise ValueError("Invitation storage unavailable.")
    rows = json.loads(secure_config.get_secret(config, FIELD))
    if not isinstance(rows, list):
        raise ValueError("Invitation storage unavailable.")
    return rows


def _stage(db, rows):
    """Flush only. The caller commits both the queue and the associated change."""
    conn = secure_config.get_platform(db, PROVIDER)
    if conn is None:
        conn = IntegrationConnection(provider=PROVIDER, name="Observer invitations",
                                     client_id=None, enabled=True, category="System", config={})
        db.add(conn)
    conn.config = secure_config.encrypt_config(
        {FIELD: json.dumps(rows, separators=(",", ":"))}, previous=conn.config)
    db.flush()


def private_addresses(db):
    """Prevent civic-only holds from appearing in the sales dashboard."""
    conn = secure_config.get_platform(db, civic.PROVIDER)
    # Some legacy civic contacts were never tagged. Resolve the complete
    # address set first so activity order cannot change the sales totals.
    prior = db.query(CrmContact.email).join(CrmActivity, CrmActivity.contact_id == CrmContact.id).filter(
        CrmActivity.meta["campaign"].as_string() == "court_support").distinct()
    return ({suppression.normalize(email) for (email,) in prior} |
            {r["email"] for r in _read(db)} |
            {civic._address(r) for r in civic._records(conn)}) - {""}


def _disabled(db):
    mode = outbound._env_mode()
    if mode in {"test", "off"}:
        return mode
    if mode == "portal" and not outbound.get_config(db)["enabled"]:
        return "off"
    if os.getenv("PULSE_OBSERVER_DELIVERY", "auto").strip().lower() not in {"auto", "live"}:
        return "off"
    conn = secure_config.get_platform(db, PROVIDER)
    if conn is not None and not conn.enabled:
        return "off"
    if guard._mailbox(db) != MAILBOX:
        return "mailbox_mismatch"
    return ""


def _recent(rows, now):
    return any(row.get("reserved_at") and (
        (stamp := datetime.fromisoformat(row["reserved_at"])) > now - timedelta(days=1)
        or stamp.astimezone(_CT).date() == now.astimezone(_CT).date()) for row in rows)


def status(db):
    """Owner only. No transport, DNS check, receipt mutation or queue creation."""
    rows = _read(db)
    paused = _disabled(db)
    reason = paused or ("daily_limit" if _recent(rows, guard._now()) else guard.status(db)["reason"])
    return {"enabled": not paused, "reason": reason, "mailbox": MAILBOX, "limit": 1,
            "queued": sum(r["status"] == "queued" for r in rows),
            "accepted": sum(r["status"] == "accepted" for r in rows),
            "uncertain": sum(r["status"] in {"reserved", "uncertain"} for r in rows),
            "items": [{k: r[k] for k in _FIELDS} for r in reversed(rows)]}


def _permission(db, address, consent_ref):
    conn = secure_config.get_platform(db, civic.PROVIDER)
    if not conn or not conn.enabled:
        return None
    rows = civic._records(conn)
    same = [r for r in rows if civic._address(r) == address]
    if len(same) != 1:
        return None
    item = civic._review_row(same[0], guard._now().date())
    if (not item or item["consent_ref"] != consent_ref or not email_guard.check(address)[0]
            or address.partition("@")[2] in email_guard.ALLOW):
        return None
    if any(civic._identities(other) & civic._identities(item) for other in rows if other is not same[0]):
        return None
    return item


def _revision(item):
    # A permission edit, identity change or copy change requires a new decision.
    return sha256(json.dumps([item, MAILBOX, civic.SUBJECT, civic.BODY],
                             sort_keys=True).encode()).hexdigest()


def _blocked(db, address):
    domain = address.partition("@")[2]
    return (civic._history(db)(domain) or guard.fingerprint(address) in guard.holds(db)
            or db.query(CrmContact.id).filter(
                func.lower(func.trim(CrmContact.email)).endswith("@" + domain)).first() is not None)


def _transition(row, kind, reason, now):
    row.update(status=kind, reason=reason, updated_at=now.isoformat())


def schedule(db, *, email, consent_ref, confirmed):
    """Record an explicit owner decision. No transport or automatic permission import."""
    if confirmed is not True:
        raise civic.DirectoryError("Confirm this single invitation first.")
    guard._lock(db)
    civic._serialize(db, 61382219)
    address = suppression.normalize(email)
    item = _permission(db, address, consent_ref)
    if not item or _blocked(db, address):
        raise civic.DirectoryError("Check the current permission and contact history.")
    if _disabled(db):
        raise civic.DirectoryError("Invitation delivery is paused or the mailbox is unavailable.")
    rows = _read(db)
    if any(civic._identities(item) & civic._identities(r) and r["status"] not in {"cancelled", "held"}
           for r in rows):
        raise civic.DirectoryError("An invitation is already scheduled or has been attempted.")
    row = {k: item[k] for k in ("email", "consent_ref", "organization")}
    row.update(id=uuid4().hex, revision=_revision(item))
    _transition(row, "queued", "owner_scheduled", guard._now())
    rows.append(row)
    _stage(db, rows)
    db.commit()
    return status(db)


def cancel(db, *, id):
    guard._lock(db)
    rows = _read(db)
    row = next((r for r in rows if r["id"] == id and r["status"] == "queued"), None)
    if not row:
        raise civic.DirectoryError("This invitation is no longer queued.")
    _transition(row, "cancelled", "owner_cancelled", guard._now())
    _stage(db, rows)
    db.commit()
    return status(db)


def revoke(db, email):
    """Withdraw pending invitations in the same commit as the permission."""
    guard._lock(db)
    try:
        rows = _read(db)
    except (ValueError, TypeError, KeyError):
        # A damaged queue must not prevent withdrawal. Freeze it before repair.
        conn = secure_config.get_platform(db, PROVIDER)
        if conn:
            conn.enabled = False
            db.flush()
        rows = []
    for row in rows:
        if row["status"] == "queued" and row["email"] == suppression.normalize(email):
            _transition(row, "cancelled", "permission_withdrawn", guard._now())
            _stage(db, rows)
            break
    return civic.revoke_permission(db, email)


def _result(reason, ran=False):
    return {"ran": ran, "reason": reason, "accepted": int(reason == "provider_accepted")}


def _reserve(db, candidate, now, mx):
    guard._lock(db)
    civic._serialize(db, 61382219)
    rows = _read(db)
    row = next((r for r in rows if r["id"] == candidate["id"] and r["status"] == "queued"), None)
    reason = _disabled(db) or guard.status(db, now)["reason"]
    if not row or reason or _recent(rows, now):
        db.rollback()
        return reason or "already_handled"
    address = row["email"]
    item = _permission(db, address, row["consent_ref"])
    if (not item or _revision(item) != row["revision"] or row["revision"] != candidate["revision"]
            or _blocked(db, address)):
        _transition(row, "held", "permission_or_history_changed", now)
    elif not mx[0]:
        if mx[1] == "dns_unavailable":
            row["retry_at"] = (now + timedelta(hours=1)).isoformat()
            _transition(row, "queued", "dns_unavailable", now)
        else:
            _transition(row, "held", "mail_domain_unverified", now)
    else:
        guard.check_optout(db, [address])
        state = guard._read(db)
        stamp = now.isoformat()
        state["prior"][guard.fingerprint(address)] = "reserved"
        for host in (address.partition("@")[2], civic._organization_domain(address.partition("@")[2])):
            state["domains"][guard.fingerprint(host)] = True
        state["attempts"] = [s for s in state["attempts"]
                             if datetime.fromisoformat(s) > now - timedelta(days=1)] + [stamp]
        row["reserved_at"] = stamp
        _transition(row, "reserved", "check_sent_items_before_any_action", now)
        _stage(db, rows)
        guard._save(db, state)
        return ""
    _stage(db, rows)
    db.commit()
    return row["reason"]


def _receipt(db, key, kind, reason):
    guard._lock(db)
    rows = _read(db)
    row = next(r for r in rows if r["id"] == key and r["status"] == "reserved")
    _transition(row, kind, reason, guard._now())
    _stage(db, rows)
    db.commit()
    return _result(reason, True)


def _still_current(db, row):
    """Check again after the reservation commit, ignoring only our own quota use."""
    address = row["email"]
    item = _permission(db, address, row["consent_ref"])
    if not item or _revision(item) != row["revision"] or _disabled(db):
        return False
    state = guard._read(db)
    if (guard._readiness(state, MAILBOX, guard._now()) or
            state["prior"].get(guard.fingerprint(address)) != "reserved"):
        return False
    host = civic._organization_domain(address.partition("@")[2])
    if any(civic._organization_domain(entry["email"].partition("@")[2]) == host
           for entry in suppression.all_entries(db)):
        return False
    guard.check_optout(db, [address])
    return True


def tick(db, now=None):
    """Called only by the automatic heartbeat. Never returns recipient information."""
    now = (now or guard._now()).astimezone(timezone.utc)
    try:
        rows = _read(db)
        row = next((r for r in rows if r["status"] == "queued"
                    and r.get("retry_at", "") <= now.isoformat()), None)
        if not row:
            return _result("empty")
        if reason := _disabled(db):
            return _result(reason)
        if not 9 <= now.astimezone(_CT).hour < 18:
            return _result("outside_send_window")
        if _recent(rows, now):
            return _result("daily_limit")
        source = outbound._graph_and_mailbox(db)
        if not source or suppression.normalize(source[1]) != MAILBOX:
            return _result("no_transport")
        graph = source[0]
        gate = guard.refresh(db, graph, MAILBOX, now)
        if not gate["ready"]:
            return _result(gate["reason"])
        address = row["email"]
        mx = deliverability.is_sendable(address)
        if reason := _reserve(db, row, now, mx):
            return _result(reason)
        # A withdrawal after reservation still wins. No automatic retry for
        # an exception from this point on, even if Graph never responded.
        db.expire_all()
        body = civic.BODY + "\n\nUnsubscribe\n" + suppression.unsubscribe_url(address)
        headers = suppression.list_unsubscribe_headers(address, MAILBOX)
        if not _still_current(db, row):
            return _receipt(db, row["id"], "held", "permission_or_mailbox_changed")
        # MIME From is also the reply destination. Never inject Reply-To, Cc,
        # Bcc, custom HTML, a commercial signature, tracking or an attachment.
        try:
            graph.send_mail(MAILBOX, [address], civic.SUBJECT, body, html=False, headers=headers)
        except Exception:
            return _receipt(db, row["id"], "uncertain", "provider_unconfirmed")
        return _receipt(db, row["id"], "accepted", "provider_accepted")
    except Exception:
        db.rollback()
        return _result("unavailable")
