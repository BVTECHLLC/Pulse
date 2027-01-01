"""Read-only Central-day receipts for the internal Pulse report.

Do not send, refresh integrations, include message bodies, or copy exception
strings into email. These sources overlap and must not be added together.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, time, timedelta, timezone
import json
import re
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from ..models import BlogPost, CrmActivity, CrmContact, SchedulerRun, ServiceNotice, SocialPost
from . import observer_delivery, observer_responses, outreach_guard, secure_config, suppression

_CT = ZoneInfo("America/Chicago")
_CAMPAIGNS = {"bvtech_acq": "MSP clients", "houston_partner": "Houston IT partners",
              "court_support": "Court support · legacy CRM", "bvtech_tools": "Tools",
              "bvtech_academy": "Academy", "manual": "Manual CRM", "other": "Other CRM"}
_SITES = {"bvtech": "BVTech business", "news": "BVTech KEV", "jp": "JordanPolasek.com",
          "txplants": "TX-Plants.com", "autumn": "AutumnPolasek.com"}
_SOCIAL = {"linkedin": "LinkedIn", "google_business": "Google Business"}
_JOBS = ("outbound", "observer_delivery", "observer_responses", "prospect_discovery",
         "observer_discovery", "observer_research", "houston_partner", "trade_programs", "oneshot_email")


def _bounds(day):
    # The day changes with Texas local midnight, including 23- and 25-hour days.
    return tuple(datetime.combine(d, time.min, _CT).astimezone(timezone.utc)
                 for d in (day, day + timedelta(days=1)))


def _local(value):
    try:
        dt = value if isinstance(value, datetime) else datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt.replace(tzinfo=dt.tzinfo or timezone.utc).astimezone(_CT)
    except (ValueError, TypeError, OverflowError):
        return None


def _clock(value):
    return _local(value).strftime("%H:%M:%S %Z")


def _today(value, day):
    dt = _local(value)
    return dt is not None and dt.date() == day


def _label(value):
    # Accept machine status names only. Never print remote failure text.
    if re.fullmatch(r"[a-z][a-z0-9_]{0,45}", str(value or "")) and not re.search(
            "secret|password|credential_value|token|api_key", str(value)):
        return str(value).replace("_", " ")
    return "review required"


def _title(value):
    first = " ".join(str(value or "").strip().partition("\n")[0].split())
    if re.search(r"(?i)https?://|www\.|@|[<>]|\b(?:password|secret|token|bearer|api.key)\b|"
                 r"[A-Za-z0-9_-]{40,}|[\u202a-\u202e\u2066-\u2069]", first):
        return "[text withheld]"
    return first[:140]


def _address(value, private=False):
    name, _, domain = str(value or "").lower().strip().partition("@")
    if not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,24}", domain):
        return "[address withheld]"
    role = name if not private and name in {
        "info", "hello", "sales", "contact", "partners", "partnerships", "office", "business",
        "inquiries", "vendors", "service", "admin", "team", "enquiries", "general", "contactus",
        "houston", "businessrelations", "ask", "contactme", "solutions"} else "***"
    return role + "@" + domain


def _count(items):
    return ", ".join(f"{v} {k}" for k, v in sorted(Counter(items).items())) or "0 recorded"


def _crm(db, day, start, end):
    a, c = CrmActivity, CrmContact
    rows = (db.query(a.id, a.contact_id, a.created_at, a.meta, a.type, a.direction,
                     a.subject, c.company, c.email)
            .outerjoin(c, a.contact_id == c.id)
            .filter(a.created_at >= start, a.created_at < end, a.type.in_(("email", "note")))
            .order_by(a.created_at, a.id).all())
    # The legacy watcher wrote the default sales key for every inbound
    # contact. Infer only when a single campaign had sent to that contact.
    prior = defaultdict(list)
    inbound = {r.contact_id for r in rows if r.direction == "inbound"}
    if inbound:
        for row in db.query(a.contact_id, a.created_at, a.meta).filter(
                a.contact_id.in_(inbound), a.direction == "outbound",
                a.type == "email", a.created_at < end):
            if isinstance(row.meta, dict) and row.meta.get("campaign") and not row.meta.get("dry_run"):
                prior[row.contact_id].append((row.created_at, row.meta["campaign"]))
    grouped = defaultdict(list)
    for row in rows:
        meta = row.meta if isinstance(row.meta, dict) else {}
        key, kind = meta.get("campaign"), meta.get("kind")
        if not key or meta.get("dry_run"):
            continue
        if row.type == "note" and kind not in {
                "suppressed", "invitation_hold", "permission_changed", "dns_unavailable",
                "held", "unconfirmed", "failed", "send_failed", "blocked"}:
            continue
        if kind in ("unconfirmed", "uncertain"):
            status = "unconfirmed"
        elif kind in ("failed", "send_failed"):
            status = "failed"
        elif row.type == "note" or kind in ("suppressed", "held", "blocked"):
            status = "held"
        elif row.direction == "inbound":
            status = {"bounce": "bounce", "reply": "reply", "stop": "opt-out"}.get(kind, "inbound")
        elif row.direction == "outbound":
            status = "submitted"
        else:
            continue
        detail = ""
        if row.direction == "inbound" and key == "bvtech_acq":
            candidates = {k for when, k in prior[row.contact_id] if when <= row.created_at}
            if len(candidates) == 1:
                key = candidates.pop()
                detail = " · matched by prior contact"
            elif candidates:
                key, detail = "other", " · multiple prior campaigns"
        if key not in _CAMPAIGNS:
            key = "other"
        who = f"contact #{row.contact_id}"
        if key != "court_support":
            who += f" · {_address(row.email)}"
            if row.company:
                who += " · " + _title(row.company)
            if status == "submitted" and key not in ("manual", "other"):
                detail = " · " + _title(row.subject)
                if meta.get("editor") in ("groq", "directory"):
                    detail += " · example selected by " + ("Groq" if meta["editor"] == "groq" else "directory")
                    if meta.get("example") in ("msp", "repair", "network", "consulting"):
                        detail += " (" + meta["example"] + ")"
        if status in ("held", "failed"):
            detail = " · " + _label(meta.get("why") or kind)
        grouped[key].append((status, f"  {_clock(row.created_at)} · #{row.id} · {status} · {who}{detail}"))
    out = ["CRM activity by recorded campaign", "Submission does not confirm inbox delivery."]
    for k, name in _CAMPAIGNS.items():
        events = grouped[k]
        if events or k not in ("manual", "other"):
            out.append(f"{name} — {_count(x for x, _ in events)}")
            out.extend(line for _, line in events)
    return out


def _partners(db, *_):
    from . import houston_partners
    summary = houston_partners.summary(db)
    out = ["Houston directory now · " + _label(summary.get("state")) +
           f" · {int(summary['reviewed'])} reviewed · {int(summary['added'])} imported"]
    for key, name in (("skipped", "Skipped"), ("statuses", "Current CRM states")):
        if summary.get(key):
            out.append("  " + name + " — " + ", ".join(
                f"{int(v)} {_label(k)}" for k, v in sorted(summary[key].items())))
    return out


def _observers(db, day, *_):
    events = []
    for row in observer_delivery._read(db):
        when, status = row.get("updated_at"), row.get("status")
        reserved = row.get("reserved_at")
        # A reservation can be held on a last-minute permission check. Only
        # accepted and uncertain indicate an actual call to the transport.
        if _today(reserved, day) and not _today(when, day):
            when, status = reserved, "reserved"
        if not _today(when, day):
            continue
        action = {"accepted": "provider accepted", "uncertain": "attempt unconfirmed",
                  "reserved": "reserved only", "held": "held", "queued": "queued",
                  "cancelled": "cancelled"}.get(status, "unclassified")
        detail = _label(row.get("reason")) if status != "reserved" else "check Sent Items"
        events.append((when, action, f"{_address(row.get('email'), True)} · {detail}"))
    attempts = sum(x in ("provider accepted", "attempt unconfirmed") for _, x, _ in events)
    out = [f"Court support · {attempts} transport attempts — {_count(x for _, x, _ in events)}"]
    out.extend(f"  {_clock(t)} · {x} · {who}" for t, x, who in sorted(events, key=lambda e: _local(e[0])))
    return out


def _responses(db, day, *_):
    data = observer_responses.snapshot(db)
    kinds = {"reply_at": "reply", "hold_at": "delivery hold", "automatic_at": "automatic response",
             "bounce_at": "bounce", "stop_at": "opt-out"}
    events = [(when, kinds[k], _address(addr, True)) for addr, row in data["addresses"].items()
              for k, when in row.items() if k in kinds and _today(when, day)]
    out = [f"Court response history · latest per type — {_count(k for _, k, _ in events)}"]
    if not data.get("complete"):
        out.append("  Incomplete response scan · " + _label(data.get("reason")))
    out.extend(f"  {_clock(t)} · {k} · {who}" for t, k, who in sorted(events, key=lambda e: _local(e[0])))
    return out


def _mailbox(db, day, *_):
    rows = [r for r in suppression.all_entries(db) if _today(r.get("ts"), day)]
    out = [f"New do-not-contact entries still active — {len(rows)}"]
    out.extend(f"  {_clock(r['ts'])} · {_address(r['email'], True)} · {_label(r.get('src'))}"
               for r in reversed(rows))
    return out


def _guard(db, day, *_):
    gate = outreach_guard.status(db)
    state = "ready" if gate["ready"] else _label(gate["reason"])
    rows = [r for r in outreach_guard._read(db).get("quality", []) if _today(r.get("at"), day)]
    out = [f"Shared mailbox now — {state} · {gate.get('attempts_24h', 0)} reservations in 24h"
           f" · daily limit {gate.get('daily_limit', 0)}",
           f"Reservations for report day — {len(rows)} · {sum(r.get('accepted') is True for r in rows)} credited",
           "Reservations overlap the logs above. Review unconfirmed entries before any retry."]
    for row in rows:
        if row.get("accepted") is not True:
            out.append(f"  {_clock(row['at'])} · {_label(row.get('channel'))} · reservation without credit")
    return out


def _services(db, day, start, end):
    rows = (db.query(ServiceNotice.changed, ServiceNotice.kind, ServiceNotice.state)
            .filter(ServiceNotice.changed >= start, ServiceNotice.changed < end)
            .order_by(ServiceNotice.changed).all())
    return [f"Client notice status changes · latest per notice — {_count(_label(r.state) for r in rows)}",
            *(f"  {_clock(r.changed)} · {_label(r.kind)} · {_label(r.state)}" for r in rows)]


def _scheduler(db, day, start, end):
    runs = (db.query(SchedulerRun).filter(SchedulerRun.ran_at >= start, SchedulerRun.ran_at < end)
            .order_by(SchedulerRun.ran_at).all())
    failed, groups, totals = [], defaultdict(list), Counter()
    campaigns = defaultdict(Counter)
    automatic = sum(r.source == "auto" for r in runs)
    for run in runs:
        try:
            data = json.loads(run.summary or "{}")
            if not isinstance(data, dict):
                raise ValueError
        except (TypeError, ValueError):
            data = {"error": True}
        stamp = _clock(run.ran_at)
        if not run.ok or data.get("error") or data.get("failed_jobs"):
            jobs = ", ".join(_label(x) for x in data.get("failed_jobs") or [])
            failed.append(f"  {stamp} · run #{run.id} · {jobs or 'incomplete or failed run'}")
        if data.get("truncated"):
            groups["partial scheduler record"].append(stamp)
        for name in ("partner_directory", "activity_report"):
            status = data.get(name)
            if isinstance(status, str) and status not in ("manual_check", "already_sent", "not_due"):
                groups[_label(name) + " · " + _label(status)].append(stamp)
        for job in _JOBS:
            record = data.get(job)
            if not isinstance(record, dict):
                continue
            per_campaign = record.get("per_campaign")
            if job == "outbound" and isinstance(per_campaign, dict):
                for campaign, counts in per_campaign.items():
                    if campaign in _CAMPAIGNS and isinstance(counts, dict):
                        counters = campaigns[campaign]
                        counters["checks"] += 1
                        for key in ("sent", "held", "failed"):
                            n = counts.get(key)
                            if type(n) is int and n > 0:
                                counters[key] += n
                        if counts.get("eligible") == 0:
                            counters["empty"] += 1
            reason = record.get("reason")
            if reason and reason not in ("current", "complete", "provider_accepted"):
                groups[_label(job) + " · " + _label(reason)].append(stamp)
            for key in ("checked", "found", "created", "qualified", "sent", "failed", "held", "accepted"):
                n = record.get(key)
                if type(n) is int and n > 0:
                    totals[(_label(job), key)] += n
        content = data.get("content_autopilot")
        for key, result in (content.items() if isinstance(content, dict) else ()):
            if result is False:
                groups["publishing · " + _label(key) + " failed"].append(stamp)
    out = [f"Scheduler — {automatic} automatic · {len(runs)-automatic} manual · {len(failed)} failed or incomplete"]
    if not automatic:
        out.append("  WARNING · no automatic heartbeat recorded for this day")
    out.extend(failed)
    if totals:
        out.append("Job counters · overlap the individual receipts")
        out.extend(f"  {name} · {n} {metric}" for (name, metric), n in sorted(totals.items()))
    if campaigns:
        out.append("Campaign checks · scheduler totals overlap CRM receipts")
        for key, counts in sorted(campaigns.items()):
            out.append(f"  {_CAMPAIGNS[key]} · {counts['checks']} checks · {counts['empty']} without eligible contacts"
                       f" · {counts['sent']} submitted · {counts['held']} held · {counts['failed']} failed")
    if groups:
        out.append("Job outcomes and holds · first and last observation")
        for name, times in sorted(groups.items()):
            out.append(f"  {name} · {len(times)} times · {times[0]} to {times[-1]}")
    return out


def _config(db, provider):
    row = secure_config.get_platform(db, provider)
    return (row.config if row else None) or {}


def _public_url(value):
    # Links come only from our publishing origins. Strip fragments and query
    # strings, which may contain a token or a private preview parameter.
    try:
        url = urlsplit(value or "")
        if (url.scheme != "https" or url.netloc not in {
                "jordanpolasek.com", "bvtech.org", "tx-plants.com", "autumnpolasek.com",
                "www.linkedin.com", "www.google.com", "maps.google.com", "maps.app.goo.gl", "google.com"}
                or not re.fullmatch(r"/[a-zA-Z0-9./_:-]{1,220}", url.path) or ".." in url.path
                or re.search("/(?:optout|unsubscribe|preview|auth|reset)(?:/|$)", url.path, re.I)):
            return ""
        return " · https://" + url.netloc + url.path
    except (ValueError, TypeError):
        return ""


def _sites(db, day, start, end):
    from . import jp_site, site_daily
    state = _config(db, site_daily.PROVIDER)
    commits = _config(db, jp_site.DAILY_GUARD_PROVIDER)
    out, seen = ["Website editions · repository commits and public checks"], set()
    for key, name in _SITES.items():
        row = state.get(key) or {}
        guard = commits.get(jp_site._guard_key("bvtech_news" if key == "news" else key)) or {}
        if row.get("day") != day.isoformat():
            row = {}
        if not _today(guard.get("at"), day):
            guard = {}
        if not row and not guard:
            out.append(f"  {name} · no matching edition receipt")
            continue
        label = "repository commit" if guard else _label(row.get("state"))
        stamp = (_clock(guard["at"]) + " · ") if guard else ""
        verified = _local(row.get("verified_at"))
        if row.get("state") == "live" and verified:
            label = "public page verified " + verified.strftime("%Y-%m-%d %H:%M:%S %Z")
        elif row.get("state") == "committed" or guard:
            label = "repository commit · public check pending"
        elif row.get("issue"):
            label += " · " + _label(row["issue"])
        title = row.get("title") or guard.get("title")
        if title and (guard or row.get("state") in {"committed", "live"}):
            label += " · " + _title(title)
            try:
                url = site_daily._url(key, row.get("slug") or guard.get("slug"))
                label += _public_url(url)
                seen.add(url)
            except (TypeError, ValueError):
                pass
        out.append(f"  {stamp}{name} · {label}")
    for item in (db.query(BlogPost.created_at, BlogPost.title, BlogPost.status, BlogPost.url)
                 .filter(BlogPost.created_at >= start, BlogPost.created_at < end)
                 .order_by(BlogPost.created_at)):
        if item.status == "posted" and item.url in seen:
            continue
        detail = "publication failed"
        if item.status == "posted":
            detail = "recorded · " + _title(item.title) + _public_url(item.url)
        out.append(f"  {_clock(item.created_at)} · blog · {detail}")
    return out


def _social(db, day, start, end):
    from . import google_week
    events = []
    google = _config(db, google_week.PROVIDER)
    p = SocialPost
    # Only posted_at dates an acknowledgement. A queue date, scheduled slot
    # or an old mixed-channel success cannot prove a post on a given network.
    posts = (db.query(p.id, p.posted_at, p.channels, p.status, p.body, p.result, p.created_at)
             .filter(((p.posted_at >= start) & (p.posted_at < end)) |
                     ((p.created_at >= start) & (p.created_at < end) & (p.status != "posted")))
             .order_by(p.posted_at, p.created_at, p.id))
    for post in posts:
        channels = post.channels or []
        network = channels[0] if len(channels) == 1 else None
        name = _SOCIAL.get(network, "Mixed or unknown destinations")
        if post.status != "posted":
            events.append(f"  {_clock(post.created_at)} · {name} #{post.id} · created · "
                          f"current state {_label(post.status)}")
            continue
        label = "provider accepted" if network in _SOCIAL else "accepted by at least one destination"
        link = ""
        if network == "linkedin":
            match = re.fullmatch(r"(?:linkedin=)?(urn:li:(?:share|ugcPost|activity):[0-9]{5,25})",
                                 post.result or "")
            if match:
                link = _public_url("https://www.linkedin.com/feed/update/" + match.group(1) + "/")
        elif (network == "google_business" and google.get("google_state") == "live"
              and _local(google.get("live_at")) == _local(post.posted_at)):
            label, link = "Google confirmed live", _public_url(google.get("public_url"))
        events.append(f"  {_clock(post.posted_at)} · {name} #{post.id} · {label} · {_title(post.body)}{link}")
    return ["Social records · " + str(len(events)), *events]


def _index(db, day, *_):
    rows = [r for r in _config(db, "seo_boost").get("submissions", []) if _today(r.get("at"), day)]
    out = [f"IndexNow submissions · {len(rows)} · indexing unconfirmed"]
    for r in rows:
        status = "accepted" if r.get("code") in (200, 202) else "failed"
        site = _SITES.get(r.get("site"), "other site")
        out.append(f"  {_clock(r['at'])} · {site} · {status} · HTTP {int(r.get('code') or 0)}"
                   f" · {int(r.get('count') or 0)} URLs")
    return out


def _channels(db, *_):
    from . import publication_board
    board = publication_board.snapshot(db)
    out = ["Publishing status now · queued items are not publications"]
    for row in board["channels"]:
        key = row["key"]
        name = _SITES.get(key) or {"linkedin": "LinkedIn", "gbp": "Google Business", "bing": "IndexNow"}.get(key)
        if name:
            note = " · connection unavailable" if row.get("connected") is False else ""
            if key == "gbp" and row.get("google_state"):
                note += " · " + _label(row["google_state"])
            out.append(f"  {name} · {_label(row['state'])} · {int(row.get('queued') or 0)} queued{note}")
    return out


def lines(db, day) -> list[str]:
    """Render one Texas calendar day, never send mail or alter scheduler state."""
    args = (db, day, *_bounds(day))
    out = ["Pulse activity · " + day.isoformat() + " · Central time"]
    for title, reader in (("CRM", _crm), ("Houston directory", _partners),
                          ("Court invitations", _observers),
                          ("Court responses", _responses), ("Do-not-contact list", _mailbox),
                          ("Mailbox status", _guard), ("Client notices", _services),
                          ("Websites", _sites), ("Social", _social), ("IndexNow", _index),
                          ("Publishing status", _channels), ("Scheduler", _scheduler)):
        out.append("")
        try:
            # Isolate missing tables or a damaged provider record from all
            # other sections. Do not flush or commit changes in the caller.
            with db.no_autoflush, db.connection().begin_nested():
                section = reader(*args)
            out.extend(section)
        except Exception:
            out.append(title + " unavailable · counts unknown")
    return out
