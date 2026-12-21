"""Public program research and a separate owner-only permission directory.

Discovery reads institutional pages once daily. It records source URLs and
classification only. It cannot create a contact, permission or message.

Use an enabled platform IntegrationConnection with provider civic_observers.
Use secure_config's private_directory field for an encrypted JSON list. A
reviewer must check the organization's own contact page, its independence
from the proceeding, and a current invitation opt-in. Public listing alone
is insufficient. Store only the receipt ID, never correspondence or a case
record. Removing a row or setting opted_in to false withdraws it. The list
starts empty. No entry authorizes delivery.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
import json
import os
import re
import time
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo


SUBJECT = "Does your program accept requests for independent trial observation?"
BODY = (
    "Hello,\n\n"
    "I’m looking for independent observers for a public trial in Central Texas. "
    "If your program accepts requests, could you point me to your intake process?\n\n"
    "Participation is voluntary. I’m asking observers to remain neutral, follow "
    "courtroom rules and take no part in the proceedings. Please do not contact "
    "jurors, parties, witnesses, the court or its staff on my behalf.\n\n"
    "No response is needed to decline. To stop future invitations, reply STOP.\n\n"
    "Thank you,\nJordan Polasek"
)

PROVIDER = "civic_observers"
FIELD = "private_directory"
# Strict organizational aliases only. Personal names, lists of members and
# individual records have no place in this review queue.
_ROLES = {"contact", "office", "info", "hello", "outreach", "inquiries", "enquiries",
          "observers", "programs", "community", "volunteer", "volunteers", "courtwatch"}
_FIELDS = {"organization", "email", "source_url", "consent_ref", "consent_date",
           "opted_in", "independent_organization", "public_channel_verified", "scope"}
_DOMAIN = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}")
_EXCLUDED = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com",
             "proton.me", "protonmail.com", "aol.com", "live.com", "mail.com",
             "bvtech.org", "jordanpolasek.com", "autumnpolasek.com", "tx-plants.org",
             "facebook.com", "linkedin.com", "youtube.com", "instagram.com"}


_ORG = re.compile(
    r"\b(association|coalition|project|watch|monitor|initiative|network|league|society|"
    r"alliance|observers?|advocates|civic|council|public|justice|university|foundation|"
    r"cent(?:er|re)|institute|community|volunteers|committee|club|group|nonprofit|"
    r"journal|press|news|courtwatch)\b", re.I)
_RESTRICTED = re.compile(
    r"\b(case|docket|district court|county court|attorneys?|law firm|jurors?|jury|"
    r"witness(?:es)?|plaintiff|defendant|prosecutors?|verdict|guilt|charges?|trial|"
    r"judges?|judiciary|sheriff|police|constable|bailiff|district clerk|court staff)\b", re.I)


def _allowed_domain(domain):
    return (len(domain) <= 253 and bool(_DOMAIN.fullmatch(domain))
            and not domain.startswith("xn--") and ".xn--" not in domain
            and not any(domain == bad or domain.endswith("." + bad) for bad in _EXCLUDED)
            and not domain.endswith((".gov", ".mil", ".int", ".us", ".local", ".internal",
                                     ".invalid", ".test", ".example", ".onmicrosoft.com"))
            and not re.search(r"(^|[.-])(court(?!-(?:watch|observ|monitor))|courts|judiciary|judge|sheriff|police|da|"
                              r"prosecutor|clerk)([.-]|$)", domain))


def _organization_domain(domain):
    """Treat chapters on a single .org or .edu as one institution."""
    return ".".join(domain.split(".")[-2:]) if domain.endswith((".org", ".edu")) else domain


def _review_row(row, today):
    if not isinstance(row, dict) or row.keys() != _FIELDS:
        return None
    if row["scope"] != "public_trial_observation" or not all(
        row[k] is True for k in ("opted_in", "independent_organization", "public_channel_verified")
    ):
        return None
    names = ("organization", "email", "source_url", "consent_ref", "consent_date")
    if not all(isinstance(row[k], str) and row[k] == row[k].strip() and
               row[k].isprintable() for k in names):
        return None
    org, email, url, ref, when = (row[k] for k in names)
    if not (2 <= len(org) <= 120) or any(c in org for c in "<>@{}"):
        return None
    if not _ORG.search(org) or _RESTRICTED.search(org) or re.search(r"[#:/]|\d{4,}", org):
        return None
    if (not re.fullmatch(r"[A-Za-z0-9_-]{4,64}", ref)
            or re.match(r"(case|docket|trial|charge|witness|juror)", ref, re.I)):
        return None
    try:
        consent = date.fromisoformat(when)
        source = urlsplit(url)
    except ValueError:
        return None
    if consent.isoformat() != when or consent > today:
        return None
    local, _, domain = email.lower().partition("@")
    if local not in _ROLES or not _allowed_domain(domain):
        return None
    # An explicit, verified contact page at the organization's own domain.
    # Never follow links. Reject credentials, queries, fragments and other hosts.
    if (source.scheme != "https" or source.netloc.lower() not in {domain, "www." + domain}
            or not re.fullmatch(r"/[A-Za-z0-9_/.-]{0,190}", source.path)
            or ".." in source.path or "?" in url or "#" in url
            or _RESTRICTED.search(source.path) or re.search(r"\d{4,}", source.path)):
        return None
    return {"organization": org, "email": email.lower(), "source_url": url,
            "consent_date": when, "consent_ref": ref,
            "reason": "Public organization mailbox with a recorded opt-in for observation invitations."}


class DirectoryError(ValueError):
    """Operator-safe validation message, never containing submitted values."""


def _records(conn):
    from . import secure_config

    if not conn:
        return []
    stored = (conn.config or {}).get(FIELD)
    if not stored:
        return []
    if not isinstance(stored, str) or not stored.startswith("enc::"):
        raise DirectoryError("Directory storage needs review.")
    rows = json.loads(secure_config.get_secret(conn.config, FIELD))
    if not isinstance(rows, list) or len(rows) > 250:
        raise DirectoryError("Directory storage needs review.")
    return rows


def _address(row):
    value = row.get("email") if isinstance(row, dict) else None
    return value.strip().lower() if isinstance(value, str) else ""


def _history(db):
    """Reject previous contacts across role aliases and legacy address-only hashes."""
    from . import outreach_guard as guard
    domains = guard.domain_holds(db)
    old = guard._read(db)["prior"]

    def held(domain):
        return any(guard.fingerprint(host) in domains or
                   any(guard.fingerprint(role + "@" + host) in old for role in _ROLES)
                   for host in {domain, _organization_domain(domain)})
    return held


def _identities(row):
    if not isinstance(row, dict):
        return set()
    fields = {"org": row.get("organization"), "ref": row.get("consent_ref"),
              "domain": _organization_domain(_address(row).partition("@")[2])}
    return {(key, " ".join(value.casefold().split())) for key, value in fields.items()
            if isinstance(value, str) and value.strip()}


def _change(db, *, entry=None, revoke=None):
    from . import secure_config, suppression
    from ..models import IntegrationConnection

    # Include first insertion, when there is no directory row to lock.
    _serialize(db, 61382219)
    conn = (db.query(IntegrationConnection)
            .filter(IntegrationConnection.provider == PROVIDER,
                    IntegrationConnection.client_id.is_(None))
            .order_by(IntegrationConnection.id.asc()).with_for_update().first())
    rows = _records(conn)
    if revoke is not None:
        key = revoke.strip().lower()
        kept = [row for row in rows if _address(row) != key]
        if not key or len(kept) == len(rows):
            raise DirectoryError("No matching permission was found.")
        rows = kept
    else:
        if conn and not conn.enabled:
            raise DirectoryError("The observer directory is disabled.")
        item = _review_row(entry, date.today())
        if not item:
            raise DirectoryError("Check the organization, public role inbox, contact page and opt-in evidence.")
        key = item["email"]
        if suppression.is_suppressed(db, key):
            raise DirectoryError("This address has opted out.")
        if len(rows) >= 250:
            raise DirectoryError("The directory has reached its review limit.")
        if any(_identities(row) & _identities(item) for row in rows):
            raise DirectoryError("That organization, domain or receipt is already recorded.")
        if _history(db)(key.partition("@")[2]):
            raise DirectoryError("Prior contact or a hold prevents adding this organization.")
        rows.append(dict(entry, email=key))
    secure_config.upsert_platform(db, PROVIDER, "Civic observers", "System",
                                  {FIELD: json.dumps(rows)})
    return review_directory(db)


def add_permission(db, entry):
    return _change(db, entry=entry)


def revoke_permission(db, email):
    return _change(db, revoke=email)


def review_directory(db):
    """Return preview data only. Require owner authorization at the route."""
    result = {"review_only": True, "subject": SUBJECT, "body": BODY, "status": "empty",
              "organizations": [], "excluded_count": 0, "discovery": discovery_status(db)}
    try:
        from . import secure_config, suppression

        conn = secure_config.get_platform(db, PROVIDER)
        if not conn or not conn.enabled:
            return result
        rows = _records(conn)
        # A withdrawal or conflicting receipt takes precedence over any other
        # record for that address. Do not echo rejected data into the API.
        counts = {}
        for row in rows:
            for key in _identities(row):
                counts[key] = counts.get(key, 0) + 1
        reviewed = []
        held = _history(db) if rows else None
        today = date.today()
        for raw in rows:
            item = _review_row(raw, today)
            if not item or any(counts.get(key) != 1 for key in _identities(item)):
                continue
            if held(item["email"].partition("@")[2]) or suppression.is_suppressed(db, item["email"]):
                continue
            reviewed.append(item)
    except Exception:
        # Fail closed without logging opt-in evidence or partially reviewed rows.
        return dict(result, status="unavailable")
    return dict(result, organizations=reviewed, excluded_count=len(rows)-len(reviewed),
                status="ready" if reviewed else "empty")


# Public directories are sources of leads only. A volunteer registration page
# or a link in a directory cannot, on its own, count as a local intake signal.
_RESEARCH = "civic_program_review"
_DIRECTORIES = {
    "https://virtuallegal.systems/observation/": "Court Observation Hub",
    "https://courtwatch.org/overview/": "Court Watch program directory",
}
_PROGRAMS = {
    "https://www.americans4legalreform.com/get-involved/": "Americans for Legal Reform",
    "https://cfj.org/trialwatch/": "Clooney Foundation for Justice • TrialWatch",
}
_LOCAL = re.compile(r"\b(seg(u|ü)in|san antonio|new braunfels|guadalupe county|"
                    r"comal county|bexar county|central texas|statewide in texas|"
                    r"across texas|throughout texas)\b", re.I)
_TOPIC = re.compile(r"\b(court(?:room)?[\s-]?(?:watch\w*|monitor\w*|observ\w*)|"
                    r"trial[\s-]?(?:watch\w*|monitor\w*|observ\w*))\b", re.I)
_INTAKE = re.compile(
    r"\b(?:request (?:an? |our )?(?:independent |neutral )?(?:trial|court(?:room)?) "
    r"(?:watch(?:er)?s?|monitors?|monitoring|observers?|observation)|"
    r"(?:accept(?:ing)?|welcome|submit) requests? (?:to (?:observe|monitor) "
    r"(?:a |your )?(?:trial|court proceedings)|for (?:court|trial) "
    r"(?:watchers?|monitors?|monitoring|observers?|observation))|"
    r"(?:trial monitoring|court observation) request form)\b", re.I)
_WRONG_SCOPE = re.compile(
    r"\b(?:evictions?|immigration|guardianship|family court|child custody|juvenile court|"
    r"domestic violence|bail hearings?|bond hearings?|traffic court|first appearance|"
    r"not accepting|no longer|closed to|cannot|can.t|do not|don.t|unavailable|suspended|"
    r"on hold|staff only|volunteers only|students only|only accept)\b", re.I)


class _PublicText(HTMLParser):
    """Read program descriptions and link labels without retaining page copies."""
    def __init__(self):
        super().__init__()
        self.words, self.links, self.skipped = [], [], []
        self.anchor = None

    def handle_starttag(self, tag, attrs):
        if tag in ("head", "script", "style", "template", "noscript", "svg", "iframe"):
            self.skipped.append(tag)
        elif tag == "a" and not self.skipped:
            self.anchor = (dict(attrs).get("href") or "", len(self.words))

    def handle_data(self, data):
        if not self.skipped:
            self.words.append(data)

    def handle_endtag(self, tag):
        if self.skipped and self.skipped[-1] == tag:
            self.skipped.pop()
        elif tag == "a" and self.anchor and not self.skipped:
            url, start = self.anchor
            self.anchor = None
            label = " ".join(" ".join(self.words[start:]).split())
            # Some program directories place a generic "Website" link right
            # below each description. Still require a local program name and
            # re-check the linked organization before flagging any intake.
            if label.lower() in {"website", "visit website", "program website"}:
                label = " ".join(self.words[max(0, start-15):start])[-320:]
            if len(label) <= 320 and _TOPIC.search(label) and not _WRONG_SCOPE.search(label):
                if _LOCAL.search(label) or re.search(r"\btexas\b", label, re.I):
                    self.links.append(url)


def _program_domain(url):
    # Only follow a named directory's organization-level HTTPS links, one hop.
    # No forms, social networks, profiles, query parameters or location data.
    match = re.fullmatch(r"https://(?:www\.)?([a-z0-9-]+\.(?:org|edu))"
                         r"(?:/(?:programs?|court-?watch|court-?observation|"
                         r"trial-?monitoring|court-?monitoring|request|about|intake)){0,3}/?", url)
    if match and _allowed_domain(match[1]):
        return match[1]
    return None


def _classify(page, directory=False):
    if not page:
        return "unavailable", []
    parser = _PublicText()
    parser.feed(page)
    parser.close()
    words = " ".join(" ".join(parser.words).split())
    if not _TOPIC.search(words):
        return "unavailable", []  # empty JS shell, upstream error or moved page
    if directory:
        links = [url for url in parser.links if _program_domain(url)]
        return ("local_listing" if links else "no_intake"), links
    # Check nearby text, not independent keyword hits across a whole site.
    for match in _INTAKE.finditer(words):
        context = words[max(0, match.start() - 320):match.end() + 320]
        if (_LOCAL.search(context) and not _WRONG_SCOPE.search(context)
                and re.search(r"\b(neutral|independent|impartial|nonpartisan)\b", context, re.I)):
            return "intake_review", []
    return "no_intake", []


def _scan(fetch, when, previous=None):
    """Retry failed sources only. Do not re-fetch successful sources on a retry."""
    known = {**_DIRECTORIES, **_PROGRAMS}
    sources, pending = {}, list(known)
    seen = {urlsplit(url).hostname.removeprefix("www.") for url in known}
    for row in previous or []:
        url = row["source_url"]
        if url not in known:
            domain = _program_domain(url)
            if not domain or domain in seen:
                continue
            known[url] = domain
            seen.add(domain)
            pending.append(url)
        if row["status"] != "unavailable":
            sources[url] = row
    for url in pending:
        if url in sources:
            continue
        try:
            status, links = _classify(fetch(url, timeout=5, max_bytes=750_000), url in _DIRECTORIES)
        except Exception:
            status, links = "unavailable", []
        sources[url] = {"organization": known[url], "source_url": url,
                        "checked_at": when, "status": status}
        for link in links:
            domain = _program_domain(link)
            if domain and domain not in seen and len(pending) < 8:
                seen.add(domain)
                known[link] = domain
                pending.append(link)
    return list(sources.values())


def _serialize(db, code):
    from sqlalchemy import text
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(:code)"), {"code": code})
    elif db.get_bind().dialect.name == "sqlite":
        db.execute(text("UPDATE integration_connections SET id=id WHERE 0"))
    else:
        raise DirectoryError("Unsupported storage engine.")
    db.expire_all()


def _disabled():
    return os.getenv("PULSE_OBSERVER_DISCOVERY", "").strip().lower() in {"off", "0", "false"}


def _snapshot(status, sources=None, checked_at=None, retry_at=None):
    sources = sources or []
    return {"status": status, "checked_at": checked_at, "retry_at": retry_at,
            "checked": len(sources), "sources": sources,
            "matched": sum(row["status"] == "intake_review" for row in sources),
            "failed": sum(row["status"] == "unavailable" for row in sources)}


def _saved(conn):
    from . import secure_config
    cfg = conn.config if conn else {}
    raw = (cfg or {}).get("private_snapshot")
    if not raw:
        return _snapshot("pending")
    if not isinstance(raw, str) or not raw.startswith("enc::"):
        raise DirectoryError("Check the saved program review.")
    return json.loads(secure_config.get_secret(cfg, "private_snapshot"))


def discovery_status(db):
    """Owner dashboard reads only a saved snapshot. Never start a crawl here."""
    try:
        from . import secure_config
        conn = secure_config.get_platform(db, _RESEARCH)
        if _disabled() or (conn and not conn.enabled):
            return _snapshot("disabled")
        return _saved(conn)
    except Exception:
        return _snapshot("unavailable")


def discover_daily(db, now: datetime, *, fetch=None):
    """Once after 09:00 Central plus one bounded recovery if any source failed."""
    from . import secure_config
    utc = (now if now.tzinfo else now.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)
    local = utc.astimezone(ZoneInfo("America/Chicago"))
    if _disabled() or local.hour < 9:
        return {"ran": False, "reason": "disabled" if _disabled() else "before_window"}
    day, stamp = local.date().isoformat(), utc.isoformat()
    _serialize(db, 61382218)
    conn = secure_config.get_platform(db, _RESEARCH)
    cfg = (conn.config or {}) if conn else {}
    if conn and not conn.enabled:
        db.commit()
        return {"ran": False, "reason": "disabled"}
    retry = cfg.get("day") == day
    if cfg.get("day", "") > day or (retry and (not cfg.get("retry_at") or stamp < cfg["retry_at"])):
        db.commit()
        return {"ran": False, "reason": "already_checked"}
    previous = _saved(conn)["sources"] if retry else []
    retry_at = None if retry else (utc + timedelta(minutes=30)).isoformat()

    def save(snapshot):
        secure_config.upsert_platform(db, _RESEARCH, "Public program research", "System", {
            "day": day, "started_at": stamp, "retry_at": snapshot["retry_at"],
            "private_snapshot": json.dumps(snapshot, separators=(",", ":"))})

    # Commit the lease before DNS/HTTP. A process crash also gets one recovery.
    save(_snapshot("running", previous, stamp, retry_at))
    db.commit()  # upsert_platform refreshes its row, which opens a transaction
    if fetch is None:
        from .prospecting import PublicPages
        fetch = PublicPages(deadline=time.monotonic() + 24, allow_education=True)
    sources = _scan(fetch, stamp, previous)
    result = _snapshot("complete", sources, stamp)
    if result["failed"]:
        result["status"] = "partial" if result["failed"] < len(sources) else "unavailable"
        result["retry_at"] = retry_at
    _serialize(db, 61382218)
    current = secure_config.get_platform(db, _RESEARCH)
    if not current or not current.enabled or current.config.get("started_at") != stamp:
        db.rollback()
        return {"ran": True, "reason": "superseded"}
    save(result)
    return {"ran": True, "reason": result["status"], "checked": result["checked"],
            "matched": result["matched"], "failed": result["failed"]}
