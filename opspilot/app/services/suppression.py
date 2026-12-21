"""Global email suppression list + signed one-click unsubscribe tokens.

Any address on this list is NEVER emailed again by any outreach sender (client
prospecting, and the disabled personal/legal one-shot channel). This is the
do-not-contact backbone behind the public unsubscribe page.

Links use authenticated encryption scoped to unsubscribe. Old signed links
remain valid. Suppressions live in the existing platform configuration.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import re
import threading
from contextlib import contextmanager
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from . import crypto, secure_config

PROVIDER = "email_suppression"


def _secret() -> bytes:
    from ..core.config import get_settings
    return (get_settings().SECRET_KEY or "bvtech-suppression").encode()


def normalize(email: str) -> str:
    return (email or "").strip().lower()


def valid_email(email: str) -> bool:
    e = normalize(email)
    return bool(len(e) <= 254 and re.fullmatch(r'[^\s@<>,;:"\\\x00-\x1f]+@[^\s@<>,;:"\\\x00-\x1f]+\.[^\s@<>,;:"\\\x00-\x1f]+', e))


# Reuse the platform's Fernet helper. The encrypted purpose prefix keeps
# other payloads from being accepted here. There is no opt-out expiry.
_PURPOSE = "bvtech:unsubscribe:v2:"


def token_for(email: str) -> str:
    return "u2_" + crypto.encrypt(_PURPOSE + normalize(email)).rstrip("=")


def email_from_token(token: str) -> str | None:
    if not token or len(token) > 1600:
        return None
    if token.startswith("u2_") and "." not in token:
        encrypted = token[3:]
        if not re.fullmatch(r"[a-zA-Z0-9_-]+", encrypted):
            return None
        value = crypto.decrypt(encrypted + "=" * (-len(encrypted) % 4))
        if not value or not value.startswith(_PURPOSE):
            return None
        email = normalize(value[len(_PURPOSE):])
        return email if valid_email(email) else None
    # Legacy signed links, including those already in recipients' inboxes.
    try:
        body, sig = (token or "").rsplit(".", 1)
        e = base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)).decode()
        exp = hmac.new(_secret(), ("unsub:" + normalize(e)).encode(),
                       hashlib.sha256).hexdigest()[:20]
        if not hmac.compare_digest(sig, exp):
            return None
        return normalize(e)
    except Exception:  # noqa: BLE001
        return None


# --------------------------------------------------------------------------- #
# The list
# --------------------------------------------------------------------------- #
_local_lock = threading.RLock()


@contextmanager
def _lock(db: Session):
    # One platform-level map, including first insert. PostgreSQL serializes
    # writers across workers until upsert_platform commits the transaction.
    if db.get_bind().dialect.name == "postgresql":
        from sqlalchemy import text
        db.execute(text("SELECT pg_advisory_xact_lock(476832, 8058)"))
        yield
    else:
        with _local_lock:
            yield


def _load(db: Session) -> dict:
    conn = secure_config.get_platform(db, PROVIDER)
    if conn is not None:
        # Sessions may have loaded an earlier version before the lock.
        db.refresh(conn, attribute_names=["config"])
    cfg = dict((conn.config if conn else None) or {})
    return dict(cfg.get("emails") or {})


def is_suppressed(db: Session, email: str) -> bool:
    if not email:
        return False
    return normalize(email) in _load(db)


def suppress(db: Session, email: str, source: str = "unsubscribe") -> bool:
    """Add an address to the do-not-contact list. Returns True if it is now
    suppressed (including when it already was). Idempotent."""
    e = normalize(email)
    if not valid_email(e):
        return False
    with _lock(db):
        emails = _load(db)
        if e not in emails:
            emails[e] = {"ts": datetime.now(timezone.utc).isoformat(), "src": source[:40]}
            secure_config.upsert_platform(db, PROVIDER, "Email Suppression", "System",
                                          {"emails": emails})
        return True


def unsuppress(db: Session, email: str) -> bool:
    """Remove an address (staff action — someone re-opted-in). Returns True if it
    was present and removed."""
    e = normalize(email)
    with _lock(db):
        emails = _load(db)
        if e in emails:
            emails.pop(e, None)
            secure_config.upsert_platform(db, PROVIDER, "Email Suppression", "System",
                                          {"emails": emails})
            return True
        return False


def count(db: Session) -> int:
    return len(_load(db))


def all_entries(db: Session) -> list[dict]:
    return sorted(({"email": k, **(v if isinstance(v, dict) else {})}
                   for k, v in _load(db).items()),
                  key=lambda r: r.get("ts") or "", reverse=True)


# --------------------------------------------------------------------------- #
# The unsubscribe link + email footer (CAN-SPAM: clear opt-out on every message)
# --------------------------------------------------------------------------- #
def unsubscribe_url(email: str, base: str | None = None) -> str:
    if base is None:
        # Fragments never travel in HTTP requests or Referer headers.
        return f"https://bvtech.org/optout/#e={token_for(email)}"
    return f"{base.rstrip('/')}/unsubscribe?e={token_for(email)}"


def unsubscribe_line(email: str, base: str | None = None) -> str:
    """The plain-text opt-out line appended to outreach emails."""
    return ("Don't want these emails? Unsubscribe instantly: "
            + unsubscribe_url(email, base))


def oneclick_url(email: str, base: str | None = None) -> str:
    """RFC 8058 one-click POST target referenced by the ``List-Unsubscribe``
    header. Gmail/Outlook POST here (body ``List-Unsubscribe=One-Click``) when the
    recipient taps the mail client's native Unsubscribe button — the signed token
    in the query string is the authorization, so no session or page is needed."""
    if base is None:
        from ..core.config import get_settings
        base = (get_settings().PUBLIC_BASE_URL or "https://portal.bvtech.org")
    return (f"{base.rstrip('/')}/api/public-tools/unsubscribe/oneclick"
            f"?token={token_for(email)}")


def list_unsubscribe_headers(email: str, mailto: str,
                             base: str | None = None) -> dict:
    """RFC 2369 + RFC 8058 headers that make Gmail and Outlook render a native,
    one-click **Unsubscribe** control at the top of the message — the "m365-level"
    opt-out. Includes BOTH a mailto: (honored by the reply watcher, which treats an
    'unsubscribe' reply as an opt-out) and the HTTPS one-click endpoint, plus the
    ``List-Unsubscribe-Post`` signal that enables true one-click with no landing
    page. ``mailto`` is the sending mailbox."""
    one = oneclick_url(email, base)
    mt = normalize(mailto) or "unsubscribe@bvtech.org"
    return {
        "List-Unsubscribe": f"<mailto:{mt}?subject=unsubscribe>, <{one}>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    }
