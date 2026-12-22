"""Private, event-specific observer directory. No network calls or message bodies."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from urllib.parse import urlsplit
import json

from ..models import CrmActivity, CrmContact
from . import (civic_observers as civic, observer_delivery as mail, observer_research,
               observer_responses, outreach_guard as guard, prospecting, suppression, secure_config)
from .outbound_campaigns import FAITH_TAG_SET

STATES = ("discovered", "queued", "contacted", "responded", "waiting", "no_response",
          "blocked", "bounced", "held", "uncertain")
PRIORITY = ("blocked", "bounced", "responded", "uncertain", "held", "no_response",
            "waiting", "contacted", "queued", "discovered")
TOWNS = {**prospecting.MARKETS, "seguin": {"lat":29.5688,"lng":-97.9647,"name":"Seguin"}}
HOLDS = "observer_exclusions"


def _iso(value):
    if not value:
        return None
    try:
        dt = value if isinstance(value, datetime) else datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt.replace(tzinfo=dt.tzinfo or timezone.utc).astimezone(timezone.utc).isoformat()
    except (AttributeError, ValueError, TypeError, OverflowError):
        return None


def _digest(key):
    return sha256(("observation-v1/" + key).encode()).hexdigest()


def _org_key(row):
    email = (row.get("email") or "").lower()
    host = email.partition("@")[2] or (urlsplit(row.get("source_url") or "").hostname or "")
    if host:
        return _digest(civic._organization_domain(host.lower().removeprefix("www.")))
    return _digest((row.get("organization") or "").casefold().strip())


def exclusions(db):
    conn = secure_config.get_platform(db, HOLDS)
    if not conn:
        return {}
    if not str((conn.config or {}).get("private_blocks","")).startswith("enc::"):
        raise ValueError("Observer holds unavailable")
    data = json.loads(secure_config.get_secret(conn.config, "private_blocks"))
    if not isinstance(data, dict):
        raise ValueError("Observer holds unavailable")
    return data


def excluded(db, row):
    return _org_key(row) in exclusions(db)


def blocked_domains(db):
    for item in exclusions(db).values():
        address = item.get("email") or ""
        host = address.partition("@")[2] or (urlsplit(item.get("source_url") or "").hostname or "")
        if host:
            yield host.lower().removeprefix("www.")


def snapshot(db, now=None):
    now = now or guard._now()
    day = now.astimezone(mail._CT).date()
    research = observer_research.snapshot(db, now)
    legacy = civic.discovery_status(db)
    responses = observer_responses.snapshot(db)
    checked = _iso(responses.get("checked_at"))
    current = bool(responses.get("complete") and checked and
                   timedelta() <= now - datetime.fromisoformat(checked) <= timedelta(hours=1))
    dnd = exclusions(db)
    suppressed = {i["email"]: i for i in suppression.all_entries(db)}
    try:
        prior = guard._read(db)["prior"]
    except Exception:
        prior = {}
        current = False
    out, aliases, contacts = {}, {}, {}
    def entry(data):
        address = suppression.normalize(data.get("email"))
        if address.endswith((".test", ".invalid", ".example")):
            return None
        org = str(data.get("organization") or "").strip()
        if not org and not address:
            return None
        key = _org_key(data)
        row_id = _digest(address) if address else key
        # Reuse an institutional discovery record once a delivery acquires an address.
        if address and key in out and not out[key]["email"]:
            out[row_id] = out.pop(key)
        if not address and key in aliases:
            row_id = aliases[key]
        aliases.setdefault(key, row_id)
        if address:
            aliases[key] = row_id
        item = out.setdefault(row_id, dict(id=row_id, organization=org or address.partition("@")[2],
            email="", city="", lat=None, lng=None, category="Observer program", source_url="",
            evidence="", status="", discovered_at=None, sent_at=None, reply_at=None,
            bounce_at=None, stop_at=None, reason="", flags=set(), can_block=True))
        item["id"] = row_id
        if address:
            item["email"] = address
        for field in ("category", "city", "lat", "lng", "source_url", "evidence"):
            if data.get(field) and not item[field]:
                item[field] = data[field]
        item["discovered_at"] = item["discovered_at"] or _iso(data.get("first_seen") or
            data.get("checked_at") or data.get("discovered_at") or data.get("consent_date"))
        return item

    for source in (research.get("sources") or []) + (legacy.get("sources") or []):
        item = entry(source)
        if not item:
            continue
        item["flags"].add("discovered")
        item["reason"] = source.get("status") or "research"
        if item["reason"] in {"held", "expired", "unavailable"}:
            item["flags"].add("held")
    directory = secure_config.get_platform(db, civic.PROVIDER)
    for raw in civic._records(directory):
        permitted = civic._review_row(raw, day)
        if permitted:
            item = entry(permitted)
            if item:
                item["flags"].add("discovered")
                item["reason"] = "permission_recorded"
    # Legacy mail stays visible even after a permission has been withdrawn.
    legacy_ids = {k for (k,) in db.query(CrmActivity.contact_id).filter(
        CrmActivity.meta["campaign"].as_string() == "court_support").distinct()}
    for k, email, company, tags, market, state, blocked, created in db.query(
            CrmContact.id, CrmContact.email, CrmContact.company, CrmContact.tags,
            CrmContact.market, CrmContact.status, CrmContact.do_not_contact, CrmContact.created_at):
        labels = {str(t).strip().lower() for t in tags or []}
        if not email or (k not in legacy_ids and not (labels & (FAITH_TAG_SET | {"campaign:court_support"}))):
            continue
        loc = TOWNS.get(market, {})
        item = entry(dict(email=email, organization=company, category="Earlier outreach",
            city=loc.get("name"), lat=loc.get("lat"), lng=loc.get("lng"), discovered_at=created))
        if not item:
            continue
        contacts[k] = item
        item["flags"].add("discovered")
        item["reason"] = "legacy_record"
        if blocked or state in {"unsubscribed", "do_not_contact", "bounced", "invalid"}:
            item["flags"].add("blocked")
        if state == "bounced":
            item["flags"].add("bounced")
    if contacts:
        records = db.query(CrmActivity.contact_id, CrmActivity.direction, CrmActivity.created_at,
                           CrmActivity.meta).filter(CrmActivity.type=="email").yield_per(500)
        for key, direction, at, meta in records:
            item = contacts.get(key)
            if not item or not isinstance(meta, dict) or meta.get("campaign") not in (None,"court_support"):
                continue
            field = "sent_at" if direction == "outbound" else {
                "reply":"reply_at","stop":"stop_at","bounce":"bounce_at"}.get(meta.get("kind"))
            if field and _iso(at):
                item[field] = max(item[field] or "", _iso(at))
    for receipt in mail._read(db):
        item = entry(receipt)
        if not item:
            continue
        state = receipt["status"]
        item["reason"] = receipt["reason"]
        if state == "accepted":
            item["sent_at"] = max(item["sent_at"] or "", _iso(receipt.get("reserved_at") or receipt["updated_at"]))
            item["flags"].discard("held")
        elif state in {"uncertain","reserved"}:
            item["flags"].add("uncertain")
        elif state == "queued":
            item["flags"].discard("held")
            item["flags"].add("queued")
        else:
            item["flags"].add("held")
    represented = {_org_key(x) for x in out.values()}
    for key, block in dnd.items():
        if key not in represented:
            entry(block)
    counts = dict.fromkeys(STATES, 0)
    for item in out.values():
        addr, flags = item["email"], item["flags"]
        for field in ("stop_at","bounce_at","reply_at"):
            dt = _iso(responses.get("addresses",{}).get(addr,{}).get(field))
            if dt and (field != "reply_at" or item["sent_at"] and dt >= item["sent_at"]):
                item[field] = max(item[field] or "", dt)
        issue = _iso(responses.get("addresses",{}).get(addr,{}).get("hold_at"))
        if issue and item["sent_at"] and issue >= item["sent_at"] and not item["reply_at"]:
            flags.add("held")
            item["reason"] = "delivery_unconfirmed"
        block = dnd.get(_org_key(item))
        hold = suppressed.get(addr)
        prior_type = prior.get(guard.fingerprint(addr)) if addr else None
        if block or hold or prior_type in {"stop","bounce"}:
            flags.add("blocked")
            item["stop_at"] = item["stop_at"] or _iso((block or hold or {}).get("ts"))
        if item["bounce_at"] or "bounce" in str((hold or {}).get("src")) or prior_type=="bounce":
            flags.update(("bounced","blocked"))
        if item["stop_at"]:
            flags.add("blocked")
        if "blocked" in flags:
            item["reason"] = "do_not_contact"
            item["can_block"] = False
            flags.discard("queued")
        if item["sent_at"]:
            flags.add("contacted")
            if prior_type == "hold":
                flags.add("held")
            if item["reply_at"] and item["reply_at"] >= item["sent_at"]:
                flags.add("responded")
            elif not flags.intersection({"blocked","uncertain","held"}):
                if not current or checked < item["sent_at"]:
                    flags.add("uncertain")
                    item["reason"] = "reply_sync_pending"
                elif now - datetime.fromisoformat(item["sent_at"]) >= timedelta(days=7):
                    flags.add("no_response")
                else:
                    flags.add("waiting")
        if day >= mail.EVENT_DATE and "queued" in flags:
            flags.discard("queued")
            flags.add("held")
            item["reason"] = "event_closed"
        if not flags:
            flags.add("discovered")
        item["status"] = next(k for k in PRIORITY if k in flags)
        item["flags"] = sorted(flags)
        for key in flags:
            counts[key] += 1
    counts["all"] = len(out)
    gate = guard.status(db, now)
    settings = secure_config.get_platform(db, mail.SETTINGS)
    active = not settings or bool(settings.enabled and settings.config.get("active", True))
    reason = mail._disabled(db, now)
    if not reason and directory and not directory.enabled:
        reason = "directory_paused"
    rows = sorted(out.values(), key=lambda x: max(x[k] or "" for k in
        ("reply_at","bounce_at","stop_at","sent_at","discovered_at")), reverse=True)
    from .outreach_board import diagnostics
    monitor = {key:research.get(key) for key in ("status","checked","matched","failed","expired",
            "scheduled_cities","evaluated","discovered","unreviewed","reasons","pages")}
    coverage = [{"city":name, "lat":coords[0], "lng":coords[1]}
                for name,coords in observer_research._CITIES.items()]
    tracked = sum(bool(row["sent_at"]) and now-timedelta(days=1)<datetime.fromisoformat(row["sent_at"])<=now
                  for row in rows)
    details = diagnostics(gate,now,enabled=not reason,configured=True,eligible=counts["queued"],
                          sent=tracked,observer=True)
    return dict(coverage=coverage,research=monitor,guard=gate,diagnostics=details,
        event=dict(date=mail.EVENT_DATE.isoformat(), location="Guadalupe County, Texas",
        days_left=max(0,(mail.EVENT_DATE-day).days),closed=day>=mail.EVENT_DATE), now=now.isoformat(),
        mailbox=mail.MAILBOX, active=active, enabled=not reason, reason=reason or gate["reason"] or
        ("outside_send_window" if not 9<=now.astimezone(mail._CT).hour<18 else ""),
        daily_limit=gate["daily_limit"], remaining=gate["remaining"],
        checked_at=research.get("checked_at") or legacy.get("checked_at"),
        last_mail_check=checked, mail_current=current, rows=rows, counts=counts)


def block(db, row_id):
    """Stop a source even before a mailbox appears. Never convert a block to permission."""
    guard._lock(db)
    item = next((row for row in snapshot(db)["rows"] if row["id"] == row_id), None)
    if not item:
        raise civic.DirectoryError("That organization changed. Refresh the map.")
    rows = mail._read(db)
    key = _org_key(item)
    for row in rows:
        if row["status"] == "queued" and _org_key(row) == key:
            mail._transition(row, "cancelled", "do_not_contact", guard._now())
    if rows:
        mail._stage(db, rows)
    remember_block(db,item)
    db.commit()
    if item["email"] and not suppression.suppress(db, item["email"], "observer_dnd"):
        raise civic.DirectoryError("Organization blocked. Address could not be added to global suppression.")
    return {"ok":True}


def remember_block(db, item):
    """Share the caller's locked transaction with a cancellation or withdrawal."""
    from ..models import IntegrationConnection
    key = _org_key(item)
    blocks = exclusions(db)
    if key not in blocks:
        blocks[key] = {k:item.get(k) for k in ("organization","email","source_url","lat","lng","city","category")}
        blocks[key]["ts"] = guard._now().isoformat()
    conn = secure_config.get_platform(db,HOLDS)
    if not conn:
        conn = IntegrationConnection(provider=HOLDS, name="Observer exclusions",
                                     category="System", enabled=True, config={}, client_id=None)
        db.add(conn)
    conn.config = secure_config.encrypt_config({"private_blocks":json.dumps(blocks,separators=(",",":"))},
                                                previous=conn.config or {})
    db.flush()
