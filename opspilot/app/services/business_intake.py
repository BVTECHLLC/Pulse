"""One project-specific inquiry for an explicit invitation, never a subscription.

No mail, registration, new account or additional directory calls here. Authorization
is scoped to one new CRM record, one published address, purpose and short lifetime.
The mail gate separately checks mailbox history, budgets, suppression and MX.
"""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
import re
import time
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo

from . import crypto, outreach_guard, prospecting as p, secure_config

TAG = "outreach:invited"
MAX_DAILY = p.WINDOW_LIMIT * 12
VALID_HOURS = 24
_CENTRAL = ZoneInfo("America/Chicago")
_ROLES = {"procurement", "purchasing", "vendor", "vendors", "supplier", "suppliers",
          "sourcing", "vendorrelations", "supplierrelations", "bids",
          "itprocurement", "estimating", "estimators", "subcontractors", "tradepartners"}
_SERVICES = {
    "managed IT support": r"(?:managed IT(?: services?| support)?|managed technology services|"
                          r"(?:outsourced |managed )?(?:IT|information technology) (?:support|services?))",
    "Microsoft 365": r"(?:(?:Microsoft|Office) 365|M365)(?: migration| support| services?)?",
    "structured cabling": r"(?:(?:structured(?: data| network)?|network|data|low[- ]voltage|"
                          r"cat[ -]?6a?) cabling(?: installation)?|cable installation)",
    "backup and recovery": r"(?:(?:cloud|data) backups?|backup (?:and|&) (?:disaster )?recovery)",
    "business networking": r"(?:(?:business |office |wireless )?network (?:installation|support|services)|"
                           r"(?:business |office )?wi-?fi installation)",
}
_SERVICES = {name: re.compile(r"\b" + regex + r"\b", re.I) for name, regex in _SERVICES.items()}
_RESTRICTED = re.compile(
    r"\b(?:no (?:contact|inquiries|email|new vendors|longer|outreach|third parties)|"
    r"(?:do not|don['’]t|never) (?:contact|e-?mail|reach out|send|submit|solicit)|"
    r"not (?:seeking|accepting|inviting|authorized|permitted|allowed|accepted|considered|evaluated)|"
    r"closed|cancel(?:l?ed|lation)|awarded|expired|postponed|suspended|archived?|withdrawn|"
    r"by invitation only|current vendors only|no vendor contact|applications? (?:are )?paused|"
    r"no (?:additional|further) (?:inquiries|vendors|requests)|will not be considered|"
    r"prohibit(?:ed)?|strictly|unsolicited|disqualif\w*|sealed|mandatory|pre-?qualif\w*|"
    r"(?:registered|approved|existing|selected) (?:vendors|providers|suppliers)|"
    r"(?:supplier|vendor) registration|registration (?:required|only)|"
    r"(?:procurement|supplier|bid|vendor|submission|bidding|online|purchasing) portal|"
    r"(?:via|through|using|use|on) (?:our |the |this |an? )?(?:\w+ ){0,2}(?:portal|form)|"
    r"(?:submit|apply|register) online|must (?:register|submit|apply|use|include|be submitted)|"
    r"(?:online|portal|form|proposals?|bids?|applications?|existing vendors) only|"
    r"bonfire|ionwave|bidnet|ariba|planetbids|demandstar|publicpurchase|"
    r"invitation (?:only|to bid)|formal (?:bids?|proposals?)|rf[pqi]s?|e-rate|"
    r"request for (?:proposals?|qualifications?|quotes?|bids?))\b", re.I)
_ADDRESS = re.compile(r"(?<![\w.+%'-])([a-z]+)@([a-z0-9.-]*[a-z])(?![\w-]|\.[\w-])", re.I)
_BLOCKS = {"p", "article", "section", "header", "main", "aside", "div", "ul", "ol",
           "li", "table", "tr", "td", "h1", "h2", "h3", "h4", "h5", "h6", "hr"}
_SKIP = {"nav", "footer", "form", "blockquote", "q", "del", "s", "code", "pre", "textarea",
         "svg", "noscript", "template", "script", "style", "iframe", "dialog", "details"}
_MONTH = (r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|"
          r"aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)")
_DATE = rf"(?:{_MONTH} \d{{1,2}},? 20\d\d|20\d\d-\d\d-\d\d|\d{{1,2}}/\d{{1,2}}/20\d\d)"
_DUE = re.compile(rf"\s*[.,;–-]?\s*(?:by|until|before|deadline[: ]|due[: ])\s*({_DATE})"
                  r"(?: at (?:1[0-2]|[1-9])(?::[0-5]\d)? [ap]m(?: c[sd]?t)?)?[.!]?$", re.I)
_OTHER_DATE = re.compile(rf"\b(?:deadline|due (?:by|on|date)|until|before \d|"
                         rf"{_MONTH} \d{{1,2}}|\d{{1,2}}/\d{{1,2}}|20\d\d)\b", re.I)
# Match complete, bounded instructions. A coincidental product name, hiring page,
# workflow indicator, footer or separate procurement link is insufficient.
_VENDOR = r"(?:providers?|vendors?|(?:sub)?contractors?|suppliers?|service providers?|partners?)"
_INQUIRY = r"(?:inquiries|enquiries|introductions|questions)"
_PARTY = rf"(?:(?:new |qualified |local |interested )?(?:SERVICE {_VENDOR}|{_VENDOR} (?:for|of|providing|offering) SERVICE))"
_SEND = (rf"(?:please )?(?:(?:e-?mail|contact|reach out to)(?: us)?(?: at)?|"
         rf"(?:send|submit|direct) (?:your |all )?(?:vendor |supplier )?{_INQUIRY} "
         rf"(?:to|by email to)|(?:e-?mail|contact) (?:our )?(?:procurement|estimating|"
         rf"purchasing|sourcing|vendor relations) (?:team|department|office) at)[: ]+CHANNEL")
_LINK = rf"[,.:;! -]+(?:(?:for )?(?:vendor )?{_INQUIRY}[,: ]+)?"
_INVITE = re.compile(
    rf"(?:we (?:currently )?(?:invite|welcome|encourage) (?:{_INQUIRY} from )?{_PARTY}(?: to)?|"
    rf"{_PARTY} (?:may|can|are (?:invited|welcome|encouraged) to)|"
    rf"(?:if you (?:provide|offer|are a provider of)|to offer) SERVICE|"
    rf"if your (?:company|firm|business) (?:offers|provides) SERVICE|"
    rf"(?:for )?(?:questions|inquiries) about becoming (?:a|an) SERVICE {_VENDOR}|"
    rf"(?:to become|if you are interested in becoming) (?:a|an) SERVICE {_VENDOR}|"
    rf"{_PARTY} (?:interested in joining|looking to join) our (?:vendor|supplier|contractor) network|"
    rf"(?:prospective|potential) SERVICE {_VENDOR} (?:can|may|are welcome to)|"
    rf"we (?:welcome|invite|encourage) (?:new |prospective )?SERVICE {_VENDOR} to get in touch|"
    rf"(?:for )?(?:vendor|provider|supplier) {_INQUIRY} (?:for|about|regarding) SERVICE|"
    rf"(?:for )?(?:SERVICE (?:vendor|provider|supplier) {_INQUIRY}|{_INQUIRY} from {_PARTY})|"
    rf"{_PARTY} (?:invited to|welcome to)|"
    rf"we (?:welcome|accept|are accepting) (?:new )?(?:SERVICE vendor {_INQUIRY}|"
    rf"(?:vendor |supplier )?{_INQUIRY} (?:about|for|regarding) SERVICE)){_LINK}{_SEND}[.!]?", re.I)
_REQUEST = re.compile(
    rf"(?:we(?: are|['’]re) (?:currently )?(?:seeking|looking for) (?:an? |new |qualified )?"
    rf"(?:{_PARTY}|SERVICE)|we (?:currently )?need (?:an? )?(?:{_PARTY}|SERVICE))"
    rf"{_LINK}{_SEND}[.!]?", re.I)

# Follow a small number of published, static company pages only. Use the
# hyperlink's label for discovery, never as evidence of permission to email.
_MAX_PAGES, _MAX_DEPTH = 6, 3
_ROUTE = re.compile(
    r"/(?:[a-z][a-z0-9_-]{0,49}/){0,4}[a-z][a-z0-9_-]{0,59}(?:\.html?)?/?", re.I)
_OFF_TOPIC = re.compile(
    r"\b(?:accounts?|apply|billing|blog|careers?|checkout|delete|download|forms?|jobs?|login|"
    r"logout|news|password|pay|payments?|portal|press|register|sign in|sign out|staff|submit|"
    r"subscribe|unsubscribe|upload|user|wp admin|wp content)\b", re.I)
_PROGRAM = re.compile(
    r"(?:become (?:a |an )?(?:new )?(?:partner|vendor|supplier|subcontractor|trade partner)|"
    r"(?:vendor|trade partner|contractor|supplier|subcontractor|sub contractor|technology vendor|"
    r"procurement|purchasing|it vendor)s?(?: (?:relations|network|partners?|information|"
    r"resources|inquiries|opportunities|contacts?|outreach|services|programs?|onboarding))?|"
    r"(?:current|future|new|potential|prospective|for) (?:vendors|suppliers|subcontractors|trade partners)|"
    r"doing business with us|work with us|partner with us|bidding opportunities|"
    r"(?:business|contracting|trade|supplier|bid|vendor) opportunities)")
_BRIDGE = {"contact", "contact us", "about", "about us", "our company", "company",
           "partnerships", "partners", "business partners", "who we are"}


def _candidate(url, host, href, label):
    """Revalidate exact HTTPS host and a plain static path before queueing."""
    if (not href or len(href) > 240 or re.search(r"[\s\\%?;@\x00-\x1f]", href)
            or href.startswith("//") or ".." in href or href.startswith("#")):
        return None
    try:
        dest = urljoin(url, href).partition("#")[0]
        parsed = urlsplit(dest)
    except ValueError:
        return None
    if (not dest.startswith("https://") or parsed.netloc not in {host, "www." + host}
            or not _ROUTE.fullmatch(parsed.path) or len(parsed.path) > 240):
        return None
    path = parsed.path.lower().rstrip("/")
    words = re.sub(r"[-_/]+", " ", path).strip()
    leaf = re.sub(r"[-_]+", " ", re.sub(r"\.html?$", "", path.rsplit("/", 1)[-1]))
    if _OFF_TOPIC.search(words):
        return None
    if p._PURCHASING_LINK.fullmatch(path) or _PROGRAM.fullmatch(leaf):
        rank = 0
    elif _PROGRAM.fullmatch(label.casefold()):
        rank = 1
    elif p._CONTACT_LINK.fullmatch(path) or leaf in _BRIDGE:
        rank = 2 if leaf.startswith("contact") else 3
    else:
        return None
    return rank, dest


def _utc(now=None):
    now = now or datetime.now(timezone.utc)
    return (now if now.tzinfo else now.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def _date(value):
    if "/" in value:
        month, day, _ = value.split("/")
        if int(day) <= 12 and int(month) != int(day):
            return None
    for fmt in ("%B %d %Y", "%b %d %Y", "%Y-%m-%d", "%m/%d/%Y"):
        try:
            return datetime.strptime(value.replace(",", ""), fmt).date()
        except ValueError:
            pass
    return None


class _Page(p._CompanyPage):
    """Keep visible block and link boundaries for matching, discard the raw page."""
    def __init__(self, domain):
        super().__init__(domain)
        self.blocks, self.parts, self.targets = [], [], []
        self.skip = []
        self.anchors = []
        self.anchor = None
        self.follow = True
        self.restricted = False

    def flush(self):
        text = " ".join(" ".join(self.parts).split())
        if not self.skip and 20 <= len(text) <= 350 and text.count("@") == 1:
            self.blocks.append((text, self.targets))
        self.parts, self.targets = [], []

    def handle_starttag(self, tag, attrs):
        super().handle_starttag(tag, attrs)
        if tag in _BLOCKS or tag in _SKIP or self.ignored:
            self.flush()
        attrs = dict(attrs)
        if tag == "base" and attrs.get("href"):
            # Relative paths cannot safely be resolved against an unknown base.
            self.follow = False
        if tag == "meta" and (attrs.get("name") or "").casefold() in ("robots", "bvtech-pulse"):
            directives = set(re.split(r"[,\s]+", (attrs.get("content") or "").lower()))
            if directives & {"none", "noindex", "nofollow"}:
                self.follow = False
                self.restricted = True
        if tag in _SKIP:
            self.skip.append(tag)
        if tag == "a":
            self.anchor = None
            if self.ignored:
                return
            href = (attrs.get("href") or "").strip()
            rel = set((attrs.get("rel") or "").casefold().split())
            if rel & {"nofollow", "ugc", "sponsored"} or "download" in attrs:
                if not self.skip:
                    self.targets.append("")
                return
            if not self.skip:
                self.targets.append(href.lower())
            # Navigation and footer links can point to relevant official
            # pages even though their own text is never an invitation.
            if (href and len(href) <= 240 and not href.lower().startswith("mailto:")
                    and all(item in ("nav", "footer") for item in self.skip)):
                self.anchor = (href, [])

    def handle_endtag(self, tag):
        super().handle_endtag(tag)
        if tag == "a" and self.anchor:
            href, parts = self.anchor
            self.anchors.append((href, " ".join(" ".join(parts).split())[:80]))
            self.anchor = None
        if tag in _BLOCKS or tag in _SKIP:
            self.flush()
        if self.skip and tag == self.skip[-1]:
            self.skip.pop()

    def handle_data(self, data):
        super().handle_data(data)
        if self.anchor and not self.ignored and len(self.anchor[1]) < 10:
            self.anchor[1].append(data[:100])
        if not self.ignored and not self.skip:
            self.parts.append(data)

    def close(self):
        super().close()
        self.flush()


def _match(text, targets, host, today):
    text = re.sub(r"\s+([.,;!])", r"\1", text)
    addr = _ADDRESS.search(text)
    if not addr or addr[1].lower() not in _ROLES or addr[2].lower() != host:
        return None
    email = addr[0].lower()
    # A visible address and actual link destination must agree. No cc, bcc,
    # query parameters, mail relays, redirectors or alternate destinations.
    if targets and targets != ["mailto:" + email]:
        return None
    instruction = text[:addr.start()] + "CHANNEL" + text[addr.end():]
    due = _DUE.search(instruction)
    deadline = None
    if due:
        deadline = _date(due[1])
        if not deadline or not today < deadline <= today + timedelta(days=90):
            return None
        instruction = instruction[:due.start()]
    for service, pattern in _SERVICES.items():
        phrase, count = pattern.subn("SERVICE", instruction)
        if count != 1:
            continue
        if _INVITE.fullmatch(phrase):
            category = "vendor invitation"
        elif deadline and _REQUEST.fullmatch(phrase):
            category = "provider request"
        else:
            continue
        role = addr[1].lower()
        if role == "bids" and not re.search(_INQUIRY, text, re.I):
            return None
        if role in {"estimating", "estimators", "subcontractors", "tradepartners"} and (
                service != "structured cabling" or not re.search(_INQUIRY, text, re.I)):
            return None
        return {"service": service, "category": category, "email": email,
                "deadline": deadline.isoformat() if deadline else None,
                "statement_sha256": hashlib.sha256(text.encode()).hexdigest()}
    return None


class Invitation:
    """One distinct, directly authorized destination across all pages read."""
    def __init__(self, now):
        self.now = _utc(now)
        self.found = {}
        self.unsafe = False
        self.complete = False
        self.exclusion = ""
        self.stats = Counter()

    def reason(self):
        if self.unsafe:
            return self.exclusion or "restricted_terms"
        if not self.found:
            return "no_explicit_invitation"
        return "ambiguous_invitations" if len(self.found) > 1 else "explicit_invitation"

    def _hold(self, reason):
        self.unsafe = True
        self.exclusion = self.exclusion or reason
        key = ("incomplete_sites" if reason in ("page_unavailable", "search_limit")
               else "restricted_sites")
        self.stats[key] = 1

    def _crawl(self, origin, host, fetch):
        """Reprioritize after each page so nested vendor links can outrank About.

        All I/O uses the original PublicPages crawler and its shared robots,
        host pacing, response size and time limits. Never synthesize URLs.
        """
        if not host or p._domain_of(origin) != host or origin not in {
                "https://" + host, "https://www." + host}:
            self._hold("page_unavailable")
            return
        pending = {"": (-1, 0, origin)}
        done = set()
        while pending and len(done) < _MAX_PAGES:
            key = min(pending, key=pending.get)
            rank, depth, url = pending.pop(key)
            done.add(key)
            body = fetch(url)
            if not body:
                self._hold("page_unavailable")
                return
            self.stats["pages_read"] += 1
            if depth > 1:
                self.stats["nested_pages"] += 1
            if rank in (0, 1):
                self.stats["procurement_pages"] += 1
            page = _Page(host)
            page.feed(body)
            page.close()
            if page.restricted:
                self._hold("restricted_terms")
                return
            yield url, page, " ".join(" ".join(page.text).split())
            if not page.follow or len(page.anchors) > 600:
                self._hold("search_limit")
                continue
            for href, label in page.anchors:
                item = _candidate(url, host, href, label)
                if not item:
                    continue
                priority, dest = item
                key = urlsplit(dest).path.rstrip("/")
                if key in done:
                    continue
                if key not in pending and len(pending) >= 48:
                    self._hold("search_limit")
                    break
                if depth >= _MAX_DEPTH:
                    if priority < 2 and key not in pending:
                        self._hold("search_limit")
                    continue
                if key not in pending:
                    self.stats["links_discovered"] += 1
                candidate = (priority, depth + 1, dest)
                pending[key] = min(candidate, pending.get(key, candidate))
        # Missing procurement instructions could contradict a visible invitation.
        if any(rank < 2 for rank, _, _ in pending.values()):
            self._hold("search_limit")

    def pages(self, origin, host, fetch):
        self.complete = False
        for url, page, text in self._crawl(origin, host, fetch):
            yield url, page, text
            # Ordinary weekend hours and copyright years aren't bid closures.
            remainder = re.sub(r"\b(?:saturdays?|sundays?|sat|sun|weekends?)\s*[:–-]?\s*closed\b",
                               "", text, flags=re.I)
            remainder = re.sub(r"(?:©|copyright)\s*(?:©\s*)?20\d\d(?:\s*[-–]\s*20\d\d)?",
                               "", remainder, flags=re.I)
            if self.unsafe:
                continue
            if (len(page.blocks) > 64 or _RESTRICTED.search(remainder) or p._NO_SALES.search(text)
                    or any(_RESTRICTED.search(link) or _RESTRICTED.search(re.sub(r"[-_/]+", " ", link))
                           for link in page.links)):
                self._hold("restricted_terms")
                continue
            for block, links in page.blocks:
                hit = _match(block, links, host, self.now.astimezone(_CENTRAL).date())
                if hit:
                    self.found.setdefault(hit["statement_sha256"], dict(hit, url=url))
                    remainder = remainder.replace(block, "")
            if _OTHER_DATE.search(remainder):
                self._hold("unclear_dates")
        self.complete = True
        if self.result():
            self.stats["invitations"] = 1

    def result(self):
        if not self.complete or self.unsafe or len(self.found) != 1:
            return None
        return next(iter(self.found.values()))


def _digest(contact, notes):
    record = [contact.id, contact.company, contact.name, contact.email, contact.source,
              contact.tags, contact.market, contact.website, contact.address, notes]
    value = json.dumps(record, separators=(",", ":"), sort_keys=True)
    return "business-invitation:v1:" + hashlib.sha256(value.encode()).hexdigest()


def certify(contact, invitation):
    """Only invoked before initial commit. Bind the record, purpose and URL to
    the server's existing authenticated vault, so CRM edits cannot grant access."""
    notes = json.loads(contact.notes)
    notes["invitation"] = invitation
    notes["reasons"][-1] = "One inquiry about " + invitation["service"]
    contact.tags = [contact.tags[0], "campaign:bvtech_acq", TAG]
    contact.status = "prospect"
    notes["receipt"] = crypto.encrypt(_digest(contact, notes))
    contact.notes = json.dumps(notes, ensure_ascii=False)


def _details(contact):
    try:
        notes = json.loads(contact.notes)
        info = notes["invitation"]
        if (info["service"] in _SERVICES
                and info["category"] in ("vendor invitation", "provider request")):
            return info
    except (ValueError, TypeError, KeyError, AttributeError):
        pass
    return {}


def service(contact):
    return _details(contact).get("service", "")


def category(contact):
    return _details(contact).get("category", "")


def _enabled(db, *, require_run=True):
    if os.getenv("PULSE_PROSPECT", "").strip().lower() in {"off", "0", "false", "no"}:
        return False
    row = secure_config.get_platform(db, p._PROVIDER)
    return bool(row.enabled) if row else not require_run


def _fresh(notes, now):
    start = datetime.fromisoformat(notes["reviewed_at"])
    due = notes["invitation"]["deadline"]
    return (timedelta(0) <= now - start < timedelta(hours=VALID_HOURS)
            and (not due or now.astimezone(_CENTRAL).date().isoformat() < due))


def _verified_notes(contact):
    try:
        if TAG not in (contact.tags or []) or contact.source != "scrape" or not _details(contact):
            return None
        notes = json.loads(contact.notes)
        receipt = notes.pop("receipt")
        return notes if crypto.decrypt(receipt) == _digest(contact, notes) else None
    except (AttributeError, TypeError, ValueError, KeyError, OverflowError):
        return None


def eligible(db, contact, now=None):
    """Offline evidence check. Called within the transport's history guard too."""
    try:
        if (contact.status != "prospect" or contact.client_id is not None
                or contact.do_not_contact or contact.last_touch_at
                or not p.in_service_area(contact.market)):
            return False
        notes = _verified_notes(contact)
        return bool(notes and _fresh(notes, _utc(now)) and _enabled(db))
    except (AttributeError, TypeError, ValueError, KeyError, OverflowError):
        return False


def recheck(db, contact, now):
    """Refetch the actual first-party instruction before an attempted inquiry."""
    if not eligible(db, contact, now):
        return False
    try:
        original = _details(contact)
        invitation = Invitation(now)
        pages = p.PublicPages(deadline=time.monotonic() + 12, canonical=True)
        def fetch(url):
            return p._FETCH_PAGE(url, crawler=pages, timeout=4, max_bytes=550_000)
        host = p._domain_of(contact.website)
        for _, _, text in invitation.pages(contact.website, host, fetch):
            if p._NO_SALES.search(text) or p._LARGE.search(text):
                return False
        if invitation.result() != original:
            return False
        db.refresh(contact)
        return (eligible(db, contact, now) and original == _details(contact)
                and outreach_guard.fingerprint(contact.email) not in
                outreach_guard.holds(db, now, allow_invited=True))
    except Exception:
        return False


def automate(db, now):
    """Scheduled research only. Actual delivery stays in the shared mail guard."""
    return {"qualified": 0, "held": 0, "services": {}, **p.discover_daily(db, now, automatic=True)}


def snapshot(db):
    row = secure_config.get_platform(db, p._PROVIDER)
    config = (row.config if row else None) or {}
    result = config.get("last_result") or {}
    now = _utc()
    local = now.astimezone(_CENTRAL)
    windows = p.daily_windows(local.date())
    sizes = Counter(window["region"] for window in windows)
    coverage = [dict(id=m, region=region, windows=sizes[region],
                     **{k: p.MARKETS[m][k] for k in ("name", "lat", "lng")})
                for region, group in p.REGIONS.items() for m in group]
    completed = config.get("daily_windows") or {}
    today = ([completed[str(i)] for i in range(len(windows)) if str(i) in completed]
             if config.get("window_day") == local.date().isoformat() else [])
    services = Counter()
    active, expired = [], 0
    for contact in db.query(p.CrmContact).filter(p.CrmContact.source == "scrape").yield_per(250):
        notes = _verified_notes(contact)
        if not notes:
            continue
        services[notes["invitation"]["service"]] += 1
        if (contact.status == "prospect" and not contact.do_not_contact
                and not contact.last_touch_at and contact.client_id is None):
            if _fresh(notes, now):
                active.append(outreach_guard.fingerprint(contact.email))
            else:
                expired += 1
    blocked = outreach_guard.holds(db, now, allow_invited=True) if active else set()
    pending = sum(address not in blocked for address in active)
    return {"enabled": _enabled(db, require_run=False), "qualified": sum(services.values()), "pending": pending,
            "expired": expired, "held": result.get("held", 0), "services": dict(services),
            "blocked": len(active) - pending,
            "last_result": result, "max_daily": MAX_DAILY, "valid_hours": VALID_HOURS,
            "coverage": coverage, "windows": windows, "today": today,
            "markets": len(p.AUTOMATIC_MARKETS), "sectors": len(p.OSM_SELECTORS) - 1,
            "rules": ["Explicit IT invitation on the company site", "Published procurement address",
                      "One inquiry per organization", "Verify the request again before sending"]}
