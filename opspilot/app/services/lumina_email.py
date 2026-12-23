"""One-time mailbox challenges for Realm of Lumina only.

The API's private /gwkey volume persists across deployments. Back up the
identity key with that volume. A Portal SECRET_KEY rotation must not change
players' identities. No Portal accounts, cookies or sessions are issued here.
Public routes must check the Origin and bot guard before requesting a code.
"""
from __future__ import annotations

import hashlib
import hmac
import ipaddress
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import time
from contextlib import closing, contextmanager
from email.message import EmailMessage
from pathlib import Path
from urllib.parse import quote

from . import email_guard

_TTL = 600
_ATTEMPTS = 5
_INVALID = "Check your code or request another one."
_BUSY = "Email sign-in is temporarily unavailable. Try again later."
# Rolling windows in seconds, shared by all API workers. Bound both mailbox
# abuse and total outbound mail, even if the service restarts or delivery fails.
_SEND = (("recipient", 60, 1), ("recipient", 3600, 4), ("recipient", 86400, 8),
         ("ip", 900, 10), ("ip", 3600, 30),
         ("all", 300, 20), ("all", 3600, 100), ("all", 86400, 300))
_VERIFY = (("recipient", 3600, 15), ("ip", 600, 40), ("all", 600, 600))


class ChallengeError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code, self.detail = status_code, detail
        super().__init__(detail)


def _digest(key: bytes, purpose: str, value: str) -> bytes:
    return hmac.digest(key, ("lumina-v1:" + purpose + ":" + value).encode(), hashlib.sha256)


def _network(ip: str) -> str:
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return "unknown"
    if isinstance(addr, ipaddress.IPv6Address):
        return str(addr.ipv4_mapped or ipaddress.ip_network((addr, 64), strict=False))
    return str(addr)


def _identity_key(path: Path, initialized: bool) -> bytes:
    # Called under SQLite's write lock. Never silently rekey an existing world.
    if not path.exists() and not initialized:
        with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb") as out:
            out.write(secrets.token_bytes(32))
            out.flush()
            os.fsync(out.fileno())
    key = path.read_bytes()
    if len(key) != 32:
        raise OSError("Invalid identity key")
    return key


@contextmanager
def _transaction():
    try:
        folder = Path(os.environ.get("LUMINA_GW_PRIVATE_PATH", "/gwkey/private.pem")).parent
        path = folder / "lumina-email.sqlite3"
        # Refuse to silently create a nonpersistent directory.
        os.close(os.open(path, os.O_CREAT | os.O_RDWR, 0o600))
        with closing(sqlite3.connect(path, timeout=5)) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            initialized = conn.execute("PRAGMA user_version").fetchone()[0]
            key = _identity_key(folder / "lumina-email.key", bool(initialized))
            if not initialized:
                conn.execute("""CREATE TABLE codes (
                    token BLOB PRIMARY KEY, recipient BLOB UNIQUE NOT NULL,
                    proof BLOB NOT NULL, expires REAL NOT NULL, remaining INTEGER NOT NULL,
                    ready INTEGER NOT NULL DEFAULT 0)""")
                conn.execute("""CREATE TABLE hits (
                    action TEXT NOT NULL, at REAL NOT NULL, ip BLOB NOT NULL, recipient BLOB)""")
                conn.execute("CREATE INDEX recent ON hits(action, at)")
                conn.execute("PRAGMA user_version=1")
            now = time.time()
            conn.execute("DELETE FROM codes WHERE expires<=?", (now,))
            conn.execute("DELETE FROM hits WHERE action='send' AND at<=?", (now - 86400,))
            conn.execute("DELETE FROM hits WHERE action='verify' AND at<=?", (now - 3600,))
            yield conn, key, now
    except (OSError, sqlite3.Error):
        raise ChallengeError(503, _BUSY) from None


def _limit(conn, action, now, ip, recipient):
    for scope, seconds, cap in (_SEND if action == "send" else _VERIFY):
        sql = "SELECT count(*) FROM hits WHERE action=? AND at>?"
        args = [action, now - seconds]
        if scope != "all":
            if scope == "recipient" and recipient is None:
                continue
            sql += " AND ip=?" if scope == "ip" else " AND recipient=?"
            args.append(ip if scope == "ip" else recipient)
        if conn.execute(sql, args).fetchone()[0] >= cap:
            raise ChallengeError(429, "Too many attempts. Please wait before trying again.")
    conn.execute("INSERT INTO hits VALUES(?,?,?,?)", (action, now, ip, recipient))


def _mailbox(db):
    from fastapi import HTTPException
    from ..api.routes.mailbox import _resolve_mailbox
    try:
        return _resolve_mailbox(db, None)
    except HTTPException as exc:
        if exc.status_code in (400, 503):  # no default sender or no saved mailbox
            return None
        raise


def _send_smtp(address, subject, text):
    # The shared SMTP helper logs addresses. Keep sign-in delivery private
    # and require authenticated TLS with certificate verification.
    from ..core.config import get_settings
    s = get_settings()
    if not (s.SMTP_HOST and s.SMTP_STARTTLS and s.SMTP_USER and s.SMTP_PASSWORD):
        raise ChallengeError(503, _BUSY)
    message = EmailMessage()
    message["From"] = s.SMTP_FROM or s.SUPPORT_EMAIL
    message["To"] = address
    message["Subject"] = subject
    message.set_content(text)
    from .email import service_html, SIGNATURE_HEADER, SIGNATURE_VERSION
    from .mail_signature import add_html_alternative
    html = service_html(str(message["From"]), text, "lumina")
    if html:
        message[SIGNATURE_HEADER] = SIGNATURE_VERSION
        add_html_alternative(message, html)
    with smtplib.SMTP(s.SMTP_HOST, s.SMTP_PORT, timeout=15) as smtp:
        smtp.starttls(context=ssl.create_default_context())
        smtp.login(s.SMTP_USER, s.SMTP_PASSWORD)
        if smtp.send_message(message):
            raise ChallengeError(503, _BUSY)


def _deliver(db, address: str, code: str):
    subject = "Your Realm of Lumina sign-in code"
    text = (f"Enter {code} in Realm of Lumina to sign in. This code expires in 10 minutes.\n\n"
            "Never share this code. If you did not request it, ignore this message.\n\n"
            "BVTech Gaming · Realm of Lumina\nlumina.bvtech.org")
    mailbox = _mailbox(db)
    if mailbox is None:
        return _send_smtp(address, subject, text)
    graph, sender = mailbox
    # GraphClient.send_mail always keeps a plaintext copy in Sent Items.
    # Use its authenticated transport with sender-side copies disabled.
    # Never fall back on ambiguous delivery errors, which can send twice.
    from .email import graph_signature_headers, service_html
    from .mail_signature import graph_inline
    message = {"subject": subject, "body": {"contentType": "Text", "content": text},
               "toRecipients": [{"emailAddress": {"address": address}}]}
    html = service_html(sender, text, "lumina")
    if html:
        content, images = graph_inline(html)
        message["body"] = {"contentType": "HTML", "content": content}
        message["internetMessageHeaders"] = graph_signature_headers()
        if images:
            message["attachments"] = images
    graph._post(f"/users/{quote(sender, safe='')}/sendMail", {
        "message": message,
        "saveToSentItems": False,
    })


def request_code(db, email: str, ip: str) -> str:
    address = email.strip().lower() if isinstance(email, str) else ""
    if (len(address) > 254 or not address.isascii() or not email_guard.check(address)[0]
            or len(address.partition("@")[0]) > 64):
        raise ChallengeError(400, "Enter a valid email address.")
    challenge = secrets.token_urlsafe(32)
    code = f"{secrets.randbelow(1_000_000):06d}"
    with _transaction() as (conn, key, now):
        recipient = _digest(key, "recipient", address)
        _limit(conn, "send", now, _digest(key, "ip", _network(ip)), recipient)
        token = _digest(key, "token", challenge)
        proof = _digest(key, "code", challenge + ":" + code)
        conn.execute("""INSERT OR REPLACE INTO codes
                     (token, recipient, proof, expires, remaining) VALUES(?,?,?,?,?)""",
                     (token, recipient, proof, now + _TTL, _ATTEMPTS))

    # Release the write lock for the network request. A delayed response
    # cannot activate another request or invalidate a newer challenge.
    try:
        _deliver(db, address, code)
    except Exception:
        with _transaction() as (conn, _, _):
            conn.execute("DELETE FROM codes WHERE token=?", (token,))
        raise ChallengeError(503, _BUSY) from None
    with _transaction() as (conn, _, _):
        if not conn.execute("UPDATE codes SET ready=1 WHERE token=?", (token,)).rowcount:
            raise ChallengeError(400, _INVALID)
    return challenge


def verify_code(challenge: str, code: str, ip: str) -> str:
    if not isinstance(challenge, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{43}", challenge):
        raise ChallengeError(400, _INVALID)
    if not isinstance(code, str) or not re.fullmatch(r"[0-9]{6}", code):
        raise ChallengeError(400, _INVALID)
    with _transaction() as (conn, key, now):
        token = _digest(key, "token", challenge)
        row = conn.execute("SELECT recipient,proof,remaining FROM codes WHERE token=? AND ready=1",
                           (token,)).fetchone()
        _limit(conn, "verify", now, _digest(key, "ip", _network(ip)), row[0] if row else None)
        if row:
            recipient, proof, remaining = row
            if hmac.compare_digest(proof, _digest(key, "code", challenge + ":" + code)):
                conn.execute("DELETE FROM codes WHERE token=?", (token,))
                return "mail:" + _digest(key, "subject", recipient.hex()).hex()
            if remaining <= 1:
                conn.execute("DELETE FROM codes WHERE token=?", (token,))
            else:
                conn.execute("UPDATE codes SET remaining=remaining-1 WHERE token=?", (token,))
    # Commit counters and consumed attempts before reporting failed verification.
    raise ChallengeError(400, _INVALID)
