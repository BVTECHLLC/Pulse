"""Pulse Inbox Guardian. Each mailbox has a separate encrypted, revisioned policy."""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from sqlalchemy import Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from ..core.config import get_settings
from ..core.db import Base, SessionLocal
from ..models import M365Connection
from . import crypto, secure_config
from .guardian_graph import FOLDERS, Mail, MailFault, stamp, utc
from .guardian_policy import address, decide, domain, identity, target


class Profile(Base):
    __tablename__ = "guardian_mailboxes"
    __table_args__ = (UniqueConstraint("tenant", "mailbox"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tenant: Mapped[str] = mapped_column(String(253))
    mailbox: Mapped[str] = mapped_column(String(254))
    connection: Mapped[int] = mapped_column(Integer)
    client: Mapped[int] = mapped_column(Integer)
    sealed: Mapped[str] = mapped_column(Text)
    revision: Mapped[int] = mapped_column(Integer, default=1)
    __mapper_args__ = {"version_id_col": revision}


def now():
    return datetime.now(timezone.utc)


def normalize_tenant(raw):
    value = raw.strip().lower()
    if re.fullmatch(r"[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}", value):
        return value
    return domain(value)


def house(db):
    row = secure_config.get_platform(db, "m365_mailbox")
    if not row or not row.enabled:
        raise MailFault("Connect the platform mailbox under Settings first.")
    config = row.config or {}
    if not secure_config.configured(config, ("tenant_id", "client_id", "client_secret", "mailbox")):
        raise MailFault("Complete the platform mailbox settings.")
    return config


def linked(db, connection, mailbox):
    if not connection:
        cfg = house(db)
        if address(cfg["mailbox"]) != mailbox:
            raise MailFault("Use the mailbox saved in Pulse Settings.")
        return normalize_tenant(cfg["tenant_id"]), 0
    conn = db.get(M365Connection, connection)
    if not conn or conn.status != "connected" or not conn.client_id:
        raise MailFault("The customer connection is unavailable.")
    return normalize_tenant(conn.tenant_id), conn.client_id


def client(db, p):
    if linked(db, p.connection, p.mailbox) != (p.tenant, p.client):
        raise MailFault("The tenant binding changed. Filtering paused.")
    try:
        if p.connection:
            return Mail(p.tenant, p.mailbox)
        cfg = house(db)
        return Mail(p.tenant, p.mailbox, cfg["client_id"], secure_config.get_secret(cfg, "client_secret"))
    except MailFault:
        raise
    except Exception:
        raise MailFault("Verify the saved Microsoft app configuration.") from None


def open_state(p):
    data = crypto.decrypt(p.sealed)
    if not data:
        raise MailFault("Cannot open policy. Verify the Pulse vault key.")
    state = json.loads(data)
    if state["binding"] != [p.tenant, p.connection, p.client, p.mailbox]:
        raise MailFault("Mailbox binding mismatch.")
    return state


def record(s, actor, action):
    s["log"] = [{"at": stamp(now()), "actor": actor, "action": action}] + s["log"][:99]


def persist(db, p, s):
    p.sealed = crypto.encrypt(json.dumps(s, separators=(",", ":")))
    db.add(p)
    db.commit()


def add(db, connection, mailbox, actor, *, automatic=False):
    mailbox = address(mailbox)
    tenant, customer = linked(db, connection, mailbox)
    p = Profile(tenant=tenant, connection=connection, client=customer, mailbox=mailbox)
    # Only the current house mailbox may import its own explicit legacy rules.
    # Do not copy inferred trust, the old shared CRM list, or message content.
    rules = {}
    old = None if connection else secure_config.get_platform(db, "email_filter")
    prior = dict(old.config or {}) if old else {}
    if (prior.get("mailbox") or "help@bvtech.org").lower() == mailbox:
        for kind in ("allow", "block"):
            for item in prior.get(kind, []):
                try:
                    rules[target(item)] = kind
                except (TypeError, AttributeError, ValueError):
                    pass
    else:
        prior = {}
    s = {"mode": "preview", "gov": True, "learn": False, "strict": True, "rules": rules,
         "self": mailbox, "binding": [tenant, connection, customer, mailbox], "log": [], "error": None,
         "replies": [], "recent": [], "last_scan": None, "stats": dict(keep=0,hold=0,block=0,moved=0),
         "relays": ["businessbot@" + mailbox.split("@")[1]], "seen": [], "released": [],
         "start": stamp(now() - timedelta(hours=24)), "last_learn": None}
    if automatic:
        # The house rollout is bound to the existing, provisioned mailbox.
        # Require BOTH staged Outlook folders. Do not touch historical mail.
        graph = client(db, p)
        if not all(graph.folder(v) for v in FOLDERS):
            return None
        for approved in (mailbox, "dmarcreport@microsoft.com", "tlsrpt-noreply@microsoft.com",
                         "noreply-dmarc-support@google.com", "noreply-smtp-tls-reporting@google.com",
                         "noreply@dmarc.yahoo.com", "noreply-dmarc@zoho.com"):
            rules.setdefault(approved, "allow")
        s.update(mode="live", strict=True, learn=True, start=stamp(now()))
    record(s, actor, "Created " + s["mode"] + " profile")
    persist(db, p, s)
    return p


def set_mode(s, mode, strict, gov, learn):
    if mode not in ("off", "preview", "live") or not all(isinstance(v, bool) for v in (strict, gov, learn)):
        raise ValueError("Choose a mode and all policy switches.")
    if mode == "live" and s["mode"] != "live":
        # No retroactive enforcement on old Inbox contents or preview rows.
        s["start"] = stamp(now())
        s["seen"] = []
    elif mode == "preview" and s["mode"] != "preview":
        s["start"] = stamp(now() - timedelta(hours=24))
        s["seen"] = []
    if not learn:
        s["replies"], s["last_learn"] = [], None
    s.update(mode=mode, strict=strict, gov=gov, learn=learn, last_scan=None, error=None)


def rule(s, item, value):
    name = target(item)
    if value == "remove":
        s["rules"].pop(name, None)
        s["replies"] = [x for x in s["replies"] if x != name]
    elif value in ("allow", "block", "hold"):
        if len(s["rules"]) >= 2500 and name not in s["rules"]:
            raise ValueError("Rule limit reached.")
        s["rules"][name] = value
    else:
        raise ValueError("Unknown rule.")


def refresh_contacts(g, p, s, deep=False):
    if not s["learn"]:
        raise ValueError("Enable direct replies and save the policy first.")
    found = g.contacts(p.mailbox, deep=deep)
    s["replies"] = (sorted(found) + [x for x in s["replies"] if x not in found])[:1500]
    s["last_learn"] = stamp(now())


def release(g, s, mid):
    if not g.move(mid, "keep"):
        raise MailFault("Release was not confirmed.")
    s["released"] = ([mid] + s["released"])[:1000]
    for r in s["recent"]:
        if r["id"] == mid:
            r.update(moved=False, reason="Released by owner")


def scan(db, p, s):
    if s["mode"] == "off":
        raise ValueError("Select preview or live first.")
    start_time = now()
    s.update(last_scan=stamp(start_time), error=None)
    try:
        g = client(db, p)
        if s["learn"] and (not s["last_learn"] or utc(s["last_learn"]) < start_time - timedelta(minutes=10)):
            try:
                refresh_contacts(g, p, s, deep=not s["last_learn"])
            except Exception:
                s["error"] = "Reply refresh failed. Scanning with previously saved contacts."
        end = stamp(start_time)
        batch, more = [], False
        # Finish paging before a move can change offsets. Repeat the boundary on
        # the next run and suppress successful items by immutable ID.
        for page, more in g.inbox(s["start"], end):
            batch.extend(page)
        seen = set(s["seen"]) | set(s["released"])
        new = []
        moves = 0
        for m in batch:
            mid = m["id"]
            if not mid or mid in seen:
                continue
            if not utc(s["start"]) <= utc(m["receivedDateTime"]) < start_time:
                raise MailFault("Inbox timestamps outside the scan window.")
            verdict, reason = decide(m, s)
            moved = False
            if s["mode"] == "live" and verdict != "keep":
                if moves >= 15:
                    more = True
                    break
                moved = g.move(mid, verdict)
                moves += int(moved)
            seen.add(mid)
            new.append(mid)
            s["seen"] = ([mid] + s["seen"])[:1600]
            s["stats"][verdict] += 1
            s["stats"]["moved"] += int(moved)
            row = {"id": mid, "subject": (m.get("subject") or "")[:160], "sender": identity(m)[:254],
                   "verdict": verdict, "reason": reason, "moved": moved, "received": m["receivedDateTime"],
                   "mode": s["mode"]}
            s["recent"] = ([row] + s["recent"])[:150]
        if more:
            if not new:
                raise MailFault("High volume at a single timestamp. Review backlog in Outlook.")
            s["start"] = stamp(utc(s["recent"][0]["received"]))
        else:
            # Overlap covers ordinary late arrivals. Never rewind into pre-live mail.
            s["start"] = stamp(max(utc(s["start"]), start_time - timedelta(minutes=5)))
        s["backlog"] = more
    except Exception as e:
        s["error"] = str(e) if isinstance(e, MailFault) else "Scan incomplete. Check Graph access, then retry."
    return s


def bootstrap(db):
    # Restrict automatic enrollment to the production house connection. All other
    # mailboxes and newly onboarded tenants require explicit owner setup.
    settings = get_settings()
    if not settings.is_prod or settings.PUBLIC_BASE_URL.rstrip("/") != "https://portal.bvtech.org":
        return
    if db.query(Profile).filter_by(connection=0).first():
        return
    try:
        cfg = house(db)
        if address(cfg["mailbox"]) == "help@bvtech.org":
            return add(db, 0, cfg["mailbox"], "Pulse", automatic=True) is not None
    except (MailFault, ValueError):
        return False


def tick(db, every_min=2):
    # Own session so errors never roll back work of other heartbeat tasks.
    with SessionLocal() as local:
        ready = bootstrap(local) is not False
        ids = [row[0] for row in local.query(Profile.id).order_by(Profile.id)]
        due = []
        for ident in ids:
            try:
                s = open_state(local.get(Profile, ident))
                if s["mode"] == "off":
                    continue
                if not s["last_scan"] or utc(s["last_scan"]) <= now() - timedelta(minutes=every_min):
                    due.append((s["last_scan"] or "", ident))
            except MailFault:
                ready = False
                continue
        local.rollback()
        # One bounded batch per heartbeat. Rotate by last attempted scan.
        for _, ident in sorted(due):
            p = local.query(Profile).filter_by(id=ident).with_for_update(skip_locked=True).first()
            if not p:
                continue
            s = open_state(p)
            if s["mode"] == "off" or (s["last_scan"] and utc(s["last_scan"]) > now()-timedelta(minutes=every_min)):
                continue
            scan(local, p, s)
            persist(local, p, s)
            return {"ran": True, "ok": ready and not s["error"]}
    return {"ran": False, "ok": ready}
