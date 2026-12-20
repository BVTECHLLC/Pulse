"""PUBLIC free-tools API — the server-side half of bvtech.org/tools/.

Unauthenticated by design (the tools are a public good), so every endpoint is
hardened instead: strict per-IP rate limiting, an SSRF guard that refuses
private/reserved targets, tight timeouts, and CORS pinned to bvtech.org.
Nothing here touches the database or the authenticated app surface.
"""
import ipaddress
import re
import socket
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ...core.db import get_db

router = APIRouter(prefix="/api/public-tools", tags=["public-tools"])

_ALLOWED_ORIGINS = {"https://bvtech.org", "https://www.bvtech.org"}
_RATE: dict = {}          # ip -> [window_start, count]
_RATE_MAX = 20            # requests / minute / ip


def _cors(request: Request, resp: Response) -> None:
    origin = request.headers.get("origin", "")
    if origin in _ALLOWED_ORIGINS:
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Vary"] = "Origin"


def _limited(request: Request) -> bool:
    ip = (request.headers.get("cf-connecting-ip")
          or (request.client.host if request.client else "?"))
    now = time.time()
    win = _RATE.get(ip)
    if not win or now - win[0] > 60:
        _RATE[ip] = [now, 1]
        if len(_RATE) > 10000:      # bounded memory
            _RATE.clear()
        return False
    win[1] += 1
    return win[1] > _RATE_MAX


def _safe_host(host: str) -> str | None:
    """Validate a user-supplied hostname and refuse anything that resolves to
    private/reserved space (SSRF guard). Returns the cleaned hostname."""
    host = (host or "").strip().lower()
    host = re.sub(r"^[a-z]+://", "", host).split("/")[0].split(":")[0]
    if not re.fullmatch(r"[a-z0-9.-]{3,253}", host) or ".." in host:
        return None
    try:
        infos = socket.getaddrinfo(host, None)
    except OSError:
        return None
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if (ip.is_private or ip.is_loopback or ip.is_link_local
                or ip.is_reserved or ip.is_multicast or ip.is_unspecified):
            return None
    return host


class _NoAutoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None                      # surface 3xx to _fetch_public instead


_OPENER = urllib.request.build_opener(_NoAutoRedirect)
_UA = "BVTech-SiteCheck/1.1 (+https://bvtech.org/tools/)"


def _fetch_public(host: str, *, max_bytes: int = 0, hops: int = 3):
    """GET https://host/ -> (final_url, status, headers, body_bytes).

    v1.94: redirects are followed MANUALLY and the SSRF guard re-runs on every
    hop. urllib's default handler followed them silently, so a public site that
    302'd to an internal address walked straight past _safe_host (which only
    vetted the first hostname). Header names are lower-cased; Set-Cookie keeps
    every value as a list."""
    url = f"https://{host}/"
    for _ in range(hops + 1):
        req = urllib.request.Request(url, headers={"User-Agent": _UA})
        try:
            r = _OPENER.open(req, timeout=8)
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308):
                nxt = urllib.parse.urljoin(url, e.headers.get("Location") or "")
                p = urllib.parse.urlsplit(nxt)
                e.close()
                if p.scheme not in ("http", "https") or not _safe_host(p.hostname or ""):
                    raise OSError("redirect to a non-public address refused")
                url = nxt
                continue
            r = e                        # 4xx/5xx still carry headers worth reading
        with r:
            hdrs: dict = {}
            for k, v in r.headers.items():
                k = k.lower()
                if k == "set-cookie":
                    hdrs.setdefault(k, []).append(v)
                else:
                    hdrs[k] = v
            body = r.read(max_bytes) if max_bytes else b""
            return url, r.getcode(), hdrs, body
    raise OSError("too many redirects")


def _guard(request: Request, resp: Response, host: str | None = None):
    """Shared preamble -> error dict or None. Also sets CORS headers."""
    _cors(request, resp)
    if _limited(request):
        return {"error": "rate limit: 20 requests/minute — try again shortly"}
    if host is not None and not _safe_host(host):
        return {"error": "that doesn't look like a public hostname"}
    return None


@router.options("/{rest:path}", include_in_schema=False)
def _preflight(rest: str, request: Request, resp: Response):
    _cors(request, resp)
    # v1.95: POST too — /lead is a POST, and a JSON POST from bvtech.org is
    # preflighted; with only GET allowed the browser blocked it.
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "content-type"
    resp.headers["Access-Control-Max-Age"] = "86400"
    return {}


async def _optout_input(request: Request) -> dict:
    """Avoid echoing rejected addresses/tokens in validation errors."""
    try:
        data = await request.json()
        if isinstance(data, dict):
            return data
    except ValueError:
        pass
    return {}


def _private_response(resp: Response) -> None:
    resp.headers["Cache-Control"] = "private, no-store"
    resp.headers["X-Robots-Tag"] = "noindex, nofollow"


def save_optout(db, token, email, source):
    from ...services import suppression
    if not isinstance(token, (str, type(None))):
        return 400
    if token:
        email = suppression.email_from_token(token)
    if not isinstance(email, str) or not suppression.valid_email(email):
        return 400
    try:
        return 200 if suppression.suppress(db, email, source=source) else 503
    except Exception:
        db.rollback()
        return 503


@router.post("/unsubscribe")
def unsubscribe(request: Request, resp: Response, body: dict = Depends(_optout_input),
                db: Session = Depends(get_db)):
    """JSON compatibility endpoint for previously deployed public pages."""
    _private_response(resp)
    _cors(request, resp)
    if not body.get("token") and _limited(request):
        resp.status_code = 429
        return {"ok": False, "error": "Please wait a minute and try again."}
    resp.status_code = save_optout(db, body.get("token"), body.get("email"), "public_unsubscribe")
    if resp.status_code != 200:
        return {"ok": False, "error": "Please try again at https://portal.bvtech.org/unsubscribe"}
    return {"ok": True, "message": "You have unsubscribed from BVTech marketing emails."}


async def _oneclick_marker(request: Request) -> bool:
    """Support both RFC 8058 encodings and the legacy empty signed POST."""
    try:
        if not await request.body():
            return True
        async with request.form(max_files=0, max_fields=1) as data:
            return data.multi_items() == [("List-Unsubscribe", "One-Click")]
    except Exception:
        return False


@router.post("/unsubscribe/oneclick")
def unsubscribe_oneclick(resp: Response, token: str = "", marker: bool = Depends(_oneclick_marker),
                         db: Session = Depends(get_db)):
    """No login, cookies, redirects, CORS, or shared mail-provider IP limit."""
    _private_response(resp)
    resp.status_code = save_optout(db, token.strip(), None, "list_unsubscribe_oneclick") if marker else 400
    return {"ok": resp.status_code == 200}


@router.get("/whoami")
def whoami(request: Request, resp: Response):
    """What's-my-IP: echo the caller's public address and user agent."""
    err = _guard(request, resp)
    if err:
        return err
    return {"ip": (request.headers.get("cf-connecting-ip")
                   or (request.client.host if request.client else "unknown")),
            "user_agent": request.headers.get("user-agent", "")[:300]}


@router.get("/ssl-check")
def ssl_check(host: str, request: Request, resp: Response):
    """Live TLS certificate report for any public HTTPS host."""
    err = _guard(request, resp, host)
    if err:
        return err
    h = _safe_host(host)
    try:
        ctx = ssl.create_default_context()
        with socket.create_connection((h, 443), timeout=6) as sock:
            with ctx.wrap_socket(sock, server_hostname=h) as tls:
                cert = tls.getpeercert()
                proto = tls.version()
        exp = datetime.strptime(cert["notAfter"], "%b %d %H:%M:%S %Y %Z"
                                ).replace(tzinfo=timezone.utc)
        days = (exp - datetime.now(timezone.utc)).days
        sans = [v for k, v in cert.get("subjectAltName", ()) if k == "DNS"][:25]
        issuer = {k: v for pair in cert.get("issuer", ()) for k, v in pair}
        subject = {k: v for pair in cert.get("subject", ()) for k, v in pair}
        return {"host": h, "valid": True, "tls_version": proto,
                "subject": subject.get("commonName", ""),
                "issuer": issuer.get("organizationName")
                or issuer.get("commonName", ""),
                "not_after": exp.isoformat(), "days_left": days,
                "sans": sans,
                "verdict": ("expired" if days < 0 else "critical" if days <= 7
                            else "warning" if days <= 30 else "ok")}
    except ssl.SSLCertVerificationError as e:
        return {"host": h, "valid": False,
                "error": f"certificate failed verification: {e.verify_message or e}"[:200]}
    except OSError as e:
        return {"host": h, "valid": False,
                "error": f"could not reach {h}:443 ({e})"[:200]}


@router.get("/dns-check")
def dns_check(domain: str, request: Request, resp: Response):
    """Email-security posture for a domain: MX, SPF, DMARC (+ verdicts)."""
    err = _guard(request, resp, domain)
    if err:
        return err
    d = _safe_host(domain)
    import dns.resolver  # dnspython

    def q(name, rtype):
        try:
            return [r.to_text().strip('"') for r in
                    dns.resolver.resolve(name, rtype, lifetime=5)]
        except Exception:  # noqa: BLE001
            return []
    mx = q(d, "MX")
    txt = q(d, "TXT")
    spf = next((t for t in txt if t.lower().startswith("v=spf1")), "")
    dmarc = next((t for t in q(f"_dmarc.{d}", "TXT")
                  if t.lower().startswith("v=dmarc1")), "")
    pol = (re.search(r"\bp=(\w+)", dmarc or "") or [None, ""])[1]
    checks = [
        {"name": "MX records", "ok": bool(mx),
         "detail": f"{len(mx)} mail server(s)" if mx else "no MX — domain can't receive mail"},
        {"name": "SPF", "ok": bool(spf),
         "detail": spf[:120] if spf else "missing — anyone can spoof this domain's mail"},
        {"name": "SPF strictness", "ok": spf.endswith("-all"),
         "detail": "hard fail (-all)" if spf.endswith("-all")
         else "soft/none — spoofed mail may still land" if spf else "n/a"},
        {"name": "DMARC", "ok": bool(dmarc),
         "detail": dmarc[:120] if dmarc else "missing — no policy for auth failures"},
        {"name": "DMARC enforcement", "ok": pol in ("quarantine", "reject"),
         "detail": f"p={pol}" if pol else "n/a"},
    ]
    score = sum(1 for c in checks if c["ok"])
    return {"domain": d, "checks": checks, "score": score, "out_of": len(checks),
            "grade": "A" if score == 5 else "B" if score == 4 else
            "C" if score == 3 else "D" if score == 2 else "F"}


_SEC_HEADERS = [
    ("strict-transport-security", "HSTS", "forces HTTPS on every future visit"),
    ("content-security-policy", "CSP", "blocks injected scripts (XSS)"),
    ("x-content-type-options", "X-Content-Type-Options", "stops MIME sniffing"),
    ("x-frame-options", "X-Frame-Options", "stops clickjacking iframes"),
    ("referrer-policy", "Referrer-Policy", "limits URL leakage to other sites"),
    ("permissions-policy", "Permissions-Policy", "limits camera/mic/geo access"),
]


@router.get("/headers-check")
def headers_check(host: str, request: Request, resp: Response):
    """Security-header report card for any public site (HEAD-ish GET)."""
    err = _guard(request, resp, host)
    if err:
        return err
    h = _safe_host(host)
    try:
        t0 = time.time()
        _url, status, got, _ = _fetch_public(h)
        ms = int((time.time() - t0) * 1000)
    except OSError as e:
        return {"host": h, "error": f"could not fetch https://{h}/ ({e})"[:200]}
    checks = [{"header": label, "ok": key in got, "why": why,
               "value": got.get(key, "")[:140]}
              for key, label, why in _SEC_HEADERS]
    score = sum(1 for c in checks if c["ok"])
    return {"host": h, "status": status, "response_ms": ms, "checks": checks,
            "score": score, "out_of": len(checks),
            "grade": "A" if score >= 6 else "B" if score == 5 else
            "C" if score == 4 else "D" if score >= 2 else "F"}


@router.get("/php2shell-check")
def php2shell_check(host: str, request: Request, resp: Response):
    """v1.94 Is this site exposed to PHP2Shell (CVE-2026-109618/109619)?
    Passive: one ordinary homepage GET, the same request any browser makes —
    reads the PHP version a site advertises (X-Powered-By/Server), PHP session
    cookies and CMS fingerprints. Never sends an exploit payload."""
    from ...services import php2shell
    err = _guard(request, resp, host)
    if err:
        return err
    h = _safe_host(host)
    try:
        final_url, status, got, body = _fetch_public(h, max_bytes=256 * 1024)
    except OSError as e:
        return {"host": h, "error": f"could not fetch https://{h}/ ({e})"[:200]}
    out = php2shell.report(h, got, body.decode("utf-8", "replace"))
    out.update(status=status, final_url=final_url[:200])
    return out


# --------------------------------------------------------------------------- #
# v1.62 LEAD CAPTURE — turn free-tool traffic into pipeline.
#
# The 24 tools on bvtech.org draw real local businesses running real checks
# (SSL expiry, breached passwords, the Security Scoreboard). Until now every
# one of them left anonymously. This optional endpoint - "email me my full
# report" - lands the visitor in the CRM as an INBOUND lead (higher intent
# than any cold scrape), tagged with the tool they used and what it found, so
# the outbound engine follows up automatically. DB work is lazy-imported so
# the rest of this module stays database-free by design.
# --------------------------------------------------------------------------- #
import json as _json_lc
from urllib import request as _urlreq_lc

_EMAIL_RE = re.compile(r"[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}", re.I)
_LEAD_RATE: dict = {}
_LEAD_MAX = 5             # lead submissions / 10 min / ip (anti-abuse)


def _lead_limited(request: Request) -> bool:
    ip = (request.headers.get("cf-connecting-ip")
          or (request.client.host if request.client else "?"))
    now = time.time()
    win = _LEAD_RATE.get(ip)
    if not win or now - win[0] > 600:
        _LEAD_RATE[ip] = [now, 1]
        if len(_LEAD_RATE) > 10000:
            _LEAD_RATE.clear()
        return False
    win[1] += 1
    return win[1] > _LEAD_MAX


@router.get("/answers-trending")
def answers_trending(request: Request, resp: Response):
    """PUBLIC, read-only feed of trending BVTech Answers questions for the
    Explore widget (proxied same-origin by the site Worker). Moderated content
    only; no bodies, just titles + links into the portal."""
    _cors(request, resp)
    if _limited(request):
        return {"items": [], "ask_url": "https://portal.bvtech.org/answers"}
    from ...core.db import SessionLocal
    from ...services import answers as _ans
    db = SessionLocal()
    try:
        out = _ans.public_trending(db, limit=6)
    except Exception:  # noqa: BLE001
        out = {"items": [], "ask_url": "https://portal.bvtech.org/answers", "total": 0}
    finally:
        db.close()
    resp.headers["Cache-Control"] = "public, max-age=120"
    return out


_KEV_CACHE: dict = {"at": 0.0, "items": []}


@router.get("/kev")
def kev_latest(request: Request, resp: Response):
    """PUBLIC, read-only: the most recently ADDED actively-exploited CVEs from
    CISA's Known Exploited Vulnerabilities catalog, for the Explore 'Active
    Threats' widget (proxied same-origin by the site Worker). The full catalog
    fetch is heavy, so it is cached in-process for an hour."""
    _cors(request, resp)
    import time as _t
    now = _t.time()
    if now - _KEV_CACHE["at"] > 3600 or not _KEV_CACHE["items"]:
        try:
            from ...services import jp_site as _jp
            vulns = sorted(_jp._KEV_FEED(), key=lambda v: v.get("dateAdded", ""), reverse=True)[:8]
            _KEV_CACHE["items"] = [{
                "cve": v.get("cveID"), "vendor": v.get("vendorProject"),
                "product": v.get("product"),
                "name": (v.get("vulnerabilityName") or "")[:90],
                "added": v.get("dateAdded"),
                "ransomware": (v.get("knownRansomwareCampaignUse") or "").strip().lower() == "known",
            } for v in vulns if v.get("cveID")]
            _KEV_CACHE["at"] = now
        except Exception:  # noqa: BLE001 — keep any stale cache; widget hides if empty
            pass
    resp.headers["Cache-Control"] = "public, max-age=1800"
    return {"items": _KEV_CACHE["items"],
            "source": "CISA Known Exploited Vulnerabilities Catalog",
            "source_url": "https://www.cisa.gov/known-exploited-vulnerabilities-catalog"}


@router.get("/threat-feed")
def threat_feed_public(request: Request, resp: Response):
    """PUBLIC, read-only: live edge-threat telemetry for bvtech.org's Threat Map.
    Served from Pulse's OWN data (honeypot trips, 404 bot-probes, failed logins)
    plus Cloudflare analytics when a token is stored — so the map is fed by
    infrastructure we control, not a stray Worker token. CORS-pinned; the snapshot
    is self-healing and never 500s. (v1.147)"""
    _cors(request, resp)
    from ...core.db import SessionLocal
    from ...services import threat_feed
    db = SessionLocal()
    try:
        data = threat_feed.snapshot(db)
    except Exception:  # noqa: BLE001 — the map must always get a valid payload
        data = {"failed_logins_24h": 0, "honeypot_hits": 0, "bot_traffic": 0,
                "malware_probes": 0, "total_24h": 0, "feed": [],
                "source": "BVTech telemetry", "updated": None}
    finally:
        db.close()
    resp.headers["Cache-Control"] = "public, max-age=60"
    return data


@router.get("/threat-stats")
def threat_stats_public(request: Request, resp: Response):
    """PUBLIC live counters for bvtech.org/cyber-range — the 'attacks blocked /
    countries probing' numbers. Fed by the SAME real Pulse telemetry as the Threat
    Map (honeypot trips, bot 404-probes, failed logins, + Cloudflare edge when a
    token is set), so they're live, not stock. Never 500s; rangers/challenges are
    left to the page's own values when a live source isn't wired. (v1.164)"""
    _cors(request, resp)
    from ...core.db import SessionLocal
    from ...services import threat_feed
    probes = countries = 0
    db = SessionLocal()
    try:
        snap = threat_feed.snapshot(db)
        probes = int(snap.get("total_24h") or 0)
        countries = len(snap.get("origins") or [])
    except Exception:  # noqa: BLE001 — the counter must always get a number
        probes, countries = 0, 0
    finally:
        db.close()
    resp.headers["Cache-Control"] = "public, max-age=60"
    return {"probes24h": probes, "countries": countries}


# --------------------------------------------------------------------------- #
# NEON BREACH — live daily arcade (server-authoritative leaderboard). (v1.166)
# --------------------------------------------------------------------------- #
class _ArenaScoreIn(BaseModel):
    handle: str | None = None
    score: int = 0
    token: str = ""
    seconds: float = 0


@router.get("/arena/today")
def arena_today(request: Request, resp: Response, beat: str = ""):
    """Today's shared seed + the live global top-10 + how many are breaching now."""
    _cors(request, resp)
    from ...core.db import SessionLocal
    from ...services import arena
    db = SessionLocal()
    try:
        out = arena.today(db, beat=(beat or None))
    except Exception:  # noqa: BLE001 — the game must always get a payload
        out = {"day": "", "seed": 1, "token": "", "playing": 0, "top": [], "plays": 0}
    finally:
        db.close()
    resp.headers["Cache-Control"] = "no-store"
    return out


@router.post("/arena/score")
def arena_score(body: _ArenaScoreIn, request: Request, resp: Response):
    """Submit a run. Server-validated (signed token + plausibility) — the client
    is never trusted with the leaderboard."""
    _cors(request, resp)
    if _limited(request):
        return {"ok": False, "reason": "slow down a second and try again"}
    from ...core.db import SessionLocal
    from ...services import arena
    db = SessionLocal()
    try:
        out = arena.submit(db, body.handle or "anon", body.score, body.token,
                           body.seconds)
    except Exception as e:  # noqa: BLE001
        out = {"ok": False, "reason": "server error: " + str(e)[:80]}
    finally:
        db.close()
    return out


@router.post("/notfound")
async def report_notfound(request: Request, resp: Response):
    """The bvtech.org 404 page reports the path it couldn't find here (relayed
    by the site Worker). We aggregate counts per path so Pulse's site scan can
    see which links are broken in the wild and 301 or fix them. Fire-and-forget,
    bounded, never trusts the body beyond short strings."""
    _cors(request, resp)
    if _limited(request):
        return {"ok": True}                       # silently drop floods
    try:
        body = await request.json()
    except Exception:  # noqa: BLE001
        return {"ok": True}
    path = str(body.get("path") or "").strip()[:200]
    if not path.startswith("/") or re.search(r"""[<>"'`]""", path):
        return {"ok": True}
    ref = str(body.get("ref") or "").strip()[:200]
    from ...core.db import SessionLocal
    from ...services import secure_config
    db = SessionLocal()
    try:
        conn = secure_config.get_platform(db, "bvtech_404")
        raw = dict((conn.config if conn else None) or {})
        hits = dict(raw.get("hits") or {})
        row = hits.get(path) or {"count": 0, "ref": ref}
        row["count"] = int(row.get("count", 0)) + 1
        row["last"] = datetime.now(timezone.utc).isoformat()
        if ref:
            row["ref"] = ref
        hits[path] = row
        if len(hits) > 500:                       # keep the busiest 500 paths
            hits = dict(sorted(hits.items(), key=lambda kv: kv[1].get("count", 0),
                               reverse=True)[:500])
        secure_config.upsert_platform(db, "bvtech_404", "bvtech.org 404s", "Telemetry",
                                      {"hits": hits})
    except Exception:  # noqa: BLE001
        db.rollback()
    finally:
        db.close()
    return {"ok": True}


@router.post("/lead")
async def capture_lead(request: Request, resp: Response):
    """Public lead intake from the free tools. Body: {email, name?, company?,
    tool, result?, consent?}. Creates/updates a CRM inbound lead and notifies
    staff. Best-effort + safe: never leaks whether an email already existed."""
    _cors(request, resp)
    if _lead_limited(request):
        return {"ok": False, "error": "Too many submissions - try again in a few minutes."}
    try:
        body = await request.json()
    except Exception:  # noqa: BLE001
        body = {}
    if not isinstance(body, dict):
        return {"ok": False, "error": "Please check the form and try again."}
    # Human check: self-hosted proof-of-work + honeypot (no third party). Blocks
    # bots that POST this endpoint directly without running the page's bvHuman
    # script. Fails closed; the message is intentionally generic.
    from ...services import captcha as _captcha
    _human, _why = _captcha.verify(body)
    if not _human:
        # Count the bot trip for the live Threat Map (best-effort, self-contained).
        try:
            from ...core.db import SessionLocal as _SL
            from ...services import threat_feed as _tf
            _d = _SL(); _tf.record(_d, "honeypot"); _d.close()
        except Exception:  # noqa: BLE001
            pass
        return {"ok": False, "error": "We couldn't verify your browser. "
                "Please reload the page and submit again, or email help@bvtech.org."}
    email = str(body.get("email") or "").strip().lower()[:255]
    from ...services import email_guard as _eg
    _eok, _ereason = _eg.check(email)
    if not _eok:
        return {"ok": False, "error": (
            "Please use a permanent email address — temporary/disposable inboxes "
            "aren't accepted." if _ereason == "disposable"
            else "Please enter a valid email address.")}
    name = str(body.get("name") or "").strip()[:200] or None
    company = str(body.get("company") or "").strip()[:200] or None
    tool = str(body.get("tool") or "free tool").strip()[:80]
    result = str(body.get("result") or "").strip()[:400] or None
    ip = (request.headers.get("cf-connecting-ip")
          or (request.client.host if request.client else "?"))

    from ...core.db import SessionLocal
    from ...models import CrmContact, Notification
    from ...services import crm, suppression
    from sqlalchemy import func
    db = SessionLocal()
    try:
        existing = (db.query(CrmContact)
                    .filter(func.lower(CrmContact.email) == email).first())
        consent = body.get("consent") is True
        blocked = suppression.is_suppressed(db, email)
        # A report or callback request is not permission to run a sequence.
        # Never revive a stopped contact, even when this form says consent.
        note = f"Used the {tool} at bvtech.org" + (f" - result: {result}" if result else "")
        is_new = existing is None
        if existing is None:
            contact = CrmContact(
                name=name or email.split("@")[0], email=email, company=company,
                source="tool", status="review", score=72, market=None,
                do_not_contact=blocked or not consent,
                tags=["Website Tool Lead", tool], notes=note)
            db.add(contact)
            db.flush()
        else:
            contact = existing
            if blocked:
                contact.do_not_contact = True
        crm.log_activity(db, contact, "tool", subject=f"Tool: {tool}",
                         body=(note + f" (ip {ip})")[:1000], direction="inbound",
                         meta={"campaign": "inbound_tool", "tool": tool,
                               "marketing_consent": consent}, commit=False)
        try:
            db.add(Notification(
                client_id=None, target_user_id=None, kind="content",
                severity="info",
                message=(f"🌐 New inbound lead from the {tool}: {email}"
                         + (f" ({company})" if company else "")
                         + (f" - {result}" if result else "")
                         + (". Existing contact. Keep current outreach preferences." if not is_new else "."))[:1000]))
        except Exception:  # noqa: BLE001
            pass
        db.commit()

        # Staff receive the requested result/callback details above. Do not
        # relay submitted text to an arbitrary mailbox or start a campaign.
        return {"ok": True, "emailed": False,
                "message": "Your request reached the BVTech team."}
    except Exception as e:  # noqa: BLE001
        db.rollback()
        return {"ok": False, "error": "Something went wrong saving that - please try again."}
    finally:
        db.close()
