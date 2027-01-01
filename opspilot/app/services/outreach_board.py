"""Owner dashboard. Use stored evidence only. Opening a tab never runs a job."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from ..models import CrmActivity, CrmContact
from . import business_intake, civic_observers, outbound, outreach_guard as guard, prospecting, scheduler, secure_config, suppression
from .outbound_campaigns import FAITH_TAG_SET

CT = ZoneInfo("America/Chicago")
KINDS = ("invited", "review", "approved", "opt_in", "sent", "reply", "bounce", "opt_out",
         "blocked", "unconfirmed", "prior", "other")


def _utc(dt):
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _days(now):
    end = now.astimezone(CT).date()
    return {(end - timedelta(days=n)).isoformat(): Counter() for n in reversed(range(14))}


def _register(days, dt, key):
    if dt:
        day = _utc(dt).astimezone(CT).date().isoformat()
        if day in days:
            days[day][key] += 1


def _suppressed(entry):
    source = str(entry.get("src") or "").lower()
    if "bounce" in source:
        return "bounce"
    if any(s in source for s in ("unsub", "stop", "optout", "opt_out")):
        return "opt_out"
    return "blocked"


def _inventory(db, now):
    """Coalesce aliases with the same normalized address. Never read mail bodies."""
    days = _days(now)
    from .observer_delivery import private_addresses
    people, by_id, private = {}, {}, private_addresses(db)
    invited = {}
    for c in db.query(CrmContact.id, CrmContact.company, CrmContact.email,
                      CrmContact.do_not_contact, CrmContact.status, CrmContact.tags,
                      CrmContact.market, CrmContact.score, CrmContact.created_at,
                      CrmContact.client_id).filter(CrmContact.email.isnot(None)).order_by(CrmContact.id):
        addr = suppression.normalize(c.email)
        if not addr or addr.endswith((".test", ".invalid")):
            continue
        tags = {str(t).strip().lower() for t in (c.tags or [])}
        if tags & FAITH_TAG_SET or "campaign:court_support" in tags:
            private.add(addr)
        by_id[c.id] = addr
        info = people.setdefault(addr, dict(id=c.id, company=c.company or "CRM contact",
            market=c.market, score=c.score, email=addr, flags=set(), last=None, touches=0))
        flags = info["flags"]
        st = (c.status or "").lower()
        if c.do_not_contact or st in {"unsubscribed", "bounced", "invalid", "do_not_contact"}:
            flags.add("blocked")
        if c.client_id or st in {"customer", "client", "closed", "won", "disqualified", "contacted"}:
            flags.add("prior")
        if st in {"unsubscribed", "bounced", "replied", "review"}:
            flags.add({"unsubscribed":"opt_out", "bounced":"bounce", "replied":"reply", "review":"review"}[st])
        if business_intake.TAG in tags and st == "prospect":
            invited[c.id] = info
        if "email:opt_in" in tags:
            flags.add("opt_in")
        if "outreach:approved" in tags:
            flags.add("approved")
    if invited:
        held = guard.holds(db, now, allow_invited=True)
        for contact in db.query(CrmContact).filter(CrmContact.id.in_(invited)):
            if (guard.fingerprint(contact.email) not in held
                    and business_intake.eligible(db, contact, now)):
                invited[contact.id]["flags"].add("invited")
            else:
                invited[contact.id]["flags"].add("review")
    events = (db.query(CrmActivity.contact_id, CrmActivity.direction, CrmActivity.created_at,
                       CrmActivity.meta, CrmActivity.type)
              .filter(CrmActivity.type.in_(("email", "note"))).yield_per(500))
    historical = Counter()
    for event in events:
        addr = by_id.get(event.contact_id)
        meta = event.meta if isinstance(event.meta, dict) else {}
        campaign, kind = meta.get("campaign"), meta.get("kind")
        if event.type == "note" and kind != "unconfirmed":
            continue
        if event.direction == "outbound" and event.type == "email":
            kind = "sent"
        if campaign == "court_support":
            if addr:
                private.add(addr)
            if addr and kind in {"sent", "reply", "stop", "bounce", "unconfirmed"}:
                historical[kind] += 1
            continue
        if not addr or addr in private or kind not in {"sent","reply","stop","bounce","unconfirmed"}:
            continue
        info = people[addr]
        if kind == "sent":
            info["touches"] += 1
            if event.created_at and now-timedelta(days=1) < _utc(event.created_at) <= now:
                info["_recent"] = info.get("_recent",0) + 1
        info["flags"].add("opt_out" if kind == "stop" else kind)
        if event.created_at:
            stamp = _utc(event.created_at).isoformat()
            info["last"] = max(stamp, info["last"] or "")
        if kind in {"sent", "reply", "bounce"}:
            _register(days, event.created_at, kind)
    for addr in private:
        people.pop(addr, None)
    for entry in suppression.all_entries(db):
        addr = suppression.normalize(entry["email"])
        if addr.endswith((".test", ".invalid")):
            continue
        if addr in private:
            historical["blocked"] += 1
            continue
        info = people.setdefault(addr, dict(id=None, company="Suppression only",
            market=None, score=None, email=addr, flags=set(), last=None, touches=0))
        kind = _suppressed(entry)
        info["flags"].update(("blocked", kind))
        try:
            stamp = _utc(datetime.fromisoformat(entry["ts"])).isoformat()
            info["last"] = max(info["last"] or "", stamp)
            if kind == "opt_out":
                _register(days, datetime.fromisoformat(stamp), kind)
        except (KeyError, ValueError, TypeError):
            pass
    try:
        prior = guard._read(db)["prior"]
        domains = guard.domain_holds(db)
    except Exception:
        prior, domains = None, set()
    counts, markets = Counter(), defaultdict(Counter)
    for addr, info in people.items():
        flags = info["flags"]
        state = (prior or {}).get(guard.fingerprint(addr))
        if state in ("bounce", "stop"):
            flags.update(("blocked", "opt_out" if state == "stop" else "bounce"))
        if state == "reserved" and "sent" not in flags:
            flags.add("unconfirmed")
        if state or guard.domain_key(addr) in domains:
            flags.add("prior")
        if flags & {"bounce","opt_out"}:
            flags.add("blocked")
        if flags & {"prior", "sent", "blocked", "unconfirmed", "reply"}:
            flags.difference_update(("review","approved","invited"))
        if "blocked" in flags:
            flags.discard("opt_in")
        if prior is None:
            flags.discard("approved")
        if not flags:
            flags.add("other")
        counts.update(flags)
        key = info["market"]
        info["city"] = prospecting.MARKETS.get(key, {}).get("name") or "Unmapped"
        if key in prospecting.MARKETS:
            markets[key].update(flags)
            markets[key]["total"] += 1
        info["flags"] = sorted(flags)
    historical["_recent"] = sum(item.pop("_recent",0) for item in people.values())
    return people, counts, markets, days, historical


def diagnostics(gate, now, *, enabled, configured, eligible, sent, observer=False, search=None):
    """Distinguish capacity from permission, sync progress and directory availability."""
    local = now.astimezone(CT)
    reason = gate.get("reason")
    notes = []
    if not enabled:
        notes.append("Delivery is paused.")
    if not configured:
        notes.append("Complete the sender and postal address.")
    if not eligible:
        notes.append("No observer invitations queued." if observer else "No eligible business addresses.")
    if search:
        search_reason = search.get("reason","")
        if search_reason in ("directory_unavailable","directory_declined","discovery_failed","sites_unavailable"):
            notes.append("Search issue: " + search_reason.replace("_"," ") + ".")
    elif not observer:
        notes.append("No completed local search recorded yet.")
    if reason in {"missing_history","stale_history","incomplete_history","history_unavailable"}:
        detail = gate.get("sync_reason") or "awaiting full scan"
        notes.append(f'Microsoft 365 history incomplete ({detail.replace("_"," ")}). '
                     f'{gate.get("pages_read",0):,} pages and {gate.get("messages_read",0):,} messages read.')
    elif reason:
        notes.append("Mailbox hold: " + reason.replace("_"," ") + ".")
    if not 9 <= local.hour < 18:
        notes.append("Sending hours are 9 a.m. to 6 p.m. Central.")
    if not notes:
        notes.append("Ready for scheduled eligibility and address checks.")
    return dict(reason=reason or ("no_eligible_contacts" if not eligible else ""),
                detail=" ".join(notes),sent_24h=sent,next_check=gate.get("retry_at"))


def snapshot(db, now=None):
    now = now or datetime.now(timezone.utc)
    people, counts, markets, days, historical = _inventory(db, now)
    config = outbound.get_config(db)
    mode = outbound._env_mode()
    gate = guard.status(db, now)
    desk = secure_config.get_platform(db, "prospect_review")
    raw = desk.config if desk else {}
    health = scheduler.telemetry(db, now)
    recent = historical.pop("_recent", 0)
    from . import procurement, trade_sources
    try:
        trade = trade_sources.snapshot(db, now)
    except (ValueError, TypeError, AttributeError, KeyError):
        trade = {"status": "unavailable", "sources": []}
    from . import houston_partners, activity_report
    overview = dict(partners=houston_partners.summary(db),report=activity_report.status(db),trade_programs=trade, procurement=procurement.snapshot(db, now), now=now.isoformat(), health=health, mode=mode,
        configured=bool(config["sender"] and config["physical_address"]),
        enabled=not config.get("paused") and (mode == "live" or mode == "portal" and config["enabled"]),
        in_window=outbound.during_business_hours(now, scheduled=True), guard=gate,
        intake=business_intake.snapshot(db),
        counts={**{k: counts[k] for k in KINDS}, "total":len(people)},
        business=raw.get("last_result") or {}, retry=raw.get("retry_after"),
        observers=civic_observers.discovery_status(db), historical=dict(historical),
        markets=[{"id":k, **{key: prospecting.MARKETS[k][key] for key in ("lat","lng","name")},
                  **v} for k, v in sorted(markets.items(), key=lambda pair:-pair[1]["total"])],
        days=[dict(date=d, **v) for d, v in days.items()])
    eligible = any(set(i["flags"]) & {"approved","opt_in","invited"} and
                   not set(i["flags"]) & {"prior","blocked","sent","unconfirmed","bounce","reply"} and
                   (not i["market"] or prospecting.in_service_area(i["market"])) for i in people.values())
    overview["diagnostics"] = diagnostics(gate, now, enabled=overview["enabled"],
        configured=overview["configured"], eligible=eligible, sent=recent,
        search=overview["intake"]["last_result"])
    return overview


def directory(db, *, term="", market="", kind="", offset=0, page_size=20):
    people = _inventory(db, datetime.now(timezone.utc))[0]
    term = term.strip().casefold()
    matches = [info for info in people.values()
               if (not kind or kind in info["flags"]) and (not market or info["market"] == market)
               and (not term or term in (info["company"] + " " + info["email"]).casefold())]
    matches.sort(key=lambda x: (x["last"] or "", x["score"] or 0, x["id"] or 0), reverse=True)
    return {"rows": matches[offset:offset + page_size], "total":len(matches),
            "page_size":page_size, "offset":offset}
