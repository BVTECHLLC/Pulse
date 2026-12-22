"""Bounded public research. No mail, CRM writes, permission creation or private profiles.

A map pin represents a city, never an individual's location. A public intake
address is a channel for the specified request only, not subscription consent.
"""
from __future__ import annotations

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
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
_BATCH = 36
_MAX_PAGES = 5
_DEPTH = 3
_LINK_LIMIT = 128
INTAKE_ROLES = frozenset({
    "courtwatch", "courtobservers", "observers", "trialwatch", "trialobservers", "monitoring",
    "intake", "requests", "programs", "office", "contact", "info", "outreach", "community",
})

# City centers only. No street address, personal name, individual religious
# affiliation, directory-listed email or point coordinates enter the snapshot.
_CITIES = {"Seguin": (29.569, -97.965), "New Braunfels": (29.703, -98.125),
           "San Antonio": (29.424, -98.494), "San Marcos": (29.883, -97.942),
           "Austin": (30.267, -97.743), "Schertz": (29.553, -98.269),
           "Cibolo": (29.562, -98.227), "Marion": (29.572, -98.140),
           "Converse": (29.518, -98.316), "Universal City": (29.548, -98.291),
           "Live Oak": (29.565, -98.336), "Selma": (29.585, -98.306),
           "Alamo Heights": (29.485, -98.466), "Kirby": (29.463, -98.386),
           "Leon Valley": (29.495, -98.618), "Windcrest": (29.515, -98.380),
           "Kyle": (29.989, -97.877),
           "Buda": (30.085, -97.840), "Luling": (29.681, -97.648),
           "Geronimo": (29.666, -97.966), "Kingsbury": (29.648, -97.830),
           "McQueeney": (29.592, -98.033), "New Berlin": (29.465, -98.099),
           "La Vernia": (29.357, -98.115), "Gonzales": (29.501, -97.452),
           "Floresville": (29.134, -98.157), "Lockhart": (29.884, -97.671),
           "Boerne": (29.794, -98.732), "Bulverde": (29.743, -98.454),
           "Canyon Lake": (29.876, -98.262)}
_METRO = ("San Antonio", "Alamo Heights", "Leon Valley", "Windcrest", "Live Oak",
          "Converse", "Universal City", "Kirby", "Selma")
_COUNTY = ("Seguin", "Schertz", "Cibolo", "Marion", "Geronimo", "Kingsbury",
           "McQueeney", "New Berlin", "New Braunfels")
_NEARBY = ("San Marcos", "La Vernia", "Luling", "Gonzales", "Bulverde",
           "Floresville", "Kyle", "Canyon Lake", "Lockhart", "Boerne", "Buda")
# Sweep different portions of the metro each day. Keep the public map at city
# precision regardless of which sampling circle supplied a candidate.
_SECTORS = ((0, 0), (.12, -.09), (.08, .12), (-.06, .10), (0, -.17),
            (.16, .01), (-.09, -.05), (.14, -.19), (.07, -.05), (.02, .06))


def _areas(cycle):
    return ("San Antonio", "Seguin", _COUNTY[1 + cycle % (len(_COUNTY)-1)],
            _NEARBY[cycle % len(_NEARBY)])


_MINISTRY, _CIVIC, _JUSTICE = "Community ministry", "Civic services", "Justice programs"
# Rotate one regional source per category in addition to the South Texas
# network. Directory content can only supply links, never an intake address.
_SOUTH_TEXAS = "https://stxmn.org/region-1"
_DIRECTORIES = {
    _CIVIC: ("https://uwcgtx.org/how-we-help/", "https://www.emanuelslutheranchurch.com/partners",
             "https://www.sa-lsa.org/get-help/"),
    _MINISTRY: ("https://newhopeconnection.org/community-partners/",
                "https://uusat.org/social-justice/", "https://www.kchl.org/church_directory"),
    _JUSTICE: ("https://texaslawhelp.org/directory/san-antonio-legal-services-association-salsa",
               "https://texaslawhelp.org/directory/legal-resource/proyecto-de-derechos-civiles-de-texas",
               "https://texaslawhelp.org/directory/texas-appleseed"),
}
# Organization-level fallback and cross-reference for directory links
# displaying just a URL. Never treat any of these as an invitation.
_PROGRAMS = (
    ("First Presbyterian Church of San Antonio", "https://www.fpcsanantonio.org/local", "San Antonio", _MINISTRY),
    ("Travis Park United Methodist Church", "https://travispark.org/about/", "San Antonio", _MINISTRY),
    ("Faith Lutheran Church", "https://faithseguin.org/", "Seguin", _MINISTRY),
    ("First Baptist Church of San Antonio", "https://fbcsa.org/", "San Antonio", _MINISTRY),
    ("ACT4SA", "https://act4sa.org/", "San Antonio", _JUSTICE),
    ("Christian Assistance Ministry", "https://christianassistanceministry.org/", "San Antonio", _CIVIC),
    ("St. Andrew’s Episcopal Church", "https://www.standrewseguin.org/outreach/", "Seguin", _MINISTRY),
    ("Texas Civil Rights Project", "https://txcivilrights.org/", "Austin", _JUSTICE),
    ("Austin Justice Coalition", "https://austinjustice.org/justice-access-support-initiative/", "Austin", _JUSTICE),
    ("Emanuel’s Lutheran Church", "https://www.emanuelslutheranchurch.com/", "Seguin", _MINISTRY),
    ("Texas Appleseed", "https://www.texasappleseed.org/", "Austin", _JUSTICE),
    ("Interfaith San Antonio Alliance", "https://interfaithsaa.org/", "San Antonio", _MINISTRY),
    ("VOCES Network", "https://www.vocesnetwork.org/get-involved", "San Antonio", _JUSTICE),
    ("First Unitarian Universalist Church San Antonio", "https://uusat.org/", "San Antonio", _MINISTRY),
    ("Christian Cupboard of Seguin", "https://www.christiancupboardofseguin.org/", "Seguin", _CIVIC),
    ("United Way of Comal and Guadalupe Counties", "https://uwcgtx.org/", "New Braunfels", _CIVIC),
    ("San Antonio Legal Services Association", "https://www.sa-lsa.org/", "San Antonio", _JUSTICE),
    ("COPS Metro Alliance", "https://www.copsmetro.com/", "San Antonio", _CIVIC),
    ("Catholic Charities Archdiocese of San Antonio", "https://ccaosa.org/", "San Antonio", _CIVIC),
    ("Daily Bread Ministries", "https://dbmsa.org/", "San Antonio", _MINISTRY),
    ("Community Bible Church", "https://www.communitybible.com/", "San Antonio", _MINISTRY),
    ("St. James Catholic Church", "https://www.saintjamescc.org/ministries", "Seguin", _MINISTRY),
    ("Our Lady of Guadalupe Catholic Church", "https://www.seguinolg.com/ministries", "Seguin", _MINISTRY),
    ("Hillcrest Assembly of God", "https://hillcrestag.org/", "Seguin", _MINISTRY),
    ("Sts. Peter and Paul Catholic Parish", "https://www.sppnb.org/community-outreach", "New Braunfels", _MINISTRY),
    ("Discovery Church Cibolo", "https://discoverylife.org/", "Cibolo", _MINISTRY),
    ("Southwestern Texas Synod", "https://www.swtsynod.org/", "Seguin", _MINISTRY),
    ("Wayside Chapel", "https://waysidechapel.org/", "San Antonio", _MINISTRY),
    ("Mission Church", "https://missionchurchsa.org/", "San Antonio", _MINISTRY),
    ("Alamo Community Church", "https://alamocommunity.org/", "San Antonio", _MINISTRY),
    ("Redeemer Presbyterian Church", "https://www.redeemersa.org/missions", "San Antonio", _MINISTRY),
    ("Christ Community Church", "https://christcommunitysa.org/", "San Antonio", _MINISTRY),
    ("First Baptist Church Boerne", "https://fbcboerne.org/", "Boerne", _MINISTRY),
)
_ORG = re.compile(r"\b(?:church|congregation|ministry|ministries|interfaith|association|coalition|"
                  r"foundation|center|justice|civil rights|court ?watch|court observers?|coalition|"
                  r"community services|alliance|network|society|university|volunteers|institute|"
                  r"league|community outreach|united way|christian cupboard|texas appleseed|act4sa|"
                  r"assembly of god|assemblies of god|synod|catholic charities|"
                  r"parish|chapel|fellowship|iglesia|ministerios|baptist|lutheran|episcopal|methodist|presbyterian)\b", re.I)
_EXCLUDE = re.compile(r"\b(?:government|police|sheriff|city of|state of|judge|judicial|judiciary|"
                      r"marshal|constable|prosecutor|district|court house|courthouse|county court|"
                      r"law firm|lawyers?|attorneys?|clerk|public defender|department|municipal|"
                      r"pastor|reverend|rev|dr|mr|mrs|professor|personal|juror|witness|defendant|"
                      r"individual|staff|chairperson|founder|owner|minister|priest|director|contact|"
                      r"children|youth|family court|child advocacy|victim|casa|jail|prison)\b", re.I)
_ALLOWED_PATH = re.compile(
    r"(?:/(?:about|contact|programs?|social-justice|outreach|get-involved|community|legal|"
    r"justice-access-support-initiative|ministries|community-outreach|services|justice|"
    r"trial-?watch|(?:court|trial)-(?:monitoring|observation|observers)|"
    r"intake|request(?:-an?-observer)?|local|social-action|outreach-ministries|community-services|"
    r"get-help|how-we-help|missions|local-missions|social-concerns|church-ministries|public-trials|"
    r"court-?watch(?:ers)?|court-observer-program|request-(?:court|trial)-(?:observers?|observation|monitoring)|"
    r"request-a-court-observer|request-a-trial-observer|courtroom-observation|court-watching|trial-monitoring-program|"
    r"contact-us|contactus|our-work|our-programs|justice-ministries|advocacy|peace-and-justice|"
    r"serve|serving-the-city|local-outreach|outreach-ministry|justice-ministry|social-justice-committee|"
    r"civil-rights|public-interest|clinics|legal-services|legal-aid|legal-clinics|"
    r"resources|request-help|how-to-request|access-to-justice|how-we-serve|"
    r"court-observation-program|court-observer-request|request-court-watch|"
    r"trial-observation-program|court-watch-program|courtroom-monitoring)){0,4}"
    r"(?:\.html?)?/?", re.I)
_REQUEST = re.compile(
    r"\b(?:(?:we (?:currently )?(?:welcome|accept|are accepting)|"
    r"our (?:team|program|office) (?:currently )?(?:welcomes|accepts|is accepting)|"
    r"submit|send) (?:your )?"
    r"requests? (?:for|to) (?:an? |our )?|(?:to |you can |you may )?request (?:an? |our )?)"
    r"(?:(?:independent|neutral|impartial|public|criminal|jury|courtroom) ){0,5}"
    r"(?:(?:trial|court|courtroom) (?:watchers?|observers?|observation|monitoring|monitors?)"
    r"|(?:observe|monitor) (?:a |your )?(?:public |criminal |jury ){0,3}trials?)\b", re.I)
_AREA = re.compile(r"\b(?:guadalupe county(?:,? (?:tx|texas))?|seg[uü]in,? (?:tx|texas)|"
                   r"throughout texas|across (?:all of )?texas|all texas counties|"
                   r"statewide in texas|all 254 texas counties|all counties in texas|any texas county|anywhere in texas|"
                   r"the state of texas|all of texas)\b", re.I)
# A generic inbox in a neighboring sentence may be for a different purpose.
# Every word between the request and the address must have an expected role.
_SCOPE = (r"(?: (?:for|of|to observe) (?:public |criminal |jury ){0,3}trials?)?"
          r" (?:(?:in|for|serving|anywhere in) )?" + _AREA.pattern)
_DIRECTION = (r"(?:please )?(?:e-?mail|by e-?mailing|write to|contact|send (?:your )?requests? to|"
              r"submit (?:your )?requests? (?:by e-?mail )?to)"
              r"(?: us| our (?:team|program|office|intake team)| (?:your )?requests? to)?(?: at)?[\s:,-]*")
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
_CLOSED = re.compile(
    r"\b(?:no longer|not (?:currently )?accepting|closed to|cannot accept|"
    r"requests? (?:are )?(?:paused|closed|suspended)|no solicitations)\b", re.I)
# Some programs first describe what they do, then give exact instructions in
# the same paragraph. Match the entire passage, never stitch adjacent blocks.
_SERVICE_REQUEST = re.compile(
    r"(?:we (?:provide|offer|arrange)|our (?:team|program) (?:provides|offers|arranges)) "
    r"(?:independent|impartial|neutral) (?:public |criminal |jury )?"
    r"trial (?:observation|monitoring|observers|monitors)" + _SCOPE +
    r"[.!] (?:to request (?:an? |our )?(?:(?:trial|court) )?(?:observer|monitor|observation|monitoring),? |"
    r"to (?:make|submit) a request,? )" + _DIRECTION + _EMAIL.pattern + r"[.!]?", re.I)
_EXCLUDED_DOMAINS = {"aclutx.org", "wordpress.org", "youtube.com", "x.com", "twitter.com",
                     "dropbox.com", "bsky.app", "instagram.com", "tiktok.com", "facebook.org"}


def _utc(dt):
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def _disabled():
    return any(os.getenv(key, "").strip().lower() in {"0", "off", "false", "no"}
               for key in ("PULSE_OBSERVER_DISCOVERY", "PULSE_OBSERVER_RESEARCH"))


def _domain(url):
    return prospecting._domain_of(url, allow_education=True)


def _clean_url(url, *, listed=False):
    if not isinstance(url, str) or len(url) > 240 or "?" in url or "#" in url:
        return None
    if listed and re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,24}(?:/[a-z0-9./-]*)?", url, re.I):
        url = "https://" + url
    url = re.sub("^http://", "https://", url, flags=re.I)
    domain = _domain(url)
    if (not domain or not url.startswith("https://") or not civic._allowed_domain(domain)
            or domain in _EXCLUDED_DOMAINS or domain in email_guard.ALLOW
            or email_guard.is_disposable(domain)
            or not domain.endswith((".org", ".edu", ".net", ".church", ".com"))
            or re.search("courthouse|sheriff|judiciary|police|courtsof|districtcourt", domain)):
        return None
    parts = urlsplit(url)
    if not _ALLOWED_PATH.fullmatch(parts.path) or parts.path.startswith("/."):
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
        # Use only exact known city headings, and only on a fixed regional
        # directory. Never infer a location from body text or contact details.
        self.link_cities, self.section_city = {}, None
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
        if tag in {"h1", "h2"}:
            self.section_city = None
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
                if self.section_city:
                    self.link_cities[len(self.links)] = self.section_city
                self.links.append((href, label))
        if tag == "h2":
            self.section_city = _CITY_NAMES.get(" ".join(" ".join(self.words).split()).casefold())
        if tag in {"title", "h1", "h2", "p", "li", "div", "section", "article", "nav", "header"}:
            self._flush(tag in {"title", "h1"})


def _intake(page, name, url):
    """High precision. Positive, current, local, direct and neutral in one paragraph."""
    domain = _domain(url)
    brands = {_key(s) for brand in page.brand for s in re.split(r"[|•:–—]|\s+-\s+", brand)}
    if not _institution(name) or _key(name) not in brands:
        return None, "The organization’s identity could not be confirmed on this page."
    if any(_EXCLUDE.search(t) for title in page.brand for t in re.split(r"[|•:–—]|\s+-\s+", title)
           if t.strip().casefold() not in ("contact", "contact us")):
        return None, "This institution is outside the research scope."
    if not any(civic._TOPIC.search(t) or _REQUEST.search(t) for t in page.blocks):
        return None, "No public trial observation program found on the pages checked."
    if any(_CLOSED.search(s) for s in page.blocks):
        return None, "The page restricts incoming requests."
    found = set()
    possible = False
    for block in page.blocks:
        if len(block) > 650 or civic._WRONG_SCOPE.search(block) or _NEGATIVE.search(block):
            continue
        if not (_AREA.search(block) and re.search(r"\btrials?\b", block, re.I)):
            continue
        invitation = _REQUEST.search(block)
        emails = set(_EMAIL.findall(block.lower()))
        if invitation and re.search(r"\b(?:neutral|independent|impartial)\b", invitation.group(), re.I):
            possible = True
        else:
            invitation = None
        if len(emails) != 1:
            continue
        email = emails.pop()
        local, _, host = email.partition("@")
        if local not in INTAKE_ROLES or host != domain or not email_guard.check(email)[0]:
            continue
        # A nearby generic email address, separate campaign or volunteer signup
        # is insufficient. Require an explicit email direction for this request.
        if _SERVICE_REQUEST.fullmatch(block):
            found.add(email)
            continue
        if not invitation:
            continue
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
    if possible:
        return None, "Local observation requests mentioned. Could not verify a single authorized inbox."
    return None, "No explicit local trial observation invitation with one matching intake inbox."


def _request_osm(areas, deadline, *, cycle=0):
    """One bounded query. Separate result caps prevent the first location crowding out the rest."""
    if isinstance(areas, str):
        areas = (areas,)
    query = "[out:json][timeout:8];"
    for city, cap in zip(areas, (120, 56, 40, 32)):
        lat, lng = _CITIES[city]
        if city == "San Antonio":
            dy, dx = _SECTORS[cycle % len(_SECTORS)]
            lat, lng = round(lat+dy, 4), round(lng+dx, 4)
        radius = 10000 if city == "San Antonio" else 12500
        # Filter named institutions first. Restrict URL lookup to that small
        # set rather than a regex over every key in a large circle.
        local = "".join(
            f'{kind}{selector}["name"](around:{radius},{lat},{lng});'
            for kind in ("node", "way")
            for selector in ('["office"~"^(ngo|association|charity|foundation)$"]',
                             '["amenity"~"^(community_centre|place_of_worship|university)$"]'))
        sites = "".join(f'{kind}.local["{tag}"];' for kind in ("node", "way")
                        for tag in ("website", "contact:website", "url"))
        query += f"({local})->.local;({sites});out tags {cap};"
    budget = min(10, deadline - time.monotonic())
    if budget <= 0:
        raise TimeoutError()
    with httpx.stream("POST", prospecting.OverpassClient.ENDPOINT, data={"data": query},
                      headers={"User-Agent": "BVTech-Pulse/2.0 (+https://bvtech.org)",
                               "Accept-Encoding": "identity"}, follow_redirects=False,
                      trust_env=False, timeout=budget) as response:
        if response.status_code != 200 or response.headers.get("Content-Encoding") not in (None, "", "identity"):
            raise ValueError("Map source unavailable.")
        body = bytearray()
        for chunk in response.iter_raw():
            body.extend(chunk)
            if len(body) > 850_000 or time.monotonic() >= deadline:
                raise TimeoutError()
    data = json.loads(body)
    if not isinstance(data, dict) or data.get("remark") or not isinstance(data.get("elements"), list):
        raise ValueError("Partial directory response.")
    return data["elements"][:sum((120, 56, 40, 32)[:len(areas)])]


_CITY_NAMES = {name.casefold(): name for name in _CITIES}


def _osm_rows(elements):
    for item in elements:
        tags = item.get("tags") if isinstance(item, dict) else None
        if not isinstance(tags, dict) or not all(isinstance(v, str) for v in tags.values()):
            continue
        raw_city = (tags.get("addr:city") or tags.get("is_in:city") or "").strip()
        city = _CITY_NAMES.get(raw_city.casefold())
        # Unknown localities cannot establish geographic scope for a request.
        if not raw_city:
            postal = tags.get("addr:postcode","").strip()
            if re.fullmatch(r"782[0-9]{2}(?:-[0-9]{4})?", postal):
                city = "San Antonio"
            elif postal == "78155":
                city = "Seguin"
        name = tags.get("name")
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
        url = _clean_url(tags.get("website") or tags.get("contact:website") or tags.get("url"),
                         listed=True)
        if url:
            category = (_MINISTRY if tags.get("amenity") == "place_of_worship" else
                        _JUSTICE if re.search(r"justice|court|civil rights", name, re.I) else _CIVIC)
            yield (name, url, city, category)


def _partners(page, directory, category):
    known = {_domain(r[1]): r for r in _PROGRAMS}
    for index, (href, label) in enumerate(page.links):
        try:
            url = _clean_url(href)
        except ValueError:
            continue
        if not url or _domain(url) == _domain(directory):
            continue
        if _domain(url) in known:
            yield known[_domain(url)]
        elif _institution(label):
            if directory == _SOUTH_TEXAS:
                city = page.link_cities.get(index)
            else:
                city = next((c for c in _CITIES if re.search(r"\b"+c+r"\b", label, re.I)), None)
            if city:
                yield (label, url, city, category)


def _cycle(values, n):
    values = list(values)
    if not values:
        return []
    offset = n % len(values)
    return values[offset:] + values[:offset]


def _candidates(fetch, prior, cycle, deadline, *, excluded=None):
    areas = _areas(cycle)
    feeds, groups = [], []
    partners = [(_MINISTRY, _SOUTH_TEXAS)]
    partners.extend((category, _cycle(directories, cycle)[0])
                    for category, directories in _DIRECTORIES.items())

    def read_partners(item):
        category, url = item
        try:
            html = fetch(url, timeout=4, max_bytes=750_000) if time.monotonic() < deadline else ""
            page = _Page(html)
            group = list(dict.fromkeys(_partners(page, url, category)))[:_LINK_LIMIT]
            return _cycle(group, cycle), {"source":url, "ok":bool(page.links), "found":len(group)}
        except Exception:
            return [], {"source":url, "ok":False, "found":0}

    # Independent feeds do not spend each other's timeout. Keep the combined
    # worker count at three, with one worker at most for each distinct host.
    with ThreadPoolExecutor(max_workers=3, thread_name_prefix="observer-feeds") as pool:
        mapping = pool.submit(_request_osm, areas, deadline, cycle=cycle)
        futures = [pool.submit(read_partners, item) for item in partners
                   if not excluded or not excluded(item[1])]
        try:
            raw = mapping.result()
            listings = list(_osm_rows(raw))
            feeds.append({"source": "OpenStreetMap", "city": areas[0], "ok": True,
                          "found": len(listings), "listed": len(raw)})
            groups.extend(_cycle((r for r in listings if r[3] == k), cycle * 3)
                          for k in (_JUSTICE, _MINISTRY, _CIVIC))
        except Exception:
            feeds.append({"source": "OpenStreetMap", "city": areas[0], "ok": False, "found": 0})
        for future in futures:
            group, feed = future.result()
            groups.append(group)
            feeds.append(feed)
    groups.append(_cycle(_PROGRAMS, cycle * 5))
    # Retain unvisited institutions between sampling windows. They carry no
    # mailbox. A full visit to the official site is still required.
    groups.append([(r["organization"], r["source_url"], r["city"], r["category"])
                   for r in prior if r["status"] == "listed"])
    # A timeout on a rotating source used to strand that organization after
    # the source left the rotation. Revisit it after a day, behind new sites.
    groups.append([(r["organization"], r["source_url"], r["city"], r["category"])
                   for r in prior if r["status"] in {"unavailable", "expired"}])
    refresh = [(r["organization"], r["source_url"], r["city"], r["category"])
               for r in prior if r["status"] == "intake"]
    # Prioritize fresh request checks, then the oldest waiting listings.
    # Rotate through new sites before revisiting already inspected programs.
    def priority(row):
        if row["status"] == "intake":
            return (0, "")
        if row["status"] == "listed":
            return (1, row.get("first_seen") or "")
        return (3, row.get("checked_at") or "")
    visited = {_domain(r["source_url"]): priority(r) for r in prior}
    combined = [r for turn in zip_longest(*groups) for r in turn if r]
    lanes = [[], [], []]
    seen = set()
    for item in combined:
        host = _domain(item[1])
        if host in seen:
            continue
        seen.add(host)
        lane = 0 if item[2] in _METRO else 1 if item[2] in _COUNTY else 2
        lanes[lane].append(item)
    for lane in lanes:
        lane.sort(key=lambda item: visited.get(_domain(item[1]), (2, "")))
    # Reserve the largest share for San Antonio. Empty slots flow immediately
    # to the other regions. A previously invited intake gets a fresh visit.
    stream = _cycle(refresh, cycle * 3)[:4]
    while any(lanes):
        for index in (0, 1, 0, 2, 0, 1, 0):
            if lanes[index]:
                stream.append(lanes[index].pop(0))
    return stream, feeds


def _links(page, url, start):
    """Public institutional routes only. Recompute priorities at every hop."""
    for href, label in page.links:
        if not href or re.search(r"[\s\\?#]|(?:^|/)\.{2}(?:/|$)", href):
            continue
        try:
            target = _clean_url(urljoin(url, href))
        except ValueError:
            continue
        if not target or _domain(target) != _domain(start):
            continue
        path = urlsplit(target).path
        # Use the final path segment. A generic contact page nested under a
        # ministry is still a contact page, unless specifically about intake.
        leaf = path.strip("/").split("/")[-1]
        if not leaf or re.search(r"\b(?:staff|members?|donate|directory|leadership|pastors?)\b", label, re.I):
            continue
        if re.search(r"court|trial|observ|monitor", leaf, re.I) or civic._TOPIC.search(label):
            rank = 0
        elif re.search(r"request|intake|justice|civil-rights|legal|advocacy|clinic", leaf, re.I):
            rank = 1
        elif re.search(r"program|outreach|ministr|mission|serve|get-help|our-work|community|resources", leaf, re.I):
            rank = 2
        elif re.search(r"contact", leaf, re.I):
            rank = 3
        else:
            continue
        yield rank, target


def _inspect(seed, fetch, now, deadline, *, stats=None):
    name, start, city, category = seed
    lat, lng = _CITIES[city]
    row = dict(organization=name, source_url=start, status="unavailable", city=city,
               lat=lat, lng=lng, category=category, checked_at=now.isoformat(),
               expires_at=(now + _DAY).isoformat(), evidence="The organization page could not be verified.")
    # A current positive match must be complete on a single page. Links can
    # guide the search but cannot supply parts of a missing request.
    queue = [(0, 0, start)]
    seen = set()
    origin = "https://" + urlsplit(start).netloc + "/"
    if origin != start:
        queue.append((2, 0, origin))
    while queue and len(seen) < _MAX_PAGES and time.monotonic() < deadline:
        queue.sort(key=lambda item: item[:2])
        _, depth, url = queue.pop(0)
        key = urlsplit(url).path.rstrip("/")
        if key in seen:
            continue
        seen.add(key)
        try:
            html = fetch(url, timeout=4, max_bytes=550_000)
            if not html:
                continue
            page = _Page(html)
            email, reason = _intake(page, name, url)
            if stats is not None:
                stats["pages_reviewed"] += 1
                if depth > 1:
                    stats["deeper_pages"] += 1
        except Exception:
            continue
        if any(_CLOSED.search(block) for block in page.blocks):
            row.update(source_url=url, status="no_intake", evidence="The page restricts incoming requests.")
            return row
        if email:
            try:
                approved = deadline - time.monotonic() >= 5 and deliverability.is_sendable(email)[0]
            except Exception:
                approved = False
            if not approved:
                row.update(source_url=url, status="held", evidence="The mail domain could not be verified.")
            else:
                row.update(source_url=url, status="intake", evidence=reason, email=email)
            return row
        row.update(status="no_intake", evidence=reason, source_url=url)
        if depth < _DEPTH:
            links = sorted(set(_links(page, url, start)), key=lambda item: (item[0], item[1]))
            queue.extend((rank, depth+1, target) for rank, target in links[:_LINK_LIMIT])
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
        if row["status"] == "listed":
            row.pop("email", None)
            output.append(row)
            continue
        if not (datetime.fromisoformat(row["checked_at"]) <= now < datetime.fromisoformat(row["expires_at"])):
            row.update(status="expired", evidence="Previous research expired. A fresh review is required.")
        elif row["status"] == "intake":
            addr = row["email"]
            domain = _domain(row["source_url"])
            if (not domain or not _clean_url(row["source_url"]) or not _institution(row["organization"])
                    or addr.partition("@")[2] != domain or addr.partition("@")[0] not in INTAKE_ROLES
                    or observer_board._org_key(row) in exclusions
                    or guard.fingerprint(addr) in held or civic._organization_domain(domain) in blocked_domains or history(domain)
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
    state = Counter(r["status"] for r in rows)
    return dict(data, sources=rows, matched=state["intake"], checked=len(rows)-state["expired"]-state["listed"],
                failed=state["unavailable"], expired=state["expired"], unreviewed=state["listed"],
                reasons=dict(state), discovered=len(rows))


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
        fetch = fetch or prospecting.PublicPages(deadline=time.monotonic()+6, allow_education=True,
                                                 canonical=True)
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
    from .observer_delivery import EVENT_DATE
    if local.date() >= EVENT_DATE:
        return {"ran": False, "reason": "event_closed"}
    if _disabled() or local.hour < 9:
        return {"ran": False, "reason": "disabled" if _disabled() else "before_window"}
    stamp, day = now.isoformat(), local.date().isoformat()
    civic._serialize(db, _LOCK)
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config or {}) if conn else {}
    prior = _saved(conn)
    # Once on upgrade, fill missing regional coverage of an older directory.
    # Only check new institutions. Preserve historical rows and contact holds.
    expand = (cfg.get("day") == day and prior.get("status") in {"complete","partial"}
              and not prior.get("scheduled_cities") and not cfg.get("directory_source")
              and prior.get("checked_at") and not prior.get("retry_at")
              and datetime.fromisoformat(prior["checked_at"]) <= now - timedelta(hours=1))
    retry = cfg.get("day") == day and not expand
    if (conn and not conn.enabled) or cfg.get("day", "") > day or (
            retry and (not prior.get("retry_at") or stamp < prior["retry_at"])):
        db.commit()
        return {"ran": False, "reason": "already_checked_or_disabled"}
    cycle = int(cfg.get("cycle", 0)) - int(retry)
    retry_at = None if retry else (now + timedelta(minutes=45)).isoformat()

    def save(data):
        secure_config.upsert_platform(db, PROVIDER, "Institutional research", "System", {
            "day": day, "cycle": cycle + 1, "started_at": stamp,
            "directory_source": prospecting.OverpassClient.PROVIDER,
            _FIELD: json.dumps(data, separators=(",", ":"))})

    # Consult local holds before network requests as well as before saving.
    # This closure contains no DB connection and is local to this rotation.
    from .observer_board import exclusions, _org_key
    blocked = exclusions(db)
    held_domains = guard.domain_holds(db)
    held_domains.update(guard.fingerprint(civic._organization_domain(
        suppression.normalize(row["email"]).partition("@")[2])) for row in suppression.all_entries(db))

    def excluded(url):
        domain = _domain(url)
        return (not domain or _org_key({"source_url": url}) in blocked
                or guard.fingerprint(domain) in held_domains)

    save(dict(prior, status="running", retry_at=retry_at))
    db.commit()
    deadline = time.monotonic() + 45
    fetch = fetch or prospecting.PublicPages(deadline=deadline, allow_education=True, canonical=True)
    candidates, feeds = _candidates(fetch, prior["sources"], cycle, deadline, excluded=excluded)
    results, names, domains, pending = [], set(), set(), []
    first_seen = {_domain(r["source_url"]): r.get("first_seen") or r["checked_at"] for r in prior["sources"]}
    previous = {_domain(r["source_url"]) for r in prior["sources"]}
    unique, omitted = [], set()
    diagnostics = Counter(feeds_checked=len(feeds), feeds_ok=sum(f["ok"] for f in feeds),
                          feeds_skipped=2+len(_DIRECTORIES)-len(feeds), map_available=int(feeds[0]["ok"]),
                          map_listed=feeds[0].get("listed", 0),
                          directory_candidates=sum(f["found"] for f in feeds[1:]),
                          catalog_candidates=len(_PROGRAMS), pages_reviewed=0,
                          deeper_pages=0, checked_metro=0, checked_county=0, checked_nearby=0)
    for seed in candidates:
        name, url, city, category = seed
        domain = _domain(url)
        if (expand and domain in previous):
            continue
        if (not _clean_url(url) or not _institution(name) or domain in domains
                or _key(name) in names or city not in _CITIES):
            continue
        if excluded(url):
            # An intake recheck may also appear in a source lane. Count it
            # once, without retaining any excluded URL in run analytics.
            omitted.add(domain)
            continue
        domains.add(domain)
        names.add(_key(name))
        unique.append(seed)
    # No worker gets a database session. Exactly one task per unique origin.
    # Keep per-host robots and rate limiting in PublicPages. Do not enqueue
    # HTTP work for the rest of the list after the shared deadline.
    def inspect(seed):
        if time.monotonic() >= deadline:
            return None
        counts = Counter()
        return _inspect(seed, fetch, now, deadline, stats=counts), counts
    with ThreadPoolExecutor(max_workers=3, thread_name_prefix="observer-sites") as pool:
        for outcome in pool.map(inspect, unique[:_BATCH]):
            if outcome is not None:
                row, counts = outcome
                diagnostics.update(counts)
                diagnostics["checked_metro" if row["city"] in _METRO else
                            "checked_county" if row["city"] in _COUNTY else "checked_nearby"] += 1
                domain = _domain(row["source_url"])
                row["first_seen"] = first_seen.get(domain, stamp)
                results.append(row)
    fresh = len(results)
    visited = {_domain(row["source_url"]) for row in results}
    visited_names = {_key(row["organization"]) for row in results}
    for name, url, city, category in unique:
        if _domain(url) in visited or _domain(url) in previous:
            continue
        lat, lng = _CITIES[city]
        pending.append(dict(organization=name, source_url=url, status="listed", city=city,
                            category=category, lat=lat, lng=lng, first_seen=stamp, checked_at=None,
                            evidence="Directory listing only. Official site still awaiting verification."))
    carry = [r for r in prior["sources"] if _domain(r["source_url"]) not in visited
             and _key(r["organization"]) not in visited_names]
    # Preserve intakes and older waiting listings when the directory reaches capacity.
    results.extend(r for r in carry if r["status"] in {"intake", "listed"})
    results.extend(pending)
    results.extend(r for r in carry if r["status"] not in {"intake", "listed"})
    civic._serialize(db, _LOCK)
    current = secure_config.get_platform(db, PROVIDER)
    if _disabled() or not current or not current.enabled or current.config.get("started_at") != stamp:
        db.rollback()
        return {"ran": True, "reason": "superseded"}
    rows = _filter(db, results[:_MAX_ROWS], now)
    successful = sum(r["status"] != "unavailable" for r in rows[:fresh])
    status = ("unavailable" if unique and not successful else
              "partial" if successful < fresh or not all(f["ok"] for f in feeds) else "complete")
    stats = getattr(fetch, "stats", None)
    pages = {k: int(v) for k, v in stats.items() if k in (
        "read", "redirect", "robots_unavailable", "disallowed", "timeout",
        "rate_limited", "http_error", "unavailable", "canonical_check")} if isinstance(stats, dict) else {}
    diagnostics.update(sites_reached=successful, sites_unavailable=fresh-successful, excluded=len(omitted),
                       explicit_intake=sum(r["status"] == "intake" for r in rows[:fresh]),
                       new_organizations=sum(_domain(r["source_url"]) not in previous for r in rows))
    pages.update(diagnostics)
    data = _view({"status": status, "feeds": feeds, "checked_at": stamp, "evaluated": fresh,
                  "pages": pages, "scheduled_cities": list(_areas(cycle)),
                  "retry_at": retry_at if status == "unavailable" else None}, rows)
    save(data)
    return {"ran": True, "reason": status, **{k: data[k] for k in (
        "matched", "checked", "failed", "evaluated", "discovered", "unreviewed")}}
