"""Bounded public research. No mail, CRM writes, permission creation or private profiles.

A map pin represents a city, never an individual's location. A public intake
address is a channel for the specified request only, not subscription consent.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from itertools import zip_longest
import json
import os
import re
import time
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo

import httpx

from ..models import CrmContact
from . import civic_observers as civic, deliverability, email_guard, outreach_guard as guard
from . import prospecting, secure_config, suppression

PROVIDER = "observer_research"
_FIELD = "private_research"
_LOCK = 61382223
_CT = ZoneInfo("America/Chicago")
_DAY = timedelta(days=1)
_MAX_ROWS = 750
_BATCH = 16
INTAKE_ROLES = frozenset({
    "courtwatch", "courtobservers", "observers", "trialwatch", "trialobservers", "monitoring",
    "intake", "requests", "programs", "office", "contact", "info", "outreach", "community",
})

# City centers only. No street address, personal name, individual religious
# affiliation, directory-listed email or point coordinates enter the snapshot.
_CITIES = {"Seguin": (29.569, -97.965), "New Braunfels": (29.703, -98.125),
           "San Antonio": (29.424, -98.494), "San Marcos": (29.883, -97.942),
           "Austin": (30.267, -97.743), "Schertz": (29.553, -98.269),
           "Cibolo": (29.562, -98.227), "Marion": (29.572, -98.140)}
_MINISTRY, _CIVIC, _JUSTICE = "Community ministry", "Civic services", "Justice programs"
# One public partner directory per category per day. These pages supply
# institutional links only. They cannot themselves supply a qualifying inbox.
_DIRECTORIES = {
    _CIVIC: ("https://uwcgtx.org/how-we-help/", "https://www.emanuelslutheranchurch.com/partners"),
    _MINISTRY: ("https://uusat.org/social-justice/",
                "https://www.trinitychurchofaustin.org/partner-groups/"),
    _JUSTICE: ("https://texaslawhelp.org/directory/legal-resource/proyecto-de-derechos-civiles-de-texas",
               "https://texaslawhelp.org/directory/texas-appleseed"),
}
# Organization-level fallback and cross-reference for directory links
# displaying just a URL. Never treat any of these as an invitation.
_PROGRAMS = (
    ("St. Andrew’s Episcopal Church", "https://www.standrewseguin.org/outreach/", "Seguin", _MINISTRY),
    ("Texas Civil Rights Project", "https://txcivilrights.org/", "Austin", _JUSTICE),
    ("Austin Justice Coalition", "https://austinjustice.org/justice-access-support-initiative/", "Austin", _JUSTICE),
    ("Emanuel’s Lutheran Church", "https://www.emanuelslutheranchurch.com/", "Seguin", _MINISTRY),
    ("Texas Appleseed", "https://www.texasappleseed.org/", "Austin", _JUSTICE),
    ("Interfaith San Antonio Alliance", "https://www.interfaithsaa.org/", "San Antonio", _MINISTRY),
    ("VOCES Network", "https://www.vocesnetwork.org/get-involved", "San Antonio", _JUSTICE),
    ("First Unitarian Universalist Church San Antonio", "https://uusat.org/", "San Antonio", _MINISTRY),
    ("Christian Cupboard of Seguin", "https://www.christiancupboardofseguin.org/", "Seguin", _CIVIC),
    ("United Way of Comal and Guadalupe Counties", "https://uwcgtx.org/", "New Braunfels", _CIVIC),
)
_ORG = re.compile(r"\b(?:church|congregation|ministry|ministries|interfaith|association|coalition|"
                  r"foundation|center|justice|civil rights|court ?watch|court observers?|coalition|"
                  r"community services|alliance|network|society|university|volunteers|institute|"
                  r"league|community outreach|united way|christian cupboard|texas appleseed)\b", re.I)
_EXCLUDE = re.compile(r"\b(?:government|police|sheriff|city of|state of|judge|judicial|judiciary|"
                      r"marshal|constable|prosecutor|district|court house|courthouse|county court|"
                      r"law firm|lawyers?|attorneys?|clerk|public defender|department|municipal|"
                      r"pastor|reverend|rev|dr|mr|mrs|professor|personal|juror|witness|defendant|"
                      r"individual|staff|chairperson|founder|owner|minister|priest|director|contact|"
                      r"children|youth|family court|child advocacy|victim|casa|jail|prison)\b", re.I)
_ALLOWED_PATH = re.compile(
    r"(?:/(?:about|contact|programs?|social-justice|outreach|get-involved|community|legal|"
    r"justice-access-support-initiative|ministries|community-outreach|services|justice|"
    r"court-?watch|trial-?watch|(?:court|trial)-(?:monitoring|observation|observers)|"
    r"intake|request(?:-an?-observer)?)){0,3}/?", re.I)
_REQUEST = re.compile(
    r"\b(?:(?:we (?:currently )?(?:welcome|accept|are accepting)|submit|send) (?:your )?"
    r"requests? (?:for|to) |(?:to |you can )?request (?:an? |our )?)"
    r"(?:(?:independent|neutral|impartial|public|criminal|jury|courtroom) ){0,5}"
    r"(?:(?:trial|court|courtroom) (?:watchers?|observers?|observation|monitoring|monitors?)"
    r"|(?:observe|monitor) (?:a |your )?(?:public |criminal |jury ){0,3}trials?)\b", re.I)
_AREA = re.compile(r"\b(?:guadalupe county(?:,? (?:tx|texas))?|seg[uü]in,? (?:tx|texas)|"
                   r"throughout texas|across (?:all of )?texas|all texas counties|"
                   r"statewide in texas|all 254 texas counties)\b", re.I)
# A generic inbox in a neighboring sentence may be for a different purpose.
# Every word between the request and the address must have an expected role.
_SCOPE = (r"(?: (?:for|of|to observe) (?:public |criminal |jury ){0,3}trials?)?"
          r" (?:(?:in|for|serving) )?" + _AREA.pattern)
_DIRECTION = (r"(?:please )?(?:e-?mail|by e-?mailing|write to|contact|send (?:your )?requests? to)"
              r"(?: us| our (?:team|program|office)| (?:your )?requests? to)?(?: at)?[\s:,-]*")
_BRIDGE = re.compile(_SCOPE + r"(?:[.,:!]? " + _DIRECTION + r"| (?:at|to|via e-?mail at) )", re.I)
_EMAIL_FIRST = re.compile(_SCOPE + r"[.!]?", re.I)
_NEGATIVE = re.compile(
    r"\b(?:not|no longer|closed|suspended|unavailable|cannot|paused|cancelled|limited to|"
    r"only|denied|past requests|do not|don't|no requests|no solicitations|new mexico|"
    r"expires?|deadline|previously|archived|family law|civil trials?|criminal defense|"
    r"former|hypothetical|examples?|elsewhere|new mexico|nm|workshops?|other inquiries|"
    r"other reasons|other questions|general inquiries|staff vacancies|membership|"
    r"register to volunteer|training|recruiting|donations?|press inquiries|media requests|"
    r"endorse|advocate for|support (?:a |the )?(?:defendant|prosecution)|contact (?:a |the )?"
    r"(?:court|judge|prosecutor|witness)|20[0-9]{2})\b", re.I)
_EMAIL = re.compile(r"(?<![\w.+-])[a-z0-9.%_+-]+@[a-z0-9.-]+\.[a-z]{2,}\b", re.I)
_EXCLUDED_DOMAINS = {"aclutx.org", "wordpress.org", "youtube.com", "x.com", "twitter.com",
                     "dropbox.com", "bsky.app", "instagram.com", "tiktok.com", "facebook.org"}


def _utc(dt):
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def _disabled():
    return any(os.getenv(key, "").strip().lower() in {"0", "off", "false", "no"}
               for key in ("PULSE_OBSERVER_DISCOVERY", "PULSE_OBSERVER_RESEARCH"))


def _domain(url):
    return prospecting._domain_of(url, allow_education=True)


def _clean_url(url):
    if not isinstance(url, str) or len(url) > 240 or "?" in url or "#" in url:
        return None
    url = re.sub("^http://", "https://", url, flags=re.I)
    domain = _domain(url)
    if (not domain or not url.startswith("https://") or not civic._allowed_domain(domain)
            or domain in _EXCLUDED_DOMAINS or domain in email_guard.ALLOW
            or email_guard.is_disposable(domain)
            or not domain.endswith((".org", ".edu", ".net", ".church", ".com"))
            or re.search("courthouse|sheriff|judiciary|police|courtsof|districtcourt", domain)):
        return None
    parts = urlsplit(url)
    if not _ALLOWED_PATH.fullmatch(parts.path):
        return None
    return "https://" + parts.hostname + (parts.path or "/")


def _key(name):
    return re.sub(r"[^a-z0-9]", "", name.casefold())


def _institution(name):
    return bool(isinstance(name, str) and 5 <= len(name) <= 110 and _ORG.search(name)
                and not _EXCLUDE.search(name) and re.fullmatch(r"[\w .,&'’()–-]+", name)
                and not re.search(r"\d{3,}", name))


class _Page(HTMLParser):
    """Keep visible paragraph boundaries. Never associate a footer inbox with a request."""
    def __init__(self, html):
        super().__init__()
        self.ignored, self.words, self.blocks, self.links, self.brand = [], [], [], [], []
        self.anchor = None
        self.feed(html)
        self.close()
        self._flush()

    def _flush(self, title=False):
        words = " ".join(" ".join(self.words).split())
        self.words = []
        if words:
            (self.brand if title else self.blocks).append(words)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if (tag in {"script", "template", "form", "noscript", "blockquote", "style", "svg",
                    "aside", "footer", "iframe", "code", "pre", "address"} or
                "hidden" in a or a.get("aria-hidden") == "true" or
                re.search(r"display\s*:\s*none|visibility\s*:\s*hidden", a.get("style") or "", re.I)
                or (self.ignored and self.ignored[-1] == tag)):
            if tag not in prospecting._CompanyPage._VOID:
                self.ignored.append(tag)
            return
        if self.ignored:
            return
        if tag in {"title", "h1", "h2", "p", "li", "div", "section", "article", "nav", "header"}:
            self._flush()
        if tag == "meta" and a.get("property") == "og:site_name":
            self.brand.append(a.get("content") or "")
        if tag == "a":
            self.anchor = ((a.get("href") or "").strip(), len(self.words))

    def handle_data(self, data):
        if not self.ignored:
            self.words.append(data)

    def handle_endtag(self, tag):
        if self.ignored:
            if tag == self.ignored[-1]:
                self.ignored.pop()
            return
        if tag == "a" and self.anchor:
            href, start = self.anchor
            self.anchor = None
            label = " ".join(self.words[start:]).strip()
            if href.lower().startswith("mailto:"):
                address = href[7:]
                if not _EMAIL.fullmatch(address) or ("@" in label and label.lower() != address.lower()):
                    self.words.append("invalid-mailto@invalid.invalid")
                elif "@" not in label:
                    self.words.append(address)
            elif len(href) <= 240:
                self.links.append((href, label))
        if tag in {"title", "h1", "h2", "p", "li", "div", "section", "article", "nav", "header"}:
            self._flush(tag in {"title", "h1"})


def _intake(page, name, url):
    """High precision. Positive, current, local, direct and neutral in one paragraph."""
    domain = _domain(url)
    brands = {_key(s) for brand in page.brand for s in re.split(r"[|•:–—]|\s+-\s+", brand)}
    if not _institution(name) or _key(name) not in brands:
        return None, "The organization’s identity could not be confirmed on this page."
    if any(_EXCLUDE.search(t) for t in page.brand):
        return None, "This institution is outside the research scope."
    if not any(civic._TOPIC.search(t) or _REQUEST.search(t) for t in page.blocks):
        return None, "No public trial observation program found on the pages checked."
    if any(re.search(r"\b(?:no longer|not (?:currently )?accepting|closed to|cannot accept|"
                     r"requests? (?:are )?(?:paused|closed|suspended)|no solicitations)\b", s, re.I)
           for s in page.blocks):
        return None, "The page restricts incoming requests."
    found = set()
    for block in page.blocks:
        if len(block) > 650 or civic._WRONG_SCOPE.search(block) or _NEGATIVE.search(block):
            continue
        if not (_AREA.search(block) and re.search(r"\btrials?\b", block, re.I)):
            continue
        invitation = _REQUEST.search(block)
        emails = set(_EMAIL.findall(block.lower()))
        if (not invitation or len(emails) != 1 or
                not re.search(r"\b(?:neutral|independent|impartial)\b", invitation.group(), re.I)):
            continue
        email = emails.pop()
        local, _, host = email.partition("@")
        if local not in INTAKE_ROLES or host != domain or not email_guard.check(email)[0]:
            continue
        # A nearby generic email address, separate campaign or volunteer signup
        # is insufficient. Require an explicit email direction for this request.
        where = block.lower().index(email)
        if where >= invitation.end():
            bridge = block[invitation.end():where]
            direct = (not invitation.start() and _BRIDGE.fullmatch(bridge)
                      and block[where+len(email):].strip() in {"", ".", "!"})
        else:
            bridge = block[where+len(email):invitation.start()]
            direct = (re.fullmatch(_DIRECTION, block[:where], re.I)
                      and re.fullmatch(r"\s*(?:to|and)?\s*", bridge, re.I)
                      and _EMAIL_FIRST.fullmatch(block[invitation.end():]))
        if direct:
            found.add(email)
    if len(found) == 1:
        return found.pop(), "Official page invites requests for independent trial observation covering Guadalupe County."
    return None, "No explicit local trial observation invitation with one matching intake inbox."


def _request_osm(city, deadline):
    """Single small region query to a fixed public API. No result controls the endpoint."""
    lat, lng = _CITIES[city]
    query = ('[out:json][timeout:8];(' + ''.join(
        f'nwr{selector}["name"][~"^(website|contact:website)$"~"."](around:18000,{lat},{lng});'
        for selector in ('["office"~"^(ngo|association|charity|foundation)$"]',
                         '["amenity"~"^(community_centre|place_of_worship|university)$"]')) +
        ');out tags 120;')
    budget = min(10, deadline - time.monotonic())
    if budget <= 0:
        raise TimeoutError()
    with httpx.stream("POST", "https://overpass-api.de/api/interpreter", data={"data": query},
                      headers={"User-Agent": "BVTech-Pulse/2.0 (+https://bvtech.org)",
                               "Accept-Encoding": "identity"}, follow_redirects=False,
                      trust_env=False, timeout=budget) as response:
        if response.status_code != 200 or response.headers.get("Content-Encoding"):
            raise ValueError("Map source unavailable.")
        body = bytearray()
        for chunk in response.iter_raw():
            body.extend(chunk)
            if len(body) > 850_000 or time.monotonic() >= deadline:
                raise TimeoutError()
    data = json.loads(body)
    if data.get("remark") or not isinstance(data.get("elements"), list):
        raise ValueError("Partial directory response.")
    return data["elements"][:120]


def _osm_rows(elements):
    for item in elements:
        tags = item.get("tags") if isinstance(item, dict) else None
        if not isinstance(tags, dict) or not all(isinstance(v, str) for v in tags.values()):
            continue
        city, name = tags.get("addr:city"), tags.get("name")
        if (city not in _CITIES or not _institution(name)
                or tags.get("addr:state", "TX").upper() not in {"TEXAS", "TX"}
                or tags.get("addr:country", "US").upper() not in {"US", "USA"}
                or tags.get("access") in {"private", "no"}
                or tags.get("operator:type") in {"government", "public", "private"}
                or any(tags.get(k) for k in ("abandoned", "disused", "end_date"))):
            continue
        if (tags.get("office") not in {"ngo", "association", "charity", "foundation"}
                and tags.get("amenity") not in {"place_of_worship", "community_centre", "university"}):
            continue
        url = _clean_url(tags.get("website") or tags.get("contact:website"))
        if url:
            category = (_MINISTRY if tags.get("amenity") == "place_of_worship" else
                        _JUSTICE if re.search(r"justice|court|civil rights", name, re.I) else _CIVIC)
            yield (name, url, city, category)


def _partners(page, directory, category):
    known = {_domain(link): (name, city, sub) for name, link, city, sub in _PROGRAMS}
    for href, label in page.links:
        url = _clean_url(href)
        if not url or _domain(url) == _domain(directory):
            continue
        if _domain(url) in known:
            name, city, sub = known[_domain(url)]
            yield (name, url, city, sub)
        elif _institution(label):
            # Only use a city explicitly identified in this organization's name.
            city = next((c for c in _CITIES if re.search(r"\b"+c+r"\b", label, re.I)), None)
            if city:
                yield (label, url, city, category)


def _cycle(values, n):
    values = list(values)
    if not values:
        return []
    offset = n % len(values)
    return values[offset:] + values[:offset]


def _candidates(fetch, prior, cycle, deadline):
    city = _cycle(_CITIES, cycle)[0]
    feeds, groups = [], []
    try:
        listings = list(_osm_rows(_request_osm(city, deadline)))
        feeds.append({"source": "OpenStreetMap", "city": city, "ok": True, "found": len(listings)})
        groups.extend(_cycle((r for r in listings if r[3] == k), cycle // len(_CITIES) * 3)
                      for k in (_JUSTICE, _MINISTRY, _CIVIC))
    except Exception:
        feeds.append({"source": "OpenStreetMap", "city": city, "ok": False, "found": 0})
    for category, directories in _DIRECTORIES.items():
        url = _cycle(directories, cycle)[0]
        try:
            html = fetch(url, timeout=4, max_bytes=750_000) if time.monotonic() < deadline else ""
            page = _Page(html)
            group = list(_partners(page, url, category))
            groups.append(_cycle(group, cycle))
            feeds.append({"source": url, "ok": bool(page.links), "found": len(group)})
        except Exception:
            feeds.append({"source": url, "ok": False, "found": 0})
    groups.append(_cycle(_PROGRAMS, cycle * 3)[:4])
    refresh = [(r["organization"], r["source_url"], r["city"], r["category"])
               for r in prior if r["status"] == "intake"]
    stream = _cycle(refresh, cycle * 3)[:3]
    stream.extend(item for turn in zip_longest(*groups) for item in turn if item)
    visited = {_domain(r["source_url"]): r["checked_at"] for r in prior if r["status"] != "intake"}
    # New or least recently checked institutions first. Do not spend the entire
    # day on the first city, first denomination or a single directory.
    stream.sort(key=lambda item: visited.get(_domain(item[1]), ""))
    return stream, feeds


def _inspect(seed, fetch, now, deadline):
    name, start, city, category = seed
    lat, lng = _CITIES[city]
    row = dict(organization=name, source_url=start, status="unavailable", city=city,
               lat=lat, lng=lng, category=category, checked_at=now.isoformat(),
               expires_at=(now + _DAY).isoformat(), evidence="The organization page could not be verified.")
    urls = [start]
    for url in urls:
        if time.monotonic() >= deadline:
            break
        try:
            html = fetch(url, timeout=4, max_bytes=550_000)
            if not html:
                continue
            page = _Page(html)
            email, reason = _intake(page, name, url)
        except Exception:
            continue
        if email:
            if deadline - time.monotonic() < 5 or not deliverability.is_sendable(email)[0]:
                row.update(source_url=url, status="held", evidence="The mail domain could not be verified.")
            else:
                row.update(source_url=url, status="intake", evidence=reason, email=email)
            return row
        row.update(status="no_intake", evidence=reason, source_url=url)
        if url == start:
            links = []
            for href, _ in page.links:
                target = _clean_url(urljoin(start, href))
                if (target and target != start and urlsplit(target).netloc == urlsplit(start).netloc
                        and re.search(r"court|trial|observ|monitor|justice|program|outreach|ministries",
                                      urlsplit(target).path, re.I)):
                    links.append(target)
            links.sort(key=lambda link: not bool(re.search("court|trial|monitor|observ", link)))
            urls.extend(list(dict.fromkeys(links))[:2])
    return row


def _filter(db, rows, now):
    """Evaluate holds on every read and on save. Never show stale mailboxes."""
    eligible = [r for r in rows if r.get("status") == "intake"]
    blocked_domains = set()
    blocked_names = set()
    if eligible:
        from . import observer_board
        exclusions = observer_board.exclusions(db)
        state = guard._read(db)
        history = civic._history(db)
        held = guard.holds(db)
        blocked_domains.update(civic._organization_domain(suppression.normalize(e["email"]).partition("@")[2])
                               for e in suppression.all_entries(db))
        for address, company in db.query(CrmContact.email, CrmContact.company):
            if address:
                blocked_domains.add(civic._organization_domain(suppression.normalize(address).partition("@")[2]))
            if company:
                blocked_names.add(_key(company))
        for item in civic._records(secure_config.get_platform(db, civic.PROVIDER)):
            blocked_domains.add(civic._organization_domain(civic._address(item).partition("@")[2]))
            if isinstance(item, dict):
                blocked_names.add(_key(item.get("organization") or ""))
    output = []
    for original in rows:
        row = dict(original)
        if not (datetime.fromisoformat(row["checked_at"]) <= now < datetime.fromisoformat(row["expires_at"])):
            row.update(status="expired", evidence="Previous research expired. A fresh review is required.")
        elif row["status"] == "intake":
            addr = row["email"]
            domain = _domain(row["source_url"])
            if (not domain or not _clean_url(row["source_url"]) or not _institution(row["organization"])
                    or addr.partition("@")[2] != domain or addr.partition("@")[0] not in INTAKE_ROLES
                    or observer_board._org_key(row) in exclusions
                    or guard.fingerprint(addr) in held or domain in blocked_domains or history(domain)
                    or _key(row["organization"]) in blocked_names
                    or any(guard.fingerprint(role + "@" + domain) in state["prior"] for role in INTAKE_ROLES)):
                row.update(status="held", evidence="An existing record, prior contact or exclusion applies.")
        if row["status"] != "intake":
            row.pop("email", None)
        output.append(row)
    return output


def _saved(conn):
    if not conn or not conn.config or _FIELD not in conn.config:
        return {"status": "pending", "sources": [], "feeds": [], "checked_at": None, "retry_at": None}
    if not str(conn.config[_FIELD]).startswith("enc::"):
        raise ValueError("Invalid storage.")
    return json.loads(secure_config.get_secret(conn.config, _FIELD))


def _view(data, rows):
    return dict(data, sources=rows, matched=sum(r["status"] == "intake" for r in rows),
                checked=sum(r["status"] != "expired" for r in rows),
                failed=sum(r["status"] == "unavailable" for r in rows),
                expired=sum(r["status"] == "expired" for r in rows))


def snapshot(db, now=None):
    """Owner display only. No DNS, web requests, sending, or changes."""
    try:
        conn = secure_config.get_platform(db, PROVIDER)
        if _disabled() or (conn and not conn.enabled):
            return _view(dict(_saved(None), status="disabled"), [])
        data = _saved(conn)
        return _view(data, _filter(db, data["sources"], _utc(now or guard._now())))
    except Exception:
        return _view(dict(_saved(None), status="unavailable"), [])


def recheck(db, row, now, *, fetch=None):
    """Confirm a current, stored source without trusting any URL supplied by a client."""
    try:
        now = _utc(now)
        if not row or row.get("status") != "intake":
            return False
        current = snapshot(db, now)
        keys = ("organization", "email", "source_url", "checked_at", "expires_at")
        if (current["status"] not in {"complete", "partial"}
                or not any(r["status"] == "intake" and all(r[k] == row[k] for k in keys)
                           for r in current["sources"])):
            return False
        if guard._readiness(guard._read(db), guard._mailbox(db), now):
            return False
        fetch = fetch or prospecting.PublicPages(deadline=time.monotonic()+6, allow_education=True)
        page = _Page(fetch(row["source_url"], timeout=5, max_bytes=550_000))
        email, _ = _intake(page, row["organization"], row["source_url"])
        if email != row["email"] or not deliverability.is_sendable(email)[0]:
            return False
        return _filter(db, [row], now)[0]["status"] == "intake"
    except Exception:
        return False


def discover_daily(db, now, *, fetch=None):
    """One 45-second rotation from 09:00 Central. One delayed retry after an outage."""
    now = _utc(now)
    local = now.astimezone(_CT)
    if _disabled() or local.hour < 9:
        return {"ran": False, "reason": "disabled" if _disabled() else "before_window"}
    stamp, day = now.isoformat(), local.date().isoformat()
    civic._serialize(db, _LOCK)
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config or {}) if conn else {}
    prior = _saved(conn)
    retry = cfg.get("day") == day
    if (conn and not conn.enabled) or cfg.get("day", "") > day or (
            retry and (not prior.get("retry_at") or stamp < prior["retry_at"])):
        db.commit()
        return {"ran": False, "reason": "already_checked_or_disabled"}
    cycle = int(cfg.get("cycle", 0)) - int(retry)
    retry_at = None if retry else (now + timedelta(minutes=45)).isoformat()

    def save(data):
        secure_config.upsert_platform(db, PROVIDER, "Institutional research", "System", {
            "day": day, "cycle": cycle + 1, "started_at": stamp,
            _FIELD: json.dumps(data, separators=(",", ":"))})

    save(dict(prior, status="running", retry_at=retry_at))
    db.commit()
    deadline = time.monotonic() + 45
    fetch = fetch or prospecting.PublicPages(deadline=deadline, allow_education=True)
    candidates, feeds = _candidates(fetch, prior["sources"], cycle, deadline)
    results, names, domains = [], set(), set()
    first_seen = {_domain(r["source_url"]):r.get("first_seen") or r["checked_at"] for r in prior["sources"]}
    for seed in candidates:
        if len(results) >= _BATCH or time.monotonic() >= deadline:
            break
        name, url, city, category = seed
        domain = _domain(url)
        if (not _clean_url(url) or not _institution(name) or domain in domains
                or _key(name) in names or city not in _CITIES):
            continue
        domains.add(domain)
        names.add(_key(name))
        results.append(dict(_inspect(seed, fetch, now, deadline), first_seen=first_seen.get(domain, stamp)))
    fresh = len(results)
    results.extend(r for r in prior["sources"] if _domain(r["source_url"]) not in domains
                   and _key(r["organization"]) not in names)
    civic._serialize(db, _LOCK)
    current = secure_config.get_platform(db, PROVIDER)
    if _disabled() or not current or not current.enabled or current.config.get("started_at") != stamp:
        db.rollback()
        return {"ran": True, "reason": "superseded"}
    rows = _filter(db, results[:_MAX_ROWS], now)
    successful = sum(r["status"] != "unavailable" for r in rows[:fresh])
    status = ("unavailable" if not successful else
              "partial" if successful < fresh or not all(f["ok"] for f in feeds) else "complete")
    data = _view({"status": status, "feeds": feeds, "checked_at": stamp, "evaluated": fresh,
                  "retry_at": None if successful else retry_at}, rows)
    save(data)
    return {"ran": True, "reason": status, **{k: data[k] for k in ("matched", "checked", "failed")}}
