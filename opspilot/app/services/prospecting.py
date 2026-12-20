"""Qualify public Texas small-business listings for staff review.

Places and Overpass are discovery sources. Neither a listing nor a public
contact link is permission to send. Unverified records stay outside the CRM.
"""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
from html.parser import HTMLParser
import ipaddress
import json
import re
import socket
from urllib import parse
from urllib import request as urlrequest
from urllib.parse import urlparse

from sqlalchemy.orm import Session

from ..models import CrmContact

MARKETS = {
    "austin": {"name": "Austin", "lat": 30.2672, "lng": -97.7431, "radius": 40000},
    "san_antonio": {"name": "San Antonio", "lat": 29.4241, "lng": -98.4936, "radius": 40000},
    "houston": {"name": "Houston", "lat": 29.7604, "lng": -95.3698, "radius": 50000},
    "sugar_land": {"name": "Sugar Land", "lat": 29.6197, "lng": -95.6349, "radius": 35000},
    # v1.88: widen the net across Texas so the tank never runs dry and the same
    # metro isn't hit every rotation.
    "new_braunfels": {"name": "New Braunfels", "lat": 29.7030, "lng": -98.1245, "radius": 30000},
    "the_woodlands": {"name": "The Woodlands", "lat": 30.1658, "lng": -95.4613, "radius": 30000},
    "round_rock": {"name": "Round Rock", "lat": 30.5083, "lng": -97.6789, "radius": 30000},
    "dallas": {"name": "Dallas", "lat": 32.7767, "lng": -96.7970, "radius": 45000},
    "fort_worth": {"name": "Fort Worth", "lat": 32.7555, "lng": -97.3308, "radius": 40000},
    "corpus_christi": {"name": "Corpus Christi", "lat": 27.8006, "lng": -97.3964, "radius": 35000},
    "waco": {"name": "Waco", "lat": 31.5493, "lng": -97.1467, "radius": 35000},
    "el_campo": {"name": "El Campo", "lat": 29.1966, "lng": -96.2697, "radius": 45000},
    # v1.172: widen across the whole state so the rotation reaches every Texas
    # metro before it ever repeats — the goal is every business in Texas.
    "dallas_plano": {"name": "Plano", "lat": 33.0198, "lng": -96.6989, "radius": 30000},
    "arlington": {"name": "Arlington", "lat": 32.7357, "lng": -97.1081, "radius": 30000},
    "denton": {"name": "Denton", "lat": 33.2148, "lng": -97.1331, "radius": 30000},
    "el_paso": {"name": "El Paso", "lat": 31.7619, "lng": -106.4850, "radius": 45000},
    "lubbock": {"name": "Lubbock", "lat": 33.5779, "lng": -101.8552, "radius": 40000},
    "amarillo": {"name": "Amarillo", "lat": 35.2220, "lng": -101.8313, "radius": 40000},
    "mcallen": {"name": "McAllen", "lat": 26.2034, "lng": -98.2300, "radius": 40000},
    "brownsville": {"name": "Brownsville", "lat": 25.9017, "lng": -97.4975, "radius": 35000},
    "laredo": {"name": "Laredo", "lat": 27.5306, "lng": -99.4803, "radius": 40000},
    "killeen": {"name": "Killeen", "lat": 31.1171, "lng": -97.7278, "radius": 35000},
    "college_station": {"name": "College Station", "lat": 30.6280, "lng": -96.3344, "radius": 35000},
    "tyler": {"name": "Tyler", "lat": 32.3513, "lng": -95.3011, "radius": 35000},
    "beaumont": {"name": "Beaumont", "lat": 30.0802, "lng": -94.1266, "radius": 35000},
    "midland": {"name": "Midland", "lat": 31.9973, "lng": -102.0779, "radius": 40000},
    "abilene": {"name": "Abilene", "lat": 32.4487, "lng": -99.7331, "radius": 35000},
}

# Industry → MSP-readiness boost (compliance/data-heavy verticals convert best).
INDUSTRIES = [
    {"query": "law firm", "industry": "Law Firms", "boost": 22},
    {"query": "medical office", "industry": "Medical Offices", "boost": 20},
    {"query": "dental office", "industry": "Dental Practices", "boost": 18},
    {"query": "accounting firm", "industry": "Accounting / CPA", "boost": 18},
    {"query": "financial advisor", "industry": "Financial Advisors", "boost": 17},
    {"query": "insurance agency", "industry": "Insurance", "boost": 15},
    {"query": "property management company", "industry": "Property Management", "boost": 15},
    {"query": "architecture firm", "industry": "Architecture", "boost": 14},
    {"query": "engineering firm", "industry": "Engineering", "boost": 14},
    {"query": "real estate agency", "industry": "Real Estate", "boost": 13},
    {"query": "marketing agency", "industry": "Marketing Agencies", "boost": 12},
    {"query": "manufacturing company", "industry": "Manufacturing", "boost": 11},
    {"query": "construction company", "industry": "Construction", "boost": 10},
    # v1.88: more MSP-ready verticals (compliance / data-heavy, book-of-business).
    {"query": "veterinary clinic", "industry": "Veterinary", "boost": 13},
    {"query": "chiropractor", "industry": "Chiropractic", "boost": 12},
    {"query": "optometrist", "industry": "Optometry", "boost": 13},
    {"query": "physical therapy", "industry": "Physical Therapy", "boost": 12},
    {"query": "title company", "industry": "Title / Escrow", "boost": 16},
    {"query": "credit union", "industry": "Credit Unions", "boost": 16},
]
_INDUSTRY_BY_QUERY = {i["query"]: i for i in INDUSTRIES}


class ProspectingError(Exception):
    pass


class PlacesClient:
    """Thin Google Places client (Text Search + Details)."""

    BASE = "https://maps.googleapis.com/maps/api/place"

    def __init__(self, api_key: str):
        self.api_key = (api_key or "").strip()
        if not self.api_key:
            raise ProspectingError("Google API key is not configured")

    def _get(self, path: str, params: dict) -> dict:
        params = {**params, "key": self.api_key}
        url = f"{self.BASE}/{path}?{parse.urlencode(params)}"
        try:
            with urlrequest.urlopen(url, timeout=30) as r:
                data = json.loads(r.read().decode())
        except Exception as e:  # noqa: BLE001
            raise ProspectingError(f"Google Places request failed: {e}")
        st = data.get("status")
        if st not in ("OK", "ZERO_RESULTS"):
            raise ProspectingError(f"Google Places error: {st} {data.get('error_message','')}".strip())
        return data

    def text_search(self, query: str, lat: float, lng: float, radius: int) -> list[dict]:
        data = self._get("textsearch/json", {
            "query": query, "location": f"{lat},{lng}", "radius": radius,
        })
        return data.get("results", [])

    def place_details(self, place_id: str) -> dict:
        data = self._get("details/json", {
            "place_id": place_id,
            "fields": "name,formatted_phone_number,website,formatted_address,business_status,rating,user_ratings_total",
        })
        return data.get("result", {})


# --------------------------------------------------------------------------- #
# Industry query -> OpenStreetMap tag selectors. Businesses are tagged in OSM
# under office=/amenity=/craft=/shop=; we cast a couple of nets per vertical.
OSM_SELECTORS: dict[str, list[str]] = {
    "law firm": ['["office"="lawyer"]'],
    "medical office": ['["amenity"="doctors"]', '["healthcare"="clinic"]'],
    "dental office": ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
    "accounting firm": ['["office"="accountant"]', '["office"="tax_advisor"]'],
    "financial advisor": ['["office"="financial"]', '["office"="financial_advisor"]'],
    "insurance agency": ['["office"="insurance"]'],
    "property management company": ['["office"="property_management"]',
                                    '["office"="estate_agent"]'],
    "architecture firm": ['["office"="architect"]'],
    "engineering firm": ['["office"="engineer"]', '["office"="engineering"]'],
    "real estate agency": ['["office"="estate_agent"]'],
    "marketing agency": ['["office"="advertising_agency"]', '["office"="it"]'],
    "manufacturing company": ['["office"="company"]', '["craft"="metal_construction"]'],
    "construction company": ['["craft"="builder"]', '["office"="construction_company"]'],
    "veterinary clinic": ['["amenity"="veterinary"]'],
    "chiropractor": ['["healthcare"="chiropractor"]', '["healthcare:speciality"="chiropractic"]'],
    "optometrist": ['["shop"="optician"]', '["healthcare"="optometrist"]'],
    "physical therapy": ['["healthcare"="physiotherapist"]'],
    "title company": ['["office"="company"]', '["office"="notary"]'],
    "credit union": ['["amenity"="bank"]'],
}


def _osm_clean_url(url: str | None) -> str | None:
    u = (url or "").strip()
    if not u:
        return None
    if not u.startswith(("http://", "https://")):
        u = "https://" + u
    return u


def _osm_address(tags: dict) -> str | None:
    """Assemble a human address from addr:* tags (best-effort)."""
    hn, street = tags.get("addr:housenumber"), tags.get("addr:street")
    line1 = " ".join(p for p in (hn, street) if p)
    city = tags.get("addr:city")
    st = tags.get("addr:state")
    pc = tags.get("addr:postcode")
    tail = " ".join(p for p in (st, pc) if p)
    parts = [p for p in (line1, city, tail) if p]
    return ", ".join(parts) or None


class OverpassClient:
    """Free OpenStreetMap business finder, PlacesClient-compatible (no key)."""

    ENDPOINT = "https://overpass-api.de/api/interpreter"

    def __init__(self, endpoint: str | None = None):
        self.endpoint = endpoint or self.ENDPOINT
        self._by_id: dict[str, dict] = {}

    def _post(self, query: str) -> dict:
        body = parse.urlencode({"data": query}).encode()
        req = urlrequest.Request(self.endpoint, data=body, headers={
            "User-Agent": "BVTech-Pulse/1.0 (+https://bvtech.org)",
            "Content-Type": "application/x-www-form-urlencoded"})
        try:
            with urlrequest.urlopen(req, timeout=15) as r:
                return json.loads(r.read().decode())
        except Exception as e:  # noqa: BLE001
            raise ProspectingError(f"Overpass request failed: {e}")

    def text_search(self, query: str, lat: float, lng: float, radius: int) -> list[dict]:
        selectors = OSM_SELECTORS.get(query)
        if not selectors:
            raise ProspectingError("Unsupported business industry")
        blocks = []
        for sel in selectors:
            for typ in ("node", "way"):
                blocks.append(f'{typ}{sel}(around:{int(radius)},{lat},{lng});')
        q = f"[out:json][timeout:12];({''.join(blocks)});out center tags 10;"
        data = self._post(q)
        results: list[dict] = []
        for el in data.get("elements", []):
            tags = el.get("tags") or {}
            name = (tags.get("name") or "").strip()
            if not name:
                continue
            website = _osm_clean_url(tags.get("website") or tags.get("contact:website")
                                     or tags.get("url"))
            if not website or any(tags.get(k) for k in (
                    "brand", "brand:wikidata", "operator:wikidata", "franchise",
                    "disused", "abandoned", "end_date")):
                continue
            if tags.get("addr:country", "US").upper() not in {"US", "USA"}:
                continue
            phone = tags.get("phone") or tags.get("contact:phone")
            addr = _osm_address(tags)
            pid = f"osm/{el.get('type')}/{el.get('id')}"
            self._by_id[pid] = {
                "website": website, "formatted_phone_number": phone,
                "formatted_address": addr, "employees": tags.get("employees"),
                "business_status": "OPERATIONAL",
            }
            results.append({"name": name, "place_id": pid,
                            "business_status": "OPERATIONAL",
                            "formatted_address": addr})
        return results

    def place_details(self, place_id: str) -> dict:
        return self._by_id.get(place_id, {})


# --------------------------------------------------------------------------- #
# Only an explicit mailbox on the listed company's own public site qualifies.
_ROLES = ("contact", "office", "hello", "info", "inquiries", "enquiries", "frontdesk", "reception")
_CONTACT_PATHS = ("", "/contact", "/contact-us")
_EXCLUDED_HOSTS = {
    "gmail.com", "outlook.com", "yahoo.com", "hotmail.com", "icloud.com",
    "live.com", "proton.me", "protonmail.com", "aol.com", "mail.com", "example.com",
    "example.org", "example.net", "godaddy.com", "sentry.io", "wixpress.com",
    "google.com", "facebook.com", "instagram.com", "linkedin.com", "linktr.ee",
    "weebly.com", "wordpress.com", "wixsite.com", "yelp.com", "square.site",
    "squarespace.com", "onmicrosoft.com", "business.site", "sites.google.com",
    "bvtech.org", "tx-plants.com", "jordanpolasek.com",
}


def _domain_of(url: str | None) -> str | None:
    if not url or re.search(r"[\s\\\x00-\x1f]", url):
        return None
    try:
        p = urlparse(url if "://" in url else "https://" + url)
        if p.scheme not in ("http", "https") or p.username is not None or p.port is not None:
            return None
        host = (p.hostname or "").lower().removeprefix("www.")
    except ValueError:
        return None
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z]{2,24}", host):
        return None
    if host in _EXCLUDED_HOSTS or host.startswith("xn--") or host.endswith(
            (".edu", ".gov", ".mil", ".local", ".internal", ".invalid", ".test", ".example")):
        return None
    return host


def _host_is_public(host: str) -> bool:
    """True only if every resolved IP is a normal public address (SSRF guard)."""
    try:
        infos = socket.getaddrinfo(host, None)
    except Exception:  # noqa: BLE001
        return False
    if not infos:
        return False
    for info in infos:
        try:
            addr = ipaddress.ip_address(info[4][0])
        except ValueError:
            return False
        if (not addr.is_global or addr.is_private or addr.is_loopback or addr.is_link_local
                or addr.is_reserved or addr.is_multicast or addr.is_unspecified):
            return False
    return True


class _NoRedirect(urlrequest.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        # Never follow a redirect, including a redirect into a private network.
        return None


def _fetch_text(url: str, timeout: int = 8, max_bytes: int = 350_000) -> str:
    host = _domain_of(url)
    if not host or not url.startswith("https://") or not _host_is_public(urlparse(url).hostname):
        return ""
    req = urlrequest.Request(url, headers={
        "User-Agent": "BVTech-Pulse/1.0 (+https://bvtech.org)",
        "Accept": "text/html,application/xhtml+xml"})
    try:
        with urlrequest.build_opener(_NoRedirect()).open(req, timeout=timeout) as response:
            if (response.geturl() != url or response.headers.get_content_type()
                    not in {"text/html", "application/xhtml+xml"}):
                return ""
            return response.read(max_bytes).decode("utf-8", errors="replace")
    except Exception:  # unavailable or redirecting sites require manual review
        return ""


_FETCH_PAGE = _fetch_text


def _pick_email(candidates, domain: str | None = None) -> str | None:
    host = _domain_of(domain)
    if not host:
        return None
    roles = set()
    for candidate in candidates:
        role, _, suffix = (candidate or "").strip().lower().partition("@")
        if role in _ROLES and suffix == host:
            roles.add(role)
    return next((f"{role}@{host}" for role in _ROLES if role in roles), None)


class _CompanyPage(HTMLParser):
    def __init__(self, domain):
        super().__init__()
        self.domain = domain
        self.roles = set()
        self.text = []
        self.ignored = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("style", "script", "template", "noscript"):
            self.ignored += 1
        if not self.ignored and tag == "a":
            href = (dict(attrs).get("href") or "").strip()
            if href.lower().startswith("mailto:"):
                email = _pick_email([href[7:].partition("?")[0]], self.domain)
                if email:
                    self.roles.add(email)

    def handle_endtag(self, tag):
        if tag in ("style", "script", "template", "noscript"):
            self.ignored = max(0, self.ignored - 1)

    def handle_data(self, data):
        if not self.ignored:
            self.text.append(data)


def _published_role(html_text, site_host):
    page = _CompanyPage(site_host)
    page.feed(html_text or "")
    return _pick_email(page.roles, site_host)


def enrich_email(website: str | None, fetch=_fetch_text) -> str | None:
    dom = _domain_of(website)
    if not dom:
        return None
    for path in _CONTACT_PATHS:
        role = _published_role(fetch("https://" + dom + path), dom)
        if role:
            return role
    return None


# Search terms and generic OSM categories alone are not evidence of business fit.
_VERTICAL = {
    "law firm": r"law|lawyers?|legal|attorneys?",
    "medical office": r"medical|physicians?|family medicine|pediatrics|primary care",
    "dental office": r"dental|dentists?|dentistry|orthodontics",
    "accounting firm": r"accountants?|accounting|cpas?|bookkeeping",
    "financial advisor": r"financial (?:advisors?|planning)|wealth management",
    "insurance agency": r"insurance",
    "property management company": r"property management",
    "architecture firm": r"architects?|architecture",
    "engineering firm": r"engineering|engineers?",
    "real estate agency": r"real estate|realty|realtors?",
    "marketing agency": r"marketing|advertising",
    "manufacturing company": r"manufacturing|fabrication",
    "construction company": r"construction|builders?|contracting",
    "veterinary clinic": r"veterinary|veterinarians?",
    "chiropractor": r"chiropractic|chiropractors?",
    "optometrist": r"optometry|optometrists?|eye care",
    "physical therapy": r"physical therapy|physiotherapy",
    "title company": r"title company|title services|escrow",
    # Keep the existing option for compatibility, but institutional matches are held.
    "credit union": r"credit union",
}
_INSTITUTION = re.compile(
    r"\b(?:hospital|health system|university|college|district|school|government|county|"
    r"city of|state of|federal|bank|credit union|foundation|nonprofit|church|charity|"
    r"global|international|national|nationwide|holdings|franchise|corporation|corp|"
    r"state farm|allstate|farmers insurance|edward jones|keller williams|h&r block|"
    r"aspen dental|comfort dental|bank of america|wells fargo|chase|deloitte|pwc|kpmg)\b", re.I)
_LARGE = re.compile(
    r"\b(?:our locations|find a location|multiple locations|nationwide|franchise\w*|"
    r"part of (?:the )?[\w ]{1,60}(?:group|network)|[2-9]\d* (?:offices|locations)|"
    r"\d{2,} (?:offices|locations)|(?:[5-9]\d|\d{3,})\+? (?:employees|staff|team members))\b", re.I)
_LOCAL = re.compile(r"\b(?:locally|independently|family)[ -]owned\b|\bsmall (?:firm|practice)\b", re.I)
_LEGAL_SUFFIX = re.compile(r"\b(?:llc|pllc|llp|lp|inc|pa|pc|company|co)\s*$")


def _company_key(name):
    clean = re.sub(r"[^a-z0-9]+", " ", (name or "").lower()).strip()
    return _LEGAL_SUFFIX.sub("", clean).strip()


def _keys(company, website, email, phone):
    digits = re.sub(r"\D", "", phone or "")[-10:]
    domain = _domain_of(website)
    mail_domain = (email or "").lower().partition("@")[2]
    return {("name", _company_key(company)), ("site", domain), ("site", mail_domain),
            ("phone", digits if len(digits) == 10 else None)} - {
                ("name", ""), ("site", None), ("site", ""), ("phone", None)}


def _size(details):
    value = details.get("employees")
    if value is None:
        return None
    if not re.fullmatch(r"\d{1,2}", str(value)) or not 1 <= int(value) < 50:
        return "excluded"
    return "listing reports 1–49 employees"


def score_prospect(place: dict, details: dict, boost: int = 0) -> int:
    """Rank only after the hard qualification gates. No popularity bonus."""
    return min(100, 55 + boost + (12 if _size(details) not in (None, "excluded") else 0)
               + (6 if details.get("formatted_phone_number") else 0)
               + (5 if details.get("listed_role_confirmed") else 0))


def _review(place, details, market, query, fetch):
    name = (place.get("name") or "").strip()
    address = details.get("formatted_address") or place.get("formatted_address") or ""
    city = re.escape(MARKETS[market]["name"])
    if not re.search(rf",\s*{city},\s*(?:TX|Texas)(?:\s+\d{{5}}(?:-\d{{4}})?)?"
                     r"(?:,\s*(?:USA|United States))?$", address, re.I):
        return "outside_market"
    if (any(row.get("business_status", "OPERATIONAL") != "OPERATIONAL" for row in (place, details))
            or not (place.get("business_status") or details.get("business_status"))):
        return "not_operational"
    if (not name or len(name) > 200 or len(address) > 300 or _INSTITUTION.search(name)
            or not re.search(r"\b(?:" + _VERTICAL[query] + r")\b", name, re.I)):
        return "industry_or_institution"
    reviews = str(place.get("user_ratings_total") or details.get("user_ratings_total") or 0)
    if not reviews.isdigit() or len(reviews) > 3 or int(reviews) >= 500 or _size(details) == "excluded":
        return "size_or_chain"
    website = details.get("website")
    host = _domain_of(website)
    if not host or urlparse(website).path.rstrip("/"):
        return "unverified_site"
    origin = "https://" + urlparse(website).hostname if "://" in website else "https://" + host
    # Do not retain listing emails unless independently published by the company.
    listing_role = _pick_email([details.get("email")], host)
    size = _size(details)
    for path in _CONTACT_PATHS:
        page = _CompanyPage(host)
        try:
            html = fetch(origin + path)
            if not html:
                if not path:
                    return "unverified_site"
                continue
            page.feed(html)
        except Exception:
            return "unverified_site"
        text = " ".join(" ".join(page.text).split())
        if _LARGE.search(text):
            return "size_or_chain"
        if not size and _LOCAL.search(text):
            size = "site describes local/independent ownership or small practice; headcount unverified"
        if not size:
            return "size_unverified"
        email = _pick_email(page.roles, host)
        if email:
            return dict(email=email, mailbox_url=origin + path, website=origin, address=address,
                        size_evidence=size, listed_role_confirmed=(email == listing_role))
    return "no_published_role"


def run(db: Session, client, market: str, industry_query: str, max_results: int = 20,
        user_id: int | None = None, *, fetch=None) -> dict:
    """Existing portal path. A public listing creates a review record only."""
    mk = MARKETS.get(market)
    meta = _INDUSTRY_BY_QUERY.get(industry_query)
    if not mk or not meta:
        raise ProspectingError("Choose a supported Texas market and business industry")
    results = client.text_search(industry_query, mk["lat"], mk["lng"], mk["radius"])
    # Compare exact normalized keys statewide, including existing suppressed rows.
    seen = set()
    for row in db.query(CrmContact.company, CrmContact.website, CrmContact.email,
                        CrmContact.phone).yield_per(500):
        seen.update(_keys(*row))
    rejected, pending = Counter(), []
    for place in results[:max(0, min(max_results, 60))]:
        pid = place.get("place_id") or ""
        name = (place.get("name") or "").strip()
        if not re.fullmatch(r"(?:osm/(?:node|way)/\d+|[\w-]{1,220})", pid):
            rejected["missing_listing_id"] += 1
            continue
        if ("name", _company_key(name)) in seen:
            rejected["existing"] += 1
            continue
        try:
            details = client.place_details(pid) or {}
        except ProspectingError:
            rejected["no_details"] += 1
            continue
        phone = details.get("formatted_phone_number") or ""
        keys = _keys(name, details.get("website"), None, phone)
        if keys & seen:
            rejected["existing"] += 1
            continue
        result = _review(place, details, market, industry_query, fetch or _FETCH_PAGE)
        if isinstance(result, str):
            rejected[result] += 1
            continue
        score = score_prospect(place, {**details, **result}, meta["boost"])
        notes = {
            "listing_provider": "OpenStreetMap" if pid.startswith("osm/") else "Google Places",
            "listing_id": pid, "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "mailbox_url": result["mailbox_url"], "size_evidence": result["size_evidence"],
            "reasons": [f"{mk['name']}, TX address", f"{meta['industry']} name match",
                        "Published first-party role mailbox", "Requires owner approval"],
        }
        pending.append((score, keys, CrmContact(
            company=name, name=name, email=result["email"], website=result["website"],
            address=result["address"], phone=phone if len(phone) <= 50 else None,
            source="scrape", status="review", score=score, market=market,
            tags=[meta["industry"]], notes=json.dumps(notes, ensure_ascii=False),
            owner_user_id=user_id)))
    samples, created = [], 0
    for score, keys, contact in sorted(pending, key=lambda item: -item[0]):
        if seen & keys:
            rejected["existing"] += 1
            continue
        seen.update(keys)
        db.add(contact)
        created += 1
        if len(samples) < 10:
            samples.append({"name": contact.company, "score": score, "phone": contact.phone})
    db.commit()
    return {"market": market, "industry": meta["industry"], "found": len(results),
            "created": created, "emailable": 0, "review": created,
            "skipped_existing": rejected["existing"], "rejected": dict(rejected), "samples": samples}


def _reserve_day(db, today):
    """Serialize scheduler workers, then persist the date BEFORE any network I/O."""
    from sqlalchemy import text
    from . import secure_config
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(61382217)"))
    elif db.get_bind().dialect.name == "sqlite":
        db.execute(text("UPDATE integration_connections SET id=id WHERE 0"))
    else:
        return None
    provider = "prospect_review"
    row = secure_config.get_platform(db, provider)
    current = (row.config if row else None) or {}
    if (row and not row.enabled) or current.get("day", "") >= today:
        db.commit()
        return None
    index = int(current.get("cycle", 0))
    secure_config.upsert_platform(db, provider, "Texas business review", "Growth",
                                  {"day": today, "cycle": index + 1})
    return index


def discover_daily(db: Session, now: datetime) -> dict:
    """One bounded public-directory review after 08:00 Central, independent of mail."""
    import os
    import time
    from zoneinfo import ZoneInfo
    if os.getenv("PULSE_PROSPECT", "").strip().lower() in {"off", "0", "false"}:
        return {"ran": False, "reason": "disabled"}
    local = (now if now.tzinfo else now.replace(tzinfo=timezone.utc)).astimezone(
        ZoneInfo("America/Chicago"))
    if local.hour < 8:
        return {"ran": False, "reason": "before_window"}
    cycle = _reserve_day(db, local.date().isoformat())
    if cycle is None:
        return {"ran": False, "reason": "already_reserved_or_disabled"}
    markets = list(MARKETS)
    industries = [i["query"] for i in INDUSTRIES if i["query"] != "credit union"]
    market = markets[cycle % len(markets)]
    query = industries[(cycle + cycle // len(markets)) % len(industries)]
    deadline = time.monotonic() + 45

    def bounded_fetch(url):
        remaining = deadline - time.monotonic()
        if remaining < 1:
            return ""
        return _FETCH_PAGE(url, timeout=min(5, int(remaining)))

    try:
        outcome = run(db, OverpassClient(), market, query, max_results=10, fetch=bounded_fetch)
    except Exception:
        db.rollback()
        return {"ran": True, "reason": "discovery_failed", "market": market, "industry": query}
    outcome.pop("samples", None)
    return {"ran": True, "reason": "review_complete", **outcome}
