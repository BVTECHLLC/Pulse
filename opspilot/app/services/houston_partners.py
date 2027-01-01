"""One introduction per approved Houston business. Never infer an opt-in.

Only a byte-for-byte match to the reviewed list in the sender's own Sent Items
can supply partners. Importing is independent of the existing transport gate.
"""
from __future__ import annotations

import base64
import csv
import hashlib
import io
import json
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote
from zoneinfo import ZoneInfo

from ..models import CrmContact
from . import crm, email_guard, outreach_guard as guard, prospecting, secure_config, suppression

CT = ZoneInfo("America/Chicago")
BOX = "help@bvtech.org"
KEY = "houston_partner"
TAG = "campaign:" + KEY
SOURCE = "houston_it_202701"
SUBJECT = "BVTech | Houston partner directory | 2027-01-01"
FILE = "BVTech-Houston-Partners-2027-01-01.csv"
DIGEST = "9c886024fcc518d4abfbe485312ba654f19a1f7d5f14d3bcca9ea5188a5ff850"
ROLES = {"info","hello","contact","sales","contactus","inquiries","houston",
         "businessrelations","ask","contactme","solutions"}
START = date(2027,1,1)
END = date(2027,4,1)
OPTIONS = {
    "msp": "your ticket queue backs up or you need help with a workstation rollout",
    "repair": "your bench fills up or you need someone to handle an on-site PC setup",
    "network": "you need an extra pair of hands for a Wi-Fi installation or a network cutover",
    "consulting": "a project needs extra on-site coverage for deployment or troubleshooting",
}
SUBJECTS = {
    "msp": "An extra pair of hands in Houston",
    "repair": "Backup for busy repair days in Houston",
    "network": "Houston on-site help for network projects",
    "consulting": "Extra hands for your Houston projects",
}


def read_directory(graph):
    base = "/users/" + quote(BOX, safe="") + "/mailFolders/sentitems/messages"
    result = graph._get(base + "?$select=id,from,toRecipients,subject,isDraft,hasAttachments"
                        "&$top=5&$filter=" + quote("subject eq '" + SUBJECT + "'", safe=""))
    for msg in result["value"]:
        if (msg.get("isDraft", True) or not msg.get("hasAttachments")
                or msg.get("subject") != SUBJECT
                or msg["from"]["emailAddress"]["address"].lower() != BOX
                or [r["emailAddress"]["address"].lower() for r in msg["toRecipients"]] != [BOX]):
            continue
        path = "/users/" + quote(BOX, safe="") + "/messages/" + quote(msg["id"], safe="")
        for file in graph._get(path + "/attachments")["value"]:
            if file.get("name") != FILE or file.get("isInline") or file.get("size",0)>60000:
                continue
            if not file.get("contentBytes"):
                file = graph._get(path + "/attachments/" + quote(file["id"], safe=""))
            raw = base64.b64decode(file["contentBytes"], validate=True)
            if hashlib.sha256(raw).hexdigest() != DIGEST:
                continue
            return list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    raise ValueError("No matching owner directory")


def _valid(row):
    addr = row["email"]
    user, _, host = addr.partition("@")
    return (user in ROLES and host not in email_guard.ALLOW | {"bvtech.org"}
            and email_guard.check(addr)[0] and prospecting._domain_of(host) == host
            and row["url"].startswith("https://") and prospecting._domain_of(row["url"])
            and row["category"] in OPTIONS and 0 < len(row["name"]) < 180
            and not re.search(r"[\x00-\x1f<>]", "".join(row.values())))


def _identity(row):
    return guard.fingerprint(json.dumps(row,sort_keys=True,ensure_ascii=True))


def _config(db):
    conn = secure_config.get_platform(db, SOURCE)
    return dict(conn.config or {}) if conn else {}


def _save(db, record):
    secure_config.upsert_platform(db,SOURCE,"Houston partner introductions","Growth",record)


def _store(db, rows, now):
    from . import observer_delivery
    # The CRM lock is shared with the other discovery workers. Never replace
    # an existing contact, upgrade review-only leads or change a DNC decision.
    seen, blocked = prospecting._history(db)
    old = _config(db)
    if old.get("batch") == DIGEST:
        db.rollback()
        return old["state"]
    domains = guard.domain_holds(db)
    domains.update(guard.domain_key(x) for x in observer_delivery.private_addresses(db))
    imported, counts = [], Counter()
    for row in rows:
        address = row["email"]
        if not _valid(row):
            counts["invalid"] += 1
            continue
        keys = prospecting._keys(row["name"],row["url"],address,None)
        if keys & seen:
            counts["existing"] += 1
            continue
        if (guard.fingerprint(address) in blocked or
                any(guard.fingerprint(value) in domains for kind,value in keys if kind=="site")):
            counts["protected"] += 1
            continue
        seen.update(keys)
        contact = CrmContact(name=row["name"],company=row["name"],email=address,
            source=SOURCE,status="prospect",tags=[row["category"],TAG,"outreach:approved"],
            market="houston",website=row["url"],notes=json.dumps(row),sms_opt_in=False,
            created_at=now+timedelta(microseconds=len(imported)))
        db.add(contact)
        imported.append((contact,_identity(row)))
    db.flush()
    identifiers = {}
    for contact, key in imported:
        identifiers[str(contact.id)] = key
        crm.log_activity(db,contact,"status",subject="Houston IT partner introduction",
            meta={"campaign":KEY,"kind":"source_checked","basis":"owner_requested_business_intro",
                  "checked":"2027-01-01","source":contact.website},commit=False)
    record = dict(state="imported",batch=DIGEST,at=now.isoformat(),reviewed=len(rows),
                  added=len(imported), skipped=dict(counts), private_ids=json.dumps(identifiers))
    _save(db,record)
    return record["state"]


def prepare(db, now):
    from ..core.config import get_settings
    from . import outbound
    if get_settings().ENV != "production" or guard._mailbox(db) != BOX:
        return "inactive"
    cfg = outbound.get_config(db)
    mode = outbound._env_mode()
    if (mode in {"test","off"} or cfg["paused"] or mode=="portal" and not cfg["enabled"]
            or not cfg["campaigns"].get(KEY,True)):
        return "paused"
    record = _config(db)
    if record.get("batch") == DIGEST:
        return record["state"]
    if not START <= now.astimezone(CT).date() < END:
        return "outside_review_period"
    if record.get("retry","") > now.isoformat():
        return record["state"]
    try:
        source = outbound._graph_and_mailbox(db)
        if not source or source[1].lower() != BOX:
            return "no_transport"
        rows = read_directory(source[0])
        return _store(db,rows,now)
    except Exception as exc:
        db.rollback()
        state = "directory_missing" if isinstance(exc,ValueError) else "directory_unavailable"
        _save(db,dict(state=state,retry=(now+timedelta(hours=1)).isoformat()))
        return state


def identities(db):
    cfg = _config(db)
    if cfg.get("batch") != DIGEST or guard._mailbox(db) != BOX:
        return {}
    return json.loads(secure_config.get_secret(cfg,"private_ids") or "{}")


def matches(contact, ids, now):
    try:
        row = json.loads(contact.notes)
        return bool(START <= now.astimezone(CT).date() < END
               and contact.source == SOURCE and contact.market == "houston"
               and contact.status in {"new","prospect","approved"} and not contact.do_not_contact
               and contact.client_id is None and TAG in contact.tags and "outreach:approved" in contact.tags
               and contact.email == row["email"] and contact.company == row["name"]
               and contact.website == row["url"] and _identity(row) == ids.get(str(contact.id)))
    except (AttributeError, ValueError, KeyError, TypeError):
        return False


def pick(contact):
    # Groq may select one vetted service example. No email, URL, name, CRM
    # history, correspondence, user-provided prompt or generated copy is sent.
    row = json.loads(contact.notes)
    default = row["category"]
    try:
        from . import ai
        provider = next(p for p in ai._providers()
                        if p["base"].rstrip("/") == "https://api.groq.com/openai/v1")
        result = ai._free_post(provider.get("model") or "llama-3.1-8b-instant",
            "Classify this public IT service. Return one word only: msp, repair, network or consulting.",
            row["detail"], 12, provider, timeout=5)
        key = result["choices"][0]["message"]["content"].strip().lower()
        if key in OPTIONS and (key == default or key in ("msp","consulting") and
                               default in ("msp","consulting")):
            return key, "groq"
    except Exception:
        pass
    return default, "directory"


def message(contact, key=""):
    if key not in OPTIONS:
        key = json.loads(contact.notes)["category"]
    return SUBJECTS[key], (
        f"Hi {contact.company} team,\n\n"
        "I’m Jordan Polasek, owner of BVTech LLC. I just moved to Houston from San Antonio. "
        f"If {OPTIONS[key]}, I’d be glad to lend a hand. "
        "You keep the client relationship, and I’ll work through your team.\n\n"
        "Would it help to have my number for the next busy week?\n\n"
        "Jordan Polasek\nBVTech LLC · bvtech.org")


def summary(db):
    cfg = _config(db)
    counts = Counter("blocked" if dnc else status for status,dnc in db.query(
        CrmContact.status,CrmContact.do_not_contact).filter(CrmContact.source==SOURCE))
    return dict(state=cfg.get("state","pending"),reviewed=cfg.get("reviewed",0),
                added=cfg.get("added",0),skipped=cfg.get("skipped",{}),statuses=dict(counts))
