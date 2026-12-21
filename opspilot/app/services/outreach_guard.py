"""Shared, fail-closed history and pacing for outbound prospect email only."""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlsplit

from . import secure_config, suppression

PROVIDER = "outreach_history"
DAILY = 5
GAP = timedelta(minutes=15)
FRESH = timedelta(minutes=15)
PAGES = 4
_ADDRESS = re.compile(r"[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+")
_NDR_ADDRESS = re.compile(r"[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}", re.I)


def fingerprint(address):
    return hashlib.sha256(suppression.normalize(address).encode()).hexdigest()


def domain_key(address):
    return fingerprint(suppression.normalize(address).rpartition("@")[2])


def domain_holds(db):
    """No contact rotation within a previously reached organization."""
    from ..models import CrmActivity, CrmContact
    blocked = set(_read(db).get("domains", {}))
    if secure_config.get_platform(db, "observer_exclusions"):
        from .observer_board import blocked_domains
        from .civic_observers import _organization_domain
        for host in blocked_domains(db):
            blocked.update((fingerprint(host), fingerprint(_organization_domain(host))))
    blocked.update(domain_key(row["email"]) for row in suppression.all_entries(db))
    blocked.update(domain_key(a) for a, dnc, status_, client_id, tags in db.query(
        CrmContact.email, CrmContact.do_not_contact, CrmContact.status,
        CrmContact.client_id, CrmContact.tags) if a and (dnc or client_id or
        (status_ or "").lower() in {"contacted", "bounced", "replied", "unsubscribed",
                                    "customer", "client", "won", "do_not_contact"}))
    touches = (db.query(CrmContact.email).join(CrmActivity, CrmActivity.contact_id == CrmContact.id)
               .filter(CrmActivity.type == "email"))
    blocked.update(domain_key(addr) for (addr,) in touches if addr)
    return blocked


def _now():
    return datetime.now(timezone.utc)


def _lock(db):
    # Serialize the tiny read/modify/commit section, never the Graph request.
    from sqlalchemy import text
    db.execute(text("select pg_advisory_xact_lock(19083277)" if db.get_bind().dialect.name == "postgresql"
                    else "update integration_connections set id=id where 1=0"))
    db.flush()
    db.expire_all()


def _read(db):
    row = secure_config.get_platform(db, PROVIDER)
    if not row:
        return {"prior": {}, "attempts": []}
    data = json.loads(secure_config.get_secret(row.config, "history_secret"))
    if not isinstance(data["prior"], dict) or not isinstance(data["attempts"], list):
        raise ValueError("History unavailable")
    return data


def _save(db, state):
    # The secret suffix selects the existing encrypted vault path. Never persist
    # subjects, message text, access credentials or contact names here.
    secure_config.upsert_platform(db, PROVIDER, "Outreach history", "System",
                                  {"history_secret": json.dumps(state, separators=(",", ":"))})


def _mailbox(db):
    row = secure_config.get_platform(db, "m365_mailbox")
    return suppression.normalize((row.config or {}).get("mailbox")) if row and row.enabled else ""


def _readiness(state, mailbox, now):
    if not mailbox or mailbox != state.get("mailbox"):
        return "missing_history"
    if "domains" not in state or state.get("error") or state.get("cursor") or not state.get("checked") or not state["prior"]:
        return "incomplete_history"
    if state.get("pause_until") and now < datetime.fromisoformat(state["pause_until"]):
        return "mailbox_restricted"
    age = now - datetime.fromisoformat(state["checked"])
    if not timedelta() <= age <= FRESH:
        return "stale_history"
    if state.get("catch_up"):
        return "incomplete_history"
    return ""


def status(db, now=None):
    now = now or _now()
    try:
        state = _read(db)
        reason = _readiness(state, _mailbox(db), now)
        times = [datetime.fromisoformat(s) for s in state["attempts"]]
        cfg = secure_config.get_platform(db, "outbound_campaign")
        raw = (cfg.config or {}) if cfg else {}
        limit = max(0, min(DAILY, int(raw.get("target", DAILY))))
        prior_count = int((raw.get("last") or {}).get(now.date().isoformat(), 0))
        recent = sum(t > now - timedelta(days=1) for t in times)
        remaining = limit - max(prior_count, recent)
        if not reason and (remaining <= 0 or any(now - t < GAP for t in times)):
            reason = "daily_limit" if remaining <= 0 else "send_spacing"
        return {"ready": not reason, "reason": reason, "daily_limit": limit,
                "attempts_24h": recent, "remaining": 0 if reason else remaining, "checked_at": state.get("checked")}
    except Exception:
        return {"ready": False, "reason": "history_unavailable", "daily_limit": DAILY,
                "remaining": 0, "checked_at": None}


def delivery_issue(subject, preview):
    """Separate sender restrictions, transient failures and recipient failures."""
    raw = (subject or "") + " " + (preview or "")
    if re.search(r"\b5\.1\.8\b|bad outbound sender|sending (?:email )?address was not recognized|"
                 r"sender address (?:has been |is )?rejected|restricted from sending|"
                 r"sender.*exceeded.*(?:limit|quota)", raw, re.I):
        return "sender"
    if re.search(r"\b4\.\d+\.\d+\b|\b5\.7\.\d+\b|mailbox (?:is )?full|over quota|"
                 r"temporar|retry|delivery delayed|policy|spam filter|message too large", raw, re.I):
        return "hold"
    if re.search(r"\b5\.1\.(?:1|10)\b|user unknown|address not found|unknown recipient|"
                 r"does(?:n't| not) exist|couldn't be found|no such (?:user|mailbox)", raw, re.I):
        return "bounce"
    return "hold"


def _notice_sender(sender):
    return (sender or "").strip().lower().startswith((
        "postmaster@", "mailer-daemon@", "microsoftexchange", "mailer-daemon+"))


def automatic_reply(subject, preview):
    return bool(re.match(r"^\s*(?:auto(?:matic)?[- ]?reply|auto[- ]?response|out of (?:the )?office|"
                         r"vacation reply|auto[- ]?acknowledg(?:e)?ment|"
                         r"automated (?:reply|response)|undeliverable|away from (?:my )?office|"
                         r"we (?:have )?received your (?:message|email|request)|"
                         r"thank you for (?:your (?:email|enquiry|inquiry)|contacting))\b",
                         (subject or "").strip(), re.I)
                or re.match(r"^\s*(?:this is an automatic|i am (?:currently )?out of (?:the )?office)",
                            (preview or "").strip(), re.I))


def wants_stop(subject, preview):
    # Strip quoted correspondence and our own footer before matching a request.
    body = re.split(r"(?:^|\s)(?:On .{0,150} wrote:|From: |-----Original Message-----|"
                    r"Business advertisement from BVTech|>\s|Sent from my )", preview or "",
                    maxsplit=1, flags=re.I)[0]
    return bool(re.search(r"\b(?:unsubscribe|opt[ -]?out|remove (?:me|us|my email)|take (?:me|us) off"
                          r"|stop (?:email|send|contact)\w*|do not (?:email|contact)"
                          r"|don[’']?t (?:email|contact)|no (?:more )?(?:emails?|thanks)|not interested)\b",
                          (subject or "") + " " + body, re.I)
                or any(re.match(r"^\s*(?:re:\s*)?(?:please\s+)?stop\b", v, re.I)
                       for v in (subject or "", body)))


def failure_targets(sender, preview, own):
    """Only a failed recipient, never a list of addresses quoted in a notice."""
    if not _notice_sender(sender):
        return set()
    explicit = re.findall(r"(?:final|original)-recipient:\s*rfc822;\s*<?("
                          + _NDR_ADDRESS.pattern + r")", preview or "", re.I)
    found = {s.lower() for s in (explicit or _NDR_ADDRESS.findall(preview or ""))}
    found.difference_update({(sender or "").lower(), (own or "").lower()})
    return found if len(found) == 1 else set()


def _remember(found, key, kind):
    # A later generic touch or delivery delay never erases a stronger hold.
    rank = {"prior_contact": 0, "reserved": 1, "hold": 2, "bounce": 3, "stop": 4}
    if key not in found or rank.get(kind, 0) > rank.get(found[key], 0):
        found[key] = kind


def _participants(rows, own):
    """All active message folders, including Sent, archived and moved mail."""
    found = {}
    for row in rows:
        if not isinstance(row, dict) or "isDraft" not in row:
            raise ValueError("Partial message")
        if row["isDraft"]:
            continue
        sender = ((row.get("from") or {}).get("emailAddress") or {}).get("address", "")
        parties = [sender]
        for field in ("toRecipients", "ccRecipients", "bccRecipients"):
            for entry in row[field]:
                parties.append(entry["emailAddress"]["address"])
        for item in parties:
            email = suppression.normalize(item)
            if email and email != own:
                found.setdefault(email, "prior_contact")
        subject, preview = row.get("subject") or "", row.get("bodyPreview") or ""
        if re.search(r"undeliverable|delivery (?:has failed|failure)|address not found|delivery status notification", subject, re.I):
            disposition = delivery_issue(subject, preview)
            # A subject or quoted address alone is not proof of an invalid mailbox.
            if disposition != "sender" and _notice_sender(sender):
                for address in failure_targets(sender, preview, own):
                    _remember(found, address, disposition)
        elif (sender and sender.lower() != own and not automatic_reply(subject, preview)
              and wants_stop(subject, preview)):
            found[sender.lower()] = "stop"
    return found


def _next(url, mailbox):
    if url is None:
        return ""
    if not isinstance(url, str) or not url:
        raise ValueError("Invalid continuation")
    from urllib.parse import unquote
    link = urlsplit(url)
    expected = "/v1.0/users/" + mailbox + "/messages"
    if (link.scheme != "https" or link.netloc != "graph.microsoft.com" or link.fragment
            or unquote(link.path).lower() != expected.lower() or not link.query):
        raise ValueError("Untrusted pagination")
    return link.path[len("/v1.0"):] + "?" + link.query


def validated_cursor(path, mailbox):
    """Revalidate a stored relative Graph continuation before any request."""
    if not path:
        return ""
    if (not isinstance(path, str) or not path.startswith("/users/") or
            not path.isprintable() or len(path) > 16384):
        raise ValueError("Invalid stored continuation")
    return _next("https://graph.microsoft.com/v1.0" + path, mailbox)


def retryable_page_error(error):
    # GraphClient wraps HTTPError. Invalid/expired skip tokens require a new
    # scan from the last checkpoint. Timeouts, 429s and 5xx can retry the page.
    return not re.search(r"\bHTTP(?: Error)?\s+(?:400|404|410)\b|InvalidSkipToken|SyncStateNotFound",
                         str(error), re.I)


def refresh(db, graph, mailbox, now):
    """Never authorize mail on a partial scan or a resumed scan's last page."""
    mailbox = suppression.normalize(mailbox)
    initial = _read(db)
    same = initial.get("mailbox") == mailbox and "domains" in initial
    if not mailbox or mailbox != _mailbox(db):
        return {**status(db, now), "ready": False, "reason": "mailbox_mismatch", "remaining": 0}
    if (same and not _readiness(initial, mailbox, now)
            and now - datetime.fromisoformat(initial["checked"]) < timedelta(minutes=3)):
        return status(db, now)
    cursor = ""
    resumed = False
    start = now.isoformat()
    updates = {}
    pause = initial.get("pause_until", "") if initial.get("mailbox") == mailbox else ""
    failed = False
    try:
        cursor = validated_cursor(initial.get("cursor") if same else "", mailbox)
        resumed = bool(cursor)
        if resumed:
            start = initial["start"]
        path = cursor or ("/users/" + quote(mailbox, safe="") + "/messages?$top=200"
                          "&$select=from,toRecipients,ccRecipients,bccRecipients,isDraft,subject,bodyPreview,receivedDateTime")
        if not resumed and same and initial.get("checked") and initial["prior"]:
            since = datetime.fromisoformat(initial["checked"]) - timedelta(minutes=10)
            path += "&$filter=lastModifiedDateTime%20ge%20" + since.strftime("%Y-%m-%dT%H:%M:%SZ")
        visited = set()
        for _ in range(PAGES):
            visited.add(path)
            try:
                page = graph._get(path)
            except Exception as exc:
                failed = True
                if not retryable_page_error(exc):
                    cursor = ""
                break
            if (not isinstance(page["value"], list) or "error" in page
                    or ("@odata.nextLink" in page and not page["@odata.nextLink"])):
                raise ValueError("Partial mailbox")
            for msg in page["value"]:
                address = ((msg.get("from") or {}).get("emailAddress") or {}).get("address")
                if (_notice_sender(address) and not msg.get("isDraft")
                        and delivery_issue(msg.get("subject"), msg.get("bodyPreview")) == "sender"):
                    received = datetime.fromisoformat(msg["receivedDateTime"].replace("Z", "+00:00"))
                    until = (received + timedelta(hours=48)).astimezone(timezone.utc)
                    if until > now:
                        pause = max(pause, until.isoformat())
            for addr, kind in _participants(page["value"], mailbox).items():
                _remember(updates, addr, kind)
            cursor = _next(page.get("@odata.nextLink"), mailbox)
            if not cursor:
                break
            if cursor in visited:
                raise ValueError("Repeated continuation")
            path = cursor
        if not (same and initial.get("checked")) and not updates and not cursor and not resumed:
            failed = True
    except Exception:
        # Invalid continuation or malformed data must not advance the watermark.
        failed, cursor = True, ""
    try:
        for addr, kind in updates.items():
            if kind in ("stop", "bounce"):
                if suppression.suppress(db, addr, "m365_" + kind) is False:
                    raise ValueError("Suppression unavailable")
        _lock(db)
        state = _read(db)
        if any(state.get(k) != initial.get(k) for k in ("cursor", "start", "mailbox", "checked")):
            db.rollback()
            return status(db, now)
        domains = state.setdefault("domains", {})
        for addr, kind in updates.items():
            domains[domain_key(addr)] = True
            _remember(state["prior"], fingerprint(addr), kind)
        # Only a full pass started in this tick can clear the catch-up gate.
        checked = (initial.get("checked") if same else None) if cursor or failed else start
        state.update(mailbox=mailbox, cursor=cursor, start=start, error=failed,
                     pause_until=pause, checked=checked, catch_up=resumed and not cursor)
        _save(db, state)
    except Exception:
        db.rollback()
        _lock(db)
        state = _read(db)
        state.update(error=True, pause_until=max(state.get("pause_until", ""), pause))
        _save(db, state)
    return status(db, now)


def holds(db, now=None, *, allow_invited=False):
    """Normalize across duplicate CRM contacts, campaigns, vault and mailbox."""
    from ..models import CrmActivity, CrmContact
    blocked = set(_read(db)["prior"])
    domains = domain_holds(db)
    blocked.update(fingerprint(row["email"]) for row in suppression.all_entries(db))
    from .outbound_campaigns import FAITH_TAG_SET
    from . import business_intake
    for c in db.query(CrmContact).yield_per(300):
        addr, dnc, status_, client_id, labels = c.email, c.do_not_contact, c.status, c.client_id, c.tags
        tags = {str(t).strip().lower() for t in (labels or [])}
        approved = tags & {"outreach:approved", "email:opt_in"}
        if business_intake.TAG in tags:
            approved = allow_invited and business_intake.eligible(db, c, now)
        host = suppression.normalize(addr).partition("@")[2]
        parent = ".".join(host.split(".")[-2:]) if host.endswith((".org",".edu")) else host
        if (not approved or dnc or client_id or domain_key(addr) in domains or fingerprint(parent) in domains
                or tags & FAITH_TAG_SET or "campaign:court_support" in tags
                or (status_ or "").lower() not in {"new", "lead", "prospect", "approved"}):
            blocked.add(fingerprint(addr))
    touches = (db.query(CrmContact.email).join(CrmActivity, CrmActivity.contact_id == CrmContact.id)
               .filter(CrmActivity.type == "email"))
    blocked.update(fingerprint(addr) for (addr,) in touches)
    return blocked


def check_optout(db, addresses):
    """Transport backstop for primary and copied recipients, including SMTP."""
    from ..models import CrmContact
    recipients = {suppression.normalize(addr) for addr in addresses}
    prior = _read(db)["prior"]
    if any(not _ADDRESS.fullmatch(a) or suppression.is_suppressed(db, a)
           or prior.get(fingerprint(a)) in {"stop", "bounce"} for a in recipients):
        raise RuntimeError("Recipient suppressed")
    for addr, dnc, status_ in db.query(CrmContact.email, CrmContact.do_not_contact, CrmContact.status):
        if suppression.normalize(addr) in recipients and (dnc or (status_ or "").lower() in {
                "unsubscribed", "bounced", "do_not_contact", "invalid"}):
            raise RuntimeError("Recipient suppressed")


def reserve(db, email, now=None, sender=None, *, allow_invited=False):
    """Persist before transport. Even an uncertain delivery is never auto-retried."""
    now = now or _now()
    address = suppression.normalize(email)
    try:
        _lock(db)
        state = _read(db)
        gate = status(db, now)
        if not gate["ready"]:
            raise RuntimeError(gate["reason"])
        from ..models import CrmContact
        from sqlalchemy import func
        current = db.query(CrmContact.id).filter(func.lower(func.trim(CrmContact.email)) == address).first()
        if not current:
            raise RuntimeError("missing_approval")
        if sender and suppression.normalize(sender) != state["mailbox"]:
            raise RuntimeError("mailbox_mismatch")
        if not _ADDRESS.fullmatch(address) or fingerprint(address) in holds(db, now, allow_invited=allow_invited) or address == state["mailbox"]:
            raise RuntimeError("prior_contact_or_suppressed")
        if domain_key(address) in domain_holds(db):
            raise RuntimeError("prior_contact_or_suppressed")
        state.setdefault("domains", {})[domain_key(address)] = True
        state["prior"][fingerprint(address)] = "reserved"
        state["attempts"] = [s for s in state["attempts"]
                             if datetime.fromisoformat(s) > now - timedelta(days=1)] + [now.isoformat()]
        _save(db, state)
    except Exception:
        db.rollback()
        raise
