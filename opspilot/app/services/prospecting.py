"""Qualify public Texas small-business listings.

Places and Overpass are discovery sources. Neither a listing nor a public
contact link is permission to send. Only scheduled intake can separately
verify an explicit invitation on the business's own site.
"""
from __future__ import annotations

from collections import Counter
from datetime import date, datetime, timedelta, timezone
import http.client
from html.parser import HTMLParser
import ipaddress
import json
import re
import socket
import ssl
import time
import unicodedata
import zlib
from urllib.robotparser import RobotFileParser
from urllib.error import HTTPError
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
    # Retain historical markets for CRM lookups and manual research.
    "new_braunfels": {"name": "New Braunfels", "lat": 29.7030, "lng": -98.1245, "radius": 30000},
    "the_woodlands": {"name": "The Woodlands", "lat": 30.1658, "lng": -95.4613, "radius": 30000},
    "round_rock": {"name": "Round Rock", "lat": 30.5083, "lng": -97.6789, "radius": 30000},
    "dallas": {"name": "Dallas", "lat": 32.7767, "lng": -96.7970, "radius": 45000},
    "fort_worth": {"name": "Fort Worth", "lat": 32.7555, "lng": -97.3308, "radius": 40000},
    "corpus_christi": {"name": "Corpus Christi", "lat": 27.8006, "lng": -97.3964, "radius": 35000},
    "waco": {"name": "Waco", "lat": 31.5493, "lng": -97.1467, "radius": 35000},
    "el_campo": {"name": "El Campo", "lat": 29.1966, "lng": -96.2697, "radius": 45000},
    "richmond": {"name": "Richmond", "lat": 29.5822, "lng": -95.7608, "radius": 20000},
    "rosenberg": {"name": "Rosenberg", "lat": 29.5572, "lng": -95.8086, "radius": 20000},
    # Only service areas in REGIONS below enter scheduled discovery.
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

# Approximate municipal centers for research and the map, never person locations.
for _key, _name, _lat, _lng in (
    ("katy", "Katy", 29.786, -95.824), ("cypress", "Cypress", 29.970, -95.697),
    ("spring", "Spring", 30.080, -95.417), ("humble", "Humble", 29.998, -95.262),
    ("pearland", "Pearland", 29.563, -95.286), ("pasadena", "Pasadena", 29.692, -95.209),
    ("league_city", "League City", 29.508, -95.095), ("stafford", "Stafford", 29.616, -95.557),
    ("missouri_city", "Missouri City", 29.618, -95.537), ("bellaire", "Bellaire", 29.706, -95.459),
    ("cedar_park", "Cedar Park", 30.505, -97.820), ("pflugerville", "Pflugerville", 30.440, -97.620),
    ("buda", "Buda", 30.085, -97.841), ("kyle", "Kyle", 29.989, -97.878),
    ("schertz", "Schertz", 29.552, -98.269), ("converse", "Converse", 29.518, -98.315),
    ("universal_city", "Universal City", 29.549, -98.292), ("cibolo", "Cibolo", 29.563, -98.227),
):
    MARKETS[_key] = dict(name=_name, lat=_lat, lng=_lng, radius=15000)

REGIONS = {
    "houston": ("houston", "sugar_land", "richmond", "rosenberg", "katy", "cypress",
                "the_woodlands", "spring", "humble", "pearland", "pasadena", "league_city",
                "stafford", "missouri_city", "bellaire"),
    "austin": ("austin", "round_rock", "cedar_park", "pflugerville", "buda", "kyle"),
    "san_antonio": ("san_antonio", "new_braunfels", "schertz", "converse", "universal_city", "cibolo"),
}
_REGION = {key: area for area, keys in REGIONS.items() for key in keys}
AUTOMATIC_MARKETS = tuple(_REGION)
_BY_CITY = {MARKETS[k]["name"].casefold(): k for k in AUTOMATIC_MARKETS}
WINDOW_LIMIT = 24


def in_service_area(market):
    return str(market or "").strip().lower().replace(" ", "_") in _REGION


def daily_windows(local_date):
    """Deterministic local schedule. Never replay missed windows after downtime."""
    day = (local_date - date(2026, 12, 21)).days
    houston = REGIONS["houston"][3:]
    austin = REGIONS["austin"][1:]
    san_antonio = REGIONS["san_antonio"][1:]
    centers = ("houston", "austin", "sugar_land", "san_antonio", "houston",
               austin[day % len(austin)], "richmond", houston[day*3 % len(houston)],
               san_antonio[day % len(san_antonio)], houston[(day*3+1) % len(houston)],
               "austin", houston[(day*3+2) % len(houston)])
    return [dict(market=m, region=_REGION[m], hour=8+i*45//60, minute=i*45%60)
            for i, m in enumerate(centers)]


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


class DirectoryUnavailable(ProspectingError):
    """Transport failure eligible for a single delayed directory retry."""


class DirectoryDeclined(ProspectingError):
    """Honor provider rate limits and access denials across later windows."""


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
            with urlrequest.urlopen(url, timeout=8) as r:
                data = json.loads(r.read(1_000_000).decode())
        except Exception:
            # Transport errors can contain the credential-bearing URL.
            raise ProspectingError("Google Places request failed") from None
        st = data.get("status")
        if st not in ("OK", "ZERO_RESULTS"):
            raise ProspectingError("Google Places did not return a complete result")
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
    "marketing agency": ['["office"="advertising_agency"]'],
    "manufacturing company": ['["craft"="metal_construction"]', '["industrial"="factory"]'],
    "construction company": ['["craft"="builder"]', '["office"="construction_company"]'],
    "veterinary clinic": ['["amenity"="veterinary"]'],
    "chiropractor": ['["healthcare"="chiropractor"]', '["healthcare:speciality"="chiropractic"]'],
    "optometrist": ['["shop"="optician"]', '["healthcare"="optometrist"]'],
    "physical therapy": ['["healthcare"="physiotherapist"]'],
    "title company": ['["office"="notary"]', '["office"="title_company"]'],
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

    # This instance explicitly permits small commercial projects. No failover
    # rotation, no contacts sent to the index, and no retries on HTTP 4xx.
    ENDPOINT = "https://overpass.private.coffee/api/interpreter"
    PROVIDER = "Private.coffee"
    MAX_BYTES = 1_000_000
    # Center, east/west and four staggered neighbors. Seven is coprime
    # to the four- and five-day suburban rotations and the sector cycle.
    TILES = ((0, 0), (0, 2), (0, -2), (2, 1), (-2, -1), (2, -1), (-2, 1))

    def __init__(self, endpoint: str | None = None, *, sectors=(), cycle=0):
        self.endpoint = endpoint or self.ENDPOINT
        self._by_id: dict[str, dict] = {}
        self.sectors = sectors
        self.cycle = cycle
        self.stats = Counter()
        self.regional = False
        self.directory_detail = None
        self.directory_diagnostic = None
        self.compact = False

    def _invalid(self, reason, *, detail="partial", declined=False):
        # Never publish upstream bodies, HTTP headers, URLs or exception text.
        self.directory_diagnostic, self.directory_detail = reason, detail
        if declined:
            raise DirectoryDeclined("Directory declined the request") from None
        raise DirectoryUnavailable("Incomplete directory response") from None

    def _decode(self, raw, encoding):
        self.stats["wire_bytes"] = len(raw)
        if len(raw) > self.MAX_BYTES:
            self._invalid("wire_limit")
        if encoding in ("gzip", "x-gzip"):
            try:
                stream = zlib.decompressobj(zlib.MAX_WBITS + 16)
                raw = stream.decompress(raw, self.MAX_BYTES + 1)
            except zlib.error:
                self._invalid("invalid_gzip")
            if len(raw) > self.MAX_BYTES:
                self._invalid("decoded_limit")
            if not stream.eof or stream.unused_data:
                self._invalid("incomplete_gzip")
            self.stats["gzip"] = 1
        elif encoding not in ("", "identity"):
            self._invalid("unexpected_encoding")
        if not raw.strip():
            self._invalid("empty_body")
        if raw.lstrip().startswith(b"<"):
            # A challenge or HTML landing page is never map data. Do not
            # retry the request or switch to another endpoint.
            self._invalid("unexpected_markup", declined=True)
        try:
            data = json.loads(raw)
        except (ValueError, RecursionError):
            self._invalid("incomplete_json" if not raw.rstrip().endswith(b"}") else "invalid_json")
        if not isinstance(data, dict):
            self._invalid("unexpected_document")
        if data.get("remark") or data.get("error"):
            reason = str(data.get("remark") or data.get("error"))[:2048].lower()
            if re.search(r"rate.limit|too many requests|access denied|forbidden|quota", reason):
                self._invalid("provider_refusal", declined=True)
            if re.search(r"time(?:d ?out|out)", reason):
                self._invalid("query_timeout", detail="timeout")
            if "memory" in reason:
                self._invalid("query_memory")
            if "parse error" in reason or "syntax error" in reason:
                self._invalid("query_syntax", declined=True)
            self._invalid("provider_remark")
        if not isinstance(data.get("elements"), list):
            self._invalid("missing_elements")
        if len(data["elements"]) > 80:
            self._invalid("unexpected_row_count")
        return data

    def _post(self, query: str) -> dict:
        self.directory_detail = self.directory_diagnostic = None
        body = parse.urlencode({"data": query}).encode()
        req = urlrequest.Request(self.endpoint, data=body, headers={
            "User-Agent": "BVTech-Pulse/1.0 (+https://bvtech.org)",
            "Accept": "application/json", "Accept-Encoding": "gzip, identity",
            "Content-Type": "application/x-www-form-urlencoded"})
        started = time.monotonic()
        try:
            with urlrequest.urlopen(req, timeout=15) as r:
                encoding = r.getheader("Content-Encoding", "")
                encoding = encoding.strip().lower() if isinstance(encoding, str) else ""
                if r.status == 206:
                    self._invalid("partial_http")
                length = r.getheader("Content-Length")
                raw = r.read(self.MAX_BYTES + 1)
                if isinstance(length, str) and length.isdecimal() and len(length) <= 10:
                    if len(raw) < min(int(length), self.MAX_BYTES + 1):
                        self._invalid("short_body")
                return self._decode(raw, encoding)
        except HTTPError as exc:
            self.directory_detail = f"http_{exc.code}" if 100 <= exc.code <= 599 else "http"
            self.directory_diagnostic = "provider_refusal" if exc.code < 500 else "server_error"
            exc.close()
            if exc.code < 500:
                raise DirectoryDeclined("Directory declined the request") from None
            raise DirectoryUnavailable("Directory unavailable") from None
        except http.client.IncompleteRead:
            self._invalid("short_body")
        except (OSError, http.client.HTTPException) as exc:
            if isinstance(getattr(exc, "reason", exc), TimeoutError):
                self._invalid("transport_timeout", detail="timeout")
            self._invalid("connection_failed", detail="network")
        finally:
            self.stats["elapsed_ms"] = int((time.monotonic() - started) * 1000)

    def _regional_query(self, selectors, lat, lng):
        # One ~8.5 km square per window. Restrict the indexed industry
        # lookups spatially, then test exact URL keys on that small set.
        tile = self.cycle % len(self.TILES)
        self.stats["tile"] = tile
        north, east = self.TILES[tile]
        y, x = lat + north * .038, lng + east * .044
        bounds = f"{y-.038:.5f},{x-.044:.5f},{y+.038:.5f},{x+.044:.5f}"
        # Keep both map object types. nw avoids repeating coordinates and tag
        # predicates for every node/way pair. Request a modest server budget.
        listings = "".join(f'nw{sel}["name"]({bounds});' for sel in selectors)
        settings = "[out:json][timeout:12][maxsize:134217728];"
        if self.compact:
            # A scheduled retry keeps the same markets and categories but
            # skips the six second-stage searches and filters sites locally.
            self.stats["compact_retry"] = 1
            return f"{settings}({listings});out tags 80;"
        sites = "".join(f'{typ}.listings["{key}"];'
                        for typ in ("node", "way") for key in ("website", "contact:website", "url"))
        return f"{settings}({listings})->.listings;({sites});out tags 80;"

    def text_search(self, query: str, lat: float, lng: float, radius: int) -> list[dict]:
        sectors = self.sectors or (query,)
        if any(q not in OSM_SELECTORS for q in sectors):
            raise ProspectingError("Unsupported business industry")
        # One request, using only fixed selectors. Filter unusable listings
        # at source before the result cap rather than after the first ten.
        selectors = dict.fromkeys(s for topic in sectors for s in OSM_SELECTORS[topic])
        if self.regional:
            q = self._regional_query(selectors, lat, lng)
        else:
            blocks = [f'{typ}{sel}["name"][~"^(website|contact:website|url)$"~"."]'
                      f'(around:{int(radius)},{lat},{lng});'
                      for sel in selectors for typ in ("node", "way")]
            q = f"[out:json][timeout:12];({''.join(blocks)});out tags 80;"
        data = self._post(q)
        results: list[dict] = []
        self.stats["raw_listings"] = len(data["elements"])
        for el in data.get("elements", []):
            if (not isinstance(el, dict) or el.get("type") not in ("node","way")
                    or not re.fullmatch(r"[0-9]{1,20}", str(el.get("id", "")))
                    or not isinstance(el.get("tags"), dict)
                    or not all(isinstance(value, str) for value in el["tags"].values())):
                self.stats["invalid_listing"] += 1
                continue
            tags = el.get("tags") or {}
            name = (tags.get("name") or "").strip()
            if not name:
                self.stats["missing_name"] += 1
                continue
            website = _osm_clean_url(tags.get("website") or tags.get("contact:website")
                                     or tags.get("url"))
            if not website:
                self.stats["no_website"] += 1
                continue
            if any(tags.get(k) for k in (
                    "brand", "brand:wikidata", "operator:wikidata", "franchise",
                    "disused", "abandoned", "end_date")):
                self.stats["chain_or_inactive"] += 1
                continue
            if (tags.get("addr:country", "US").upper() not in {"US", "USA"}
                    or tags.get("addr:state", "TX").upper() not in {"TX", "TEXAS"}
                    or tags.get("access") in {"private", "no"}):
                self.stats["outside_area_or_private"] += 1
                continue
            sector = next((s for s in sectors if _vertical_match(s, name)), None)
            tag_sector = None
            if self.regional and not sector:
                # A short trading name may lack the industry. Require a matching
                # directory category plus corroboration on the official website.
                tag_sector = next((topic for topic in sectors for selector in OSM_SELECTORS[topic]
                                   if any(tags.get(k) == v for k, v in re.findall(
                                       r'\["([^"]+)"="([^"]+)"\]', selector))), None)
                sector = tag_sector
            if not sector or _INSTITUTION.search(name) or not _domain_of(website):
                self.stats["industry_institution_or_site"] += 1
                continue
            phone = tags.get("phone") or tags.get("contact:phone")
            addr = _osm_address(tags)
            pid = f"osm/{el.get('type')}/{el.get('id')}"
            self._by_id[pid] = {
                "website": website, "formatted_phone_number": phone,
                "email": _pick_email([tags.get("contact:email"), tags.get("email")], _domain_of(website)),
                "listed_city": tags.get("addr:city"), "tag_sector": tag_sector,
                "formatted_address": addr, "employees": tags.get("employees"),
                "business_status": "OPERATIONAL",
            }
            results.append({"name": name, "place_id": pid, "sector": sector,
                            "business_status": "OPERATIONAL",
                            "formatted_address": addr})
        if results:
            start = self.cycle * 10 % len(results)
            results = results[start:] + results[:start]
            # Don't spend the bounded daily review on a neighboring city
            # simply because its listing has a lower OpenStreetMap ID.
            city = next((m["name"] for m in MARKETS.values() if (m["lat"], m["lng"]) == (lat, lng)), "")
            def priority(item):
                details = self._by_id[item["place_id"]]
                listed = details.get("listed_city") or ""
                return (0 if listed.casefold() == city.casefold() else 1 if not listed else 2,
                        not details.get("email"), not details.get("employees"))

            results.sort(key=priority)
        return results

    def place_details(self, place_id: str) -> dict:
        return self._by_id.get(place_id, {})


# --------------------------------------------------------------------------- #
# Only an explicit mailbox on the listed company's own public site qualifies.
_VENDOR_ROLES = ("procurement", "purchasing", "vendors", "vendor", "operations", "partnerships")
_ROLES = _VENDOR_ROLES + ("office", "contact", "hello", "info", "inquiries", "enquiries")
_CONTACT_LINK = re.compile(
    r"/(?:(?:about|company|business)/)?(?:vendors?|suppliers?|procurement|purchasing|"
    r"(?:vendor|supplier|bid|business)-opportunities|(?:technology|it)-vendors|trade-partners|"
    r"do(?:ing)?-business-with-us|rfps?|rfqs?|partnerships?|contact(?:-?us)?|about(?:-?us)?)(?:\.html?)?/?", re.I)
_PURCHASING_LINK = re.compile(
    r"/(?:(?:about(?:-us)?|work-with-us|business|company|partners|suppliers?|vendors?|"
    r"procurement|purchasing|opportunities|resources|contact(?:-us)?)/){0,2}"
    r"(?:vendors?|suppliers?|purchasing|procurement|subcontractors?|trade-partners?|"
    r"work-with-us|partner-with-us|become-a-(?:vendor|supplier)|bid-opportunities|"
    r"(?:it|vendor|supplier|subcontractor|technology|procurement|contracting|trade-partner)-"
    r"(?:requests|opportunities|inquiries|information|relations|resources|services|partners))"
    r"(?:\.html?)?/?", re.I)
_EXCLUDED_HOSTS = {
    "gmail.com", "outlook.com", "yahoo.com", "hotmail.com", "icloud.com",
    "live.com", "proton.me", "protonmail.com", "aol.com", "mail.com", "example.com",
    "example.org", "example.net", "godaddy.com", "sentry.io", "wixpress.com",
    "google.com", "facebook.com", "instagram.com", "linkedin.com", "linktr.ee",
    "weebly.com", "wordpress.com", "wixsite.com", "yelp.com", "square.site",
    "squarespace.com", "onmicrosoft.com", "business.site", "sites.google.com",
    "bvtech.org", "tx-plants.com", "tx-plants.org", "jordanpolasek.com", "autumnpolasek.com",
    "godaddysites.com", "carrd.co", "sites.com", "webflow.io", "domain.com", "test.com",
}


def _domain_of(url: str | None, *, allow_education=False) -> str | None:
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
    if host.endswith(".edu") and not allow_education:
        return None
    if host in _EXCLUDED_HOSTS or host.startswith("xn--") or host.endswith(
            (".gov", ".mil", ".local", ".internal", ".invalid", ".test", ".example")):
        return None
    return host


def _public_address(host, deadline):
    """One bounded resolution. Connect only to a checked IP, keeping TLS hostname checks."""
    import dns.resolver
    budget = min(3, deadline - time.monotonic())
    if budget <= 0:
        raise TimeoutError
    try:
        ips = [ipaddress.ip_address(host)]
    except ValueError:
        answers = dns.resolver.resolve_name(host + ".", lifetime=budget)
        ips = [ipaddress.ip_address(raw) for raw in answers.addresses()]
    if not ips or any(not addr.is_global or addr.is_private or addr.is_loopback or
                      addr.is_link_local or addr.is_reserved or addr.is_multicast or
                      addr.is_unspecified or getattr(addr, "ipv4_mapped", None) for addr in ips):
        raise ValueError("Not a public web host")
    return str(min(ips, key=lambda ip: ip.version))


def _host_is_public(host: str) -> bool:
    try:
        return bool(_public_address(host, time.monotonic() + 3))
    except Exception:
        return False


class _NoRedirect(urlrequest.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        # Never follow a redirect, including a redirect into a private network.
        return None


_AGENT = "BVTech-Pulse"


def _canonical_target(host, path, location):
    """One exact HTTPS canonicalization. Never accept untrusted paths or query strings."""
    # PublicPages independently enforces the program's education policy on
    # each hop, including a same-domain canonical redirect for a university.
    if not location or len(location) > 512 or not _domain_of(host, allow_education=True):
        return ""
    base = host.removeprefix("www.")
    choices = {path, path + "/" if not path.endswith("/") else path}
    candidates = {"https://" + h + p for h in (base, "www." + base) for p in choices}
    target = "https://" + host + location if location in choices else location
    return target if target in candidates and target != "https://" + host + path else ""


def _get_public(host, path, deadline, max_bytes):
    """Request one checked IP, never automatically redirect at transport level."""
    ip = _public_address(host, deadline)

    def budget():
        seconds = deadline - time.monotonic()
        if seconds <= 0:
            raise TimeoutError
        return seconds

    client = http.client.HTTPSConnection(host, timeout=budget())
    try:
        sock = socket.create_connection((ip, 443), timeout=budget())
        with sock:
            sock.settimeout(budget())
            with ssl.create_default_context().wrap_socket(sock, server_hostname=host) as tls:
                client.sock = tls
                client.request("GET", path, headers={
                    "User-Agent": _AGENT + "/2.0 (+https://bvtech.org)",
                    "Accept": "text/plain" if path == "/robots.txt" else "text/html,application/xhtml+xml"})
                with client.getresponse() as response:
                    if response.status != 200:
                        if response.status in (301,308) and path != "/robots.txt":
                            return response.status, _canonical_target(host, path, response.getheader("Location"))
                        return response.status, ""
                    types = ("text/plain",) if path == "/robots.txt" else ("text/html", "application/xhtml+xml")
                    if response.headers.get_content_type() not in types or response.headers.get("Content-Encoding"):
                        raise ValueError("Unexpected media type")
                    body = bytearray()
                    while len(body) <= max_bytes:
                        if response.isclosed():
                            return 200, body.decode("utf-8", errors="replace")
                        tls.settimeout(budget())
                        chunk = response.read1(min(max_bytes + 1 - len(body), 32_768))
                        if not chunk:
                            return 200, body.decode("utf-8", errors="replace")
                        body.extend(chunk)
                    raise ValueError("Document too large")
    finally:
        client.close()


class PublicPages:
    """Fetch a bounded set of public pages, respecting each origin's crawl rules."""

    def __init__(self, *, deadline, allow_education=False, canonical=False):
        self.deadline = deadline
        self.allow_education = allow_education
        self.canonical = canonical
        self.rules = {}
        self.seen = set()
        self.next_allowed = {}
        self.stats = Counter()

    def __call__(self, url, timeout=5, max_bytes=350_000, *, _hop=False):
        if not _domain_of(url, allow_education=self.allow_education) or not url.startswith("https://"):
            return ""
        parts = urlparse(url)
        host, path = parts.hostname, parts.path or "/"
        if ("?" in url or "#" in url or parts.params or ".." in path or "//" in path
                or not re.fullmatch(r"/[a-zA-Z0-9/_.-]{0,240}", path) or path == "/robots.txt"
                or (host, path) in self.seen or time.monotonic() >= self.deadline):
            return ""
        self.seen.add((host, path))
        end = min(self.deadline, time.monotonic() + timeout)
        try:
            if host not in self.rules:
                self.rules[host] = None  # Failed robots checks stay closed throughout this run.
                status, body = _get_public(host, "/robots.txt", end, 512_000)
                if status not in (200, 404, 410):
                    self.stats["robots_unavailable"] += 1
                    return ""
                rules = RobotFileParser()
                # RobotFileParser lacks wildcard support in older Python versions.
                # A disallowed prefix is conservative even on these interpreters.
                lines = []
                for line in body.splitlines():
                    if re.match(r"^\s*disallow:", line, re.I) and re.search(r"[*$]", line.partition("#")[0]):
                        # This crawler rejects all URLs containing query strings
                        # before I/O. A rule matching only literal query URLs
                        # (often /*?*) must not expand to a blanket "/" denial.
                        if self.canonical and "?" in line.partition("#")[0]:
                            continue
                        prefix = re.split(r"[*$]", line, 1)[0]
                        line = prefix if prefix.partition(":")[2].strip() else "Disallow: /"
                    lines.append(line)
                rules.parse(lines)
                self.rules[host] = rules
            rules = self.rules[host]
            if not rules:
                return ""
            if not rules.can_fetch(_AGENT, url):
                self.stats["disallowed"] += 1
                return ""
            delay = self.next_allowed.get(host, 0) - time.monotonic()
            if delay > 0:
                if time.monotonic() + delay >= end:
                    self.stats["rate_limited"] += 1
                    return ""
                time.sleep(delay)
            status, body = _get_public(host, path, end, max_bytes)
            rate = rules.request_rate(_AGENT)
            self.next_allowed[host] = time.monotonic() + max(
                0.5, rules.crawl_delay(_AGENT) or 0, rate.seconds if rate else 0)
            if status in (401, 403, 429) or status >= 500:
                self.rules[host] = None
            self.stats["read" if status == 200 else "redirect" if 300 <= status < 400 else "http_error"] += 1
            if self.canonical and not _hop and status in (301, 308):
                target = _canonical_target(host, path, body)
                if target and time.monotonic() < end:
                    self.stats["canonical_check"] += 1
                    # A www host must pass DNS, TLS and robots checks of its own.
                    return self(target, timeout=end-time.monotonic(), max_bytes=max_bytes, _hop=True)
            return body if status == 200 else ""
        except TimeoutError:
            self.stats["timeout"] += 1
            self.rules[host] = None
            return ""
        except Exception:
            self.stats["unavailable"] += 1
            self.rules[host] = None
            return ""


def _fetch_text(url: str, timeout: int = 8, max_bytes: int = 350_000, *, crawler=None) -> str:
    pages = crawler or PublicPages(deadline=time.monotonic() + timeout)
    return pages(url, timeout=timeout, max_bytes=max_bytes)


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
    _VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}

    def __init__(self, domain):
        super().__init__()
        self.domain = domain
        self.roles = set()
        self.links = []
        self.text = []
        self.ignored = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if (tag in ("style", "script", "template", "noscript") or "hidden" in attrs
                or attrs.get("aria-hidden") == "true" or (self.ignored and tag == self.ignored[-1])
                or re.search(r"display\s*:\s*none|visibility\s*:\s*hidden", attrs.get("style") or "", re.I)):
            if tag not in self._VOID:
                self.ignored.append(tag)
            return
        if not self.ignored and tag == "a":
            href = (attrs.get("href") or "").strip()
            if href.lower().startswith("mailto:"):
                address, _, query = href[7:].partition("?")
                if re.search(r"patient|appointment|claim|support|billing|careers?|client intake",
                             parse.unquote_plus(query), re.I):
                    return
                email = _pick_email([address], self.domain)
                if email:
                    self.roles.add(email)
            elif href and len(href) <= 240:
                self.links.append(href)

    def handle_endtag(self, tag):
        if self.ignored and tag == self.ignored[-1]:
            self.ignored.pop()

    def handle_data(self, data):
        if not self.ignored:
            self.text.append(data)


def _published_role(html_text, site_host):
    page = _CompanyPage(site_host)
    page.feed(html_text or "")
    return _pick_email(page.roles, site_host)


def _company_pages(origin, host, fetch, *, parser=_CompanyPage):
    """Follow only explicit same-origin links, preferring purchasing pages."""
    paths = [origin]
    limit = 4 if parser is not _CompanyPage else 3
    for url in paths:
        html = fetch(url)
        if not html:
            continue
        page = parser(host)
        page.feed(html)
        page.close()
        yield url, page, " ".join(" ".join(page.text).split())
        if len(paths) < limit:
            links = {}
            for href in page.links:
                dest = parse.urljoin(url, href).partition("#")[0]
                if dest in paths:
                    continue
                if dest.startswith(origin + "/"):
                    path = dest[len(origin):].lower()
                elif (parser is not _CompanyPage and dest.startswith("https://")
                      and _domain_of(dest) == host and not any(c in dest for c in "?;")):
                    path = urlparse(dest).path.lower()
                else:
                    continue
                purchase = _PURCHASING_LINK.fullmatch(path)
                if purchase or _CONTACT_LINK.fullmatch(path):
                    links[dest] = 0 if purchase else 2 if path.startswith("/about") else 1
            paths.extend(sorted(links, key=links.get)[:limit-len(paths)])


def enrich_email(website: str | None, fetch=None) -> str | None:
    dom = _domain_of(website)
    if not dom:
        return None
    origin = "https://" + (urlparse(website).hostname if "://" in website else dom)
    roles = set()
    fetch = fetch or PublicPages(deadline=time.monotonic() + 15)
    for _, page, text in _company_pages(origin, dom, fetch):
        if _NO_SALES.search(text) or _LARGE.search(text):
            return None
        roles.update(page.roles)
    return _pick_email(roles, dom)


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
_LOCAL = re.compile(r"\b(?:locally|independently|family|privately)[ -]owned\b|"
                    r"\b(?:small|independent|boutique) (?:firm|practice|law firm|business)\b", re.I)
_NO_SALES = re.compile(
    r"\b(?:no (?:unsolicited )?(?:vendors?|marketing|sales|solicitations?|soliciting)|"
    r"(?:do not|don't|not accepting|will not accept) (?:send |accept )?(?:any )?"
    r"(?:unsolicited |sales |vendor |marketing )?(?:emails?|inquiries|proposals|solicitations?)|"
    r"not (?:open to|interested in) sales|permanently closed|this domain is for sale)\b", re.I)
_WORKFLOWS = {
    "Vendor inquiries": r"vendor (?:inquiries|registration|applications?)|supplier registration",
    "Secure file exchange": r"secure (?:file|document) (?:sharing|transfer|uploads?)|upload (?:your )?documents",
    "Online portal": r"(?:patient|client|tenant|customer) (?:portal|login)",
    "Cloud collaboration": r"Microsoft 365|Office 365|Google Workspace|SharePoint",
    "Team hiring": r"now hiring|we(?:'re| are) hiring|current (?:job )?openings",
}
_LEGAL_SUFFIX = re.compile(r"\b(?:llc|pllc|llp|lp|inc|pa|pc|company|co)\s*$")


def _vertical_match(query, name):
    return bool(re.search(r"\b(?:" + _VERTICAL[query] + r")\b", name, re.I))


def _company_key(name):
    name = unicodedata.normalize("NFKD", (name or "").lower()).encode("ascii", "ignore").decode()
    name = re.sub(r"(?<=[a-z])\.(?=[a-z]\.)", "", name)
    clean = re.sub(r"[^a-z0-9]+", " ", name.replace("&", " and ")).strip()
    return _LEGAL_SUFFIX.sub("", clean).strip()


def _keys(company, website, email, phone):
    digits = re.sub(r"\D", "", phone or "")[-10:]
    domain = _domain_of(website)
    mail_domain = (email or "").strip().lower().partition("@")[2].rstrip(".")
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
    return min(100, 43 + boost + (9 if _size(details) not in (None, "excluded") else 0)
               + (4 if details.get("listed_role_confirmed") else 0)
               + (12 if details.get("vendor_channel") else 0)
               + min(12, 6 * len(details.get("workflows", {}))))


def _review(place, details, market, query, fetch, *, intake=None):
    name = (place.get("name") or "").strip()
    address = details.get("formatted_address") or place.get("formatted_address") or ""
    city = re.escape(MARKETS[market]["name"])
    listed = bool(re.search(rf"(?:^|,\s*){city},\s*(?:TX|Texas)(?:\s+\d{{5}}(?:-\d{{4}})?)?"
                            r"(?:,\s*(?:USA|United States))?$", address, re.I))
    if not listed:
        # A partial OpenStreetMap address requires city, state and ZIP on the
        # company site. Never replace a conflicting listing with a guess.
        if "listed_city" not in details or (details["listed_city"] and
                details["listed_city"].casefold() != MARKETS[market]["name"].casefold()):
            return "outside_market"
    if (any(row.get("business_status", "OPERATIONAL") != "OPERATIONAL" for row in (place, details))
            or not (place.get("business_status") or details.get("business_status"))):
        return "not_operational"
    industry_ok = _vertical_match(query, name) or (intake and details.get("tag_sector") == query)
    if (not name or len(name) > 200 or len(address) > 300 or _INSTITUTION.search(name)
            or re.search(r"[<>@{}]|[\x00-\x1f]", name + address) or not industry_ok):
        return "industry_or_institution"
    reviews = str(place.get("user_ratings_total") or details.get("user_ratings_total") or 0)
    if not reviews.isdigit() or len(reviews) > 3 or int(reviews) >= 500 or _size(details) == "excluded":
        return "size_or_chain"
    website = details.get("website")
    host = _domain_of(website)
    parsed = urlparse(website if "://" in (website or "") else "https://" + (website or ""))
    if not host or parsed.path.rstrip("/") or parsed.params:
        return "unverified_site"
    origin = "https://" + parsed.hostname
    # Do not retain listing emails unless independently published by the company.
    listing_role = _pick_email([details.get("email")], host)
    size = _size(details)
    contacts, workflows = {}, {}
    site_city, size_source = None, None
    identity, sector = False, False
    key = _company_key(name)
    compact = key.replace(" ", "")
    try:
        pages = _company_pages(origin, host, fetch) if intake is None else intake.pages(origin, host, fetch)
        for url, page, text in pages:
            if _LARGE.search(text):
                return "size_or_chain"
            if _NO_SALES.search(text):
                return "no_solicitation"
            # Either an exact business name in the site's own text or its
            # compact equivalent as the domain, plus sector corroboration.
            identity |= bool(key and (compact == host.split(".")[0] or
                                      " " + key + " " in " " + _company_key(text) + " "))
            sector |= _vertical_match(query, text)
            city_match = re.search(rf"\b{city},?\s+(?:TX|Texas)\s+\d{{5}}\b", text, re.I)
            if city_match:
                site_city = city_match.group()
            if not size and _LOCAL.search(text):
                size = "Site describes local ownership or a small practice. Headcount unverified."
                size_source = url
            for email in page.roles:
                contacts.setdefault(email, url)
            for label, pattern in _WORKFLOWS.items():
                if re.search(r"\b(?:" + pattern + r")\b", text, re.I):
                    workflows.setdefault(label, url)
    except Exception:
        return "unverified_site"
    if not listed and not site_city:
        return "outside_market"
    if not identity or not sector:
        return "unverified_site"
    if not size:
        return "size_unverified"
    invitation = intake.result() if intake is not None else None
    email = invitation["email"] if invitation else _pick_email(contacts, host)
    if not email:
        return "no_published_role"
    return dict(email=email, mailbox_url=invitation["url"] if invitation else contacts[email],
                website=origin, invitation=invitation,
                address=address if listed else site_city, workflows=workflows,
                vendor_channel=bool(invitation) or email.partition("@")[0] in _VENDOR_ROLES,
                size_evidence=size, size_url=size_source, listed_role_confirmed=(email == listing_role))


def _crm_keys(db):
    seen = set()
    for row in db.query(CrmContact.company, CrmContact.website, CrmContact.email,
                        CrmContact.phone).yield_per(500):
        seen.update(_keys(*row))
    return seen


def _serialize(db):
    from sqlalchemy import text
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(61382217)"))
    elif db.get_bind().dialect.name == "sqlite":
        db.execute(text("UPDATE integration_connections SET id=id WHERE 0"))
    else:
        raise ProspectingError("Unsupported database")
    db.expire_all()


def _history(db):
    # The public opt-out form can suppress a mailbox before a CRM row exists.
    # Recheck its domain too, so aliases cannot replace a declined contact.
    from . import outreach_guard, suppression
    _serialize(db)
    seen = _crm_keys(db)
    for row in suppression.all_entries(db):
        seen.update(_keys(None, None, row["email"], None))
    return seen, outreach_guard.holds(db)


def run(db: Session, client, market: str, industry_query: str, max_results: int = 20,
        user_id: int | None = None, *, fetch=None, intake_at=None) -> dict:
    """Existing portal path. A public listing creates a review record only."""
    mk = MARKETS.get(market)
    meta = _INDUSTRY_BY_QUERY.get(industry_query)
    if not mk or not meta:
        raise ProspectingError("Choose a supported Texas market and business industry")
    from . import business_intake, outreach_guard
    deadline = time.monotonic() + 45
    pages = PublicPages(deadline=deadline, canonical=bool(intake_at))
    if fetch is None:
        fetch = lambda url: _FETCH_PAGE(url, crawler=pages, timeout=5,
                                        max_bytes=550_000 if intake_at else 350_000)
    results = client.text_search(industry_query, mk["lat"], mk["lng"], mk["radius"])
    seen = _crm_keys(db)
    db.commit()  # Release the read transaction during network I/O.
    attempted, rejected, pending = set(), Counter(), []
    screening, origins, intake_stats = Counter(), Counter(), Counter()
    count = 0
    for place in results:
        if count >= max(0, min(max_results, 60)) or time.monotonic() >= deadline:
            break
        pid = place.get("place_id") or ""
        name = (place.get("name") or "").strip()
        if not re.fullmatch(r"(?:osm/(?:node|way)/\d+|[\w-]{1,220})", pid):
            rejected["missing_listing_id"] += 1
            continue
        key = ("name", _company_key(name))
        if key in seen or key in attempted:
            rejected["existing"] += 1
            continue
        query = place.get("sector", industry_query) if pid.startswith("osm/") else industry_query
        sector = _INDUSTRY_BY_QUERY.get(query)
        if not sector:
            rejected["unsupported_sector"] += 1
            continue
        try:
            details = client.place_details(pid) or {}
        except ProspectingError:
            rejected["no_details"] += 1
            count += 1
            continue
        assigned = market
        if intake_at and details.get("listed_city"):
            assigned = _BY_CITY.get(str(details["listed_city"]).strip().casefold())
            if not assigned or _REGION[assigned] != _REGION.get(market):
                rejected["outside_market"] += 1
                continue
        count += 1
        phone = details.get("formatted_phone_number") or ""
        keys = _keys(name, details.get("website"), None, phone)
        if keys & seen or keys & attempted:
            rejected["existing"] += 1
            continue
        intake = business_intake.Invitation(intake_at) if intake_at else None
        result = _review(place, details, assigned, query, fetch, intake=intake)
        if intake:
            intake_stats.update(getattr(intake, "stats", {}))
        if intake and (not isinstance(result, str) or intake.unsafe):
            screening[intake.reason()] += 1
        if isinstance(result, str):
            rejected[result] += 1
            continue
        attempted.update(keys)
        score = score_prospect(place, {**details, **result}, sector["boost"])
        notes = {
            "listing_provider": "OpenStreetMap" if pid.startswith("osm/") else "Google Places",
            "listing_id": pid, "reviewed_at": (intake_at or datetime.now(timezone.utc)).isoformat(),
            "listing_url": ("https://www.openstreetmap.org/" + pid[4:] if pid.startswith("osm/")
                            else "https://www.google.com/maps/search/?api=1&query=" + parse.quote(name)
                            + "&query_place_id=" + pid),
            "mailbox_url": result["mailbox_url"], "size_evidence": result["size_evidence"],
            "size_url": result["size_url"], "workflows": result["workflows"],
            "vendor_channel": result["vendor_channel"],
            "reasons": [f"{MARKETS[assigned]['name']}, TX address", f"{sector['industry']} site and listing match",
                        "Vendor or operations mailbox" if result["vendor_channel"] else "General office mailbox",
                        *result["workflows"], "Research only. No automatic outreach."],
        }
        pending.append((score, keys, result["invitation"], CrmContact(
            company=name, name=name, email=result["email"], website=result["website"],
            address=result["address"], phone=phone if re.fullmatch(r"[+\d(). -]{7,50}", phone) else None,
            source="scrape", status="review", score=score, market=assigned,
            tags=[sector["industry"]], notes=json.dumps(notes, ensure_ascii=False),
            owner_user_id=user_id)))
    samples, created, services = [], 0, Counter()
    if pending:
        # Serialize only the final read/write. Other workers may have imported
        # the business or received an opt-out during our network requests.
        seen, held = _history(db)
        domains = outreach_guard.domain_holds(db) if intake_at else set()
    for score, keys, invitation, contact in sorted(pending, key=lambda item: -item[0]):
        if (outreach_guard.fingerprint(contact.email) in held
                or outreach_guard.domain_key(contact.email) in domains):
            rejected["prior_contact_or_suppressed"] += 1
            continue
        if seen & keys:
            rejected["existing"] += 1
            continue
        seen.update(keys)
        db.add(contact)
        if invitation:
            db.flush()
            business_intake.certify(contact, invitation)
            services[invitation["service"]] += 1
        created += 1
        origins[contact.market] += 1
        if len(samples) < 10:
            samples.append({"name": contact.company, "score": score, "phone": contact.phone})
    db.commit()
    qualified = sum(services.values())
    return {"market": market, "industry": meta["industry"], "found": len(results),
            "created": created, "emailable": qualified, "review": created - qualified, "evaluated": count,
            "qualified": qualified, "held": created - qualified, "services": dict(services),
            "pages": dict(pages.stats), "time_budget_reached": time.monotonic() >= deadline,
            "directory": dict(client.stats) if isinstance(getattr(client, "stats", None), Counter) else {},
            "screening": dict(screening), "created_by_market": dict(origins), "intake_stats":dict(intake_stats),
            "skipped_existing": rejected["existing"], "rejected": dict(rejected), "samples": samples}


_PROVIDER = "prospect_review"


def _reserve_day(db, now):
    """At most one successful daily batch, one delayed retry on an unavailable source."""
    from . import secure_config
    _serialize(db)
    today = now.date().isoformat()
    row = secure_config.get_platform(db, _PROVIDER)
    current = (row.config if row else None) or {}
    day = current.get("day", "")
    retry = (day == today and current.get("retry_after") and current.get("attempt") == 1
             and now >= datetime.fromisoformat(current["retry_after"]))
    if (row and not row.enabled) or (day >= today and not retry):
        db.commit()
        return None
    index = int(current.get("cycle", 0)) - int(bool(retry))
    # If the worker crashes before it writes an outcome, one recovery is
    # allowed. A completed run clears the lease even if it yielded no leads.
    secure_config.upsert_platform(db, _PROVIDER, "Texas business review", "Growth", {
        "day": today, "cycle": index + 1, "attempt": 2 if retry else 1,
        "started_at": now.isoformat(),
        "retry_after": None if retry else (now + timedelta(minutes=90)).isoformat()})
    db.commit()
    return index


def _finish_day(db, now, outcome):
    from . import secure_config
    _serialize(db)
    row = secure_config.get_platform(db, _PROVIDER)
    if not row or not row.enabled or row.config.get("started_at") != now.isoformat():
        db.rollback()
        return
    retry = None
    if outcome["reason"] == "directory_unavailable" and row.config.get("attempt") == 1:
        retry = (now + timedelta(minutes=90)).isoformat()
    receipt = dict(outcome, started_at=now.isoformat(), attempt=row.config["attempt"])
    secure_config.upsert_platform(db, _PROVIDER, "Texas business review", "Growth",
                                  {"last_result": receipt, "retry_after": retry})


def _rotation(cycle):
    """Compatibility path for the read-only daily review, service areas only."""
    markets = ("austin", *(key for key in AUTOMATIC_MARKETS if key != "austin"))
    index, which = divmod(cycle, len(markets))
    industries = [i["query"] for i in INDUSTRIES if i["query"] != "credit union"]
    sectors = tuple(industries[(index*3 + which + n) % len(industries)] for n in range(3))
    return markets[which], sectors, index // 6


def discover_daily(db: Session, now: datetime, *, automatic=False) -> dict:
    """Run only the current bounded discovery window, independently of delivery."""
    import os
    from zoneinfo import ZoneInfo
    if os.getenv("PULSE_PROSPECT", "").strip().lower() in {"off", "0", "false", "no"}:
        return {"ran": False, "reason": "disabled"}
    local = (now if now.tzinfo else now.replace(tzinfo=timezone.utc)).astimezone(
        ZoneInfo("America/Chicago"))
    if local.hour < 8:
        return {"ran": False, "reason": "before_window"}
    if automatic:
        return _discover_window(db, local)
    cycle = _reserve_day(db, local)
    if cycle is None:
        return {"ran": False, "reason": "already_reserved_or_disabled"}
    market, sectors, page = _rotation(cycle)
    client = OverpassClient()
    client.sectors, client.cycle = sectors, page
    try:
        outcome = run(db, client, market, sectors[0], max_results=10)
        outcome.pop("samples", None)
        pages = outcome.get("pages") or {}
        reason = "sites_unavailable" if pages and not pages.get("read") else "review_complete"
    except DirectoryUnavailable:
        db.rollback()
        reason, outcome = "directory_unavailable", {}
    except Exception:
        db.rollback()
        reason, outcome = "discovery_failed", {}
    outcome.update(ran=True, reason=reason, market=market,
                   industry=", ".join(_INDUSTRY_BY_QUERY[q]["industry"] for q in sectors))
    _finish_day(db, local, outcome)
    return outcome


def _window_plan(local):
    day = (local.date() - date(2026, 12, 21)).days
    slot = min(11, (local.hour * 60 + local.minute - 8 * 60) // 45)
    plan = daily_windows(local.date())[slot]
    industries = [i["query"] for i in INDUSTRIES if i["query"] != "credit union"]
    # A different service mix on the two core-city passes and every day.
    # Always include two sectors likely to have supplier intake pages.
    offset = (day * 5 + (slot - 1) * 2) % len(industries)
    focus = ("construction company", "property management company",
             "engineering firm", "manufacturing company", "architecture firm")
    sectors = tuple(dict.fromkeys([industries[(offset+n) % len(industries)] for n in range(4)]
                                  + [focus[(day+slot+n) % len(focus)] for n in range(2)]))
    # The second visits to Houston and Austin cover a different tile.
    return slot, plan, sectors, day + (3 if slot in (4, 10) else 0)


def _reserve_window(db, local, slot):
    """One claim per local window. Never catch up by firing bursts of lookups."""
    from . import secure_config
    _serialize(db)
    row = secure_config.get_platform(db, _PROVIDER)
    cfg = (row.config if row else None) or {}
    today = local.date().isoformat()
    day = cfg.get("window_day", "")
    old_slot = int(cfg.get("window_index", -1))
    same = day == today and old_slot == slot
    retry = same and cfg.get("attempt") == 1 and cfg.get("retry_after")
    # One transition lookup for a legacy timeout. Never replay a completed
    # search, a refusal or any previously reserved new-provider window.
    previous = cfg.get("last_result") or {}
    transition = (same and not cfg.get("directory_source") and cfg.get("attempt")==2
                  and previous.get("directory_detail")=="timeout"
                  and previous.get("reason")=="directory_unavailable"
                  and previous.get("started_at")==cfg.get("window_started"))
    if ((row and not row.enabled) or day > today
            or (day == today and (old_slot > slot or cfg.get("declined")))
            or (same and not transition and (not retry or local < datetime.fromisoformat(retry)))
            or (cfg.get("window_started") and
                local < datetime.fromisoformat(cfg["window_started"]) + timedelta(minutes=15))):
        db.commit()
        return False
    secure_config.upsert_platform(db, _PROVIDER, "Texas business review", "Growth", {
        "window_day": today, "window_index": slot, "window_started": local.isoformat(),
        "attempt": 3 if transition else 2 if retry else 1, "declined": False,
        "directory_source": OverpassClient.PROVIDER,
        "daily_windows": cfg.get("daily_windows", {}) if day == today else {},
        "retry_after": None if retry or transition else (local + timedelta(minutes=20)).isoformat()})
    return True


def _finish_window(db, local, slot, outcome):
    from . import secure_config
    _serialize(db)
    row = secure_config.get_platform(db, _PROVIDER)
    if not row or not row.enabled or row.config.get("window_started") != local.isoformat():
        db.rollback()
        return
    cfg = row.config
    retry = None
    if (cfg["attempt"] == 1 and outcome["reason"] == "directory_unavailable"):
        delay = local + timedelta(minutes=20)
        if delay.date() == local.date() and _window_plan(delay)[0] == slot:
            retry = delay.isoformat()
    receipt = dict(outcome, started_at=local.isoformat(), attempt=cfg["attempt"])
    daily = dict(cfg.get("daily_windows") or {})
    previous = daily.get(str(slot)) or {}
    receipt["directory_source"] = OverpassClient.PROVIDER
    if cfg["attempt"] >= 2 and previous.get("directory_detail"):
        receipt["previous_directory_detail"] = previous["directory_detail"]
        if previous.get("directory_diagnostic"):
            receipt["previous_directory_diagnostic"] = previous["directory_diagnostic"]
    daily[str(slot)] = receipt
    secure_config.upsert_platform(db, _PROVIDER, "Texas business review", "Growth", {
        "last_result": receipt, "daily_windows": daily, "retry_after": retry,
        "declined": outcome["reason"] == "directory_declined"})


def _discover_window(db, local):
    slot, plan, sectors, page = _window_plan(local)
    if not _reserve_window(db, local, slot):
        return {"ran": False, "reason": "already_reserved_or_disabled"}
    client = OverpassClient()
    client.sectors, client.cycle, client.regional = sectors, page, True
    from . import secure_config
    claim = secure_config.get_platform(db, _PROVIDER)
    client.compact = bool(claim and claim.config.get("attempt") == 2)
    db.commit()
    outcome = {}
    try:
        outcome = run(db, client, plan["market"], sectors[0], max_results=WINDOW_LIMIT,
                      intake_at=local)
        outcome.pop("samples", None)
        pages = outcome.get("pages") or {}
        reason = "sites_unavailable" if pages and not pages.get("read") else "review_complete"
    except DirectoryDeclined:
        db.rollback()
        reason = "directory_declined"
    except DirectoryUnavailable:
        db.rollback()
        reason = "directory_unavailable"
    except Exception:
        db.rollback()
        reason = "discovery_failed"
    if reason in ("directory_declined", "directory_unavailable"):
        outcome["directory_detail"] = client.directory_detail or "network"
        if client.directory_diagnostic:
            outcome["directory_diagnostic"] = client.directory_diagnostic
        outcome["directory"] = dict(client.stats)
    outcome.update(ran=True, reason=reason, **plan,
                   industry=", ".join(_INDUSTRY_BY_QUERY[q]["industry"] for q in sectors))
    _finish_window(db, local, slot, outcome)
    return outcome
