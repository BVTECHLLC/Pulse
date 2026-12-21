"""v1.89 SEO / AEO / GEO daily automation — make every site rank in search
engines AND get cited by AI answer engines (ChatGPT, Perplexity, Google AI
Overviews, Claude), hands-free, at $0 LLM cost.

Runs once per day per CONNECTED site (gated on jp_site config, so it no-ops
cleanly while a GitLab token is missing). Every step is best-effort and wrapped
so it can NEVER break the heartbeat. Three pillars:

  * SEO  — IndexNow submissions for connected websites. A 200/202 response
    acknowledges a submission only. Crawling and indexing remain unverified.
  * AEO  — existing robots.txt access policy stays under site control.
  * GEO  — an optional llms.txt directory summarizes the site's public pages.

Site maintainers can opt out per file by adding a standalone comment:
  # pulse:preserve            in robots.txt
  <!-- pulse:preserve -->     in llms.txt
This leaves IndexNow and the rest of the scheduled job running.

Deterministic throughout — no paid tokens spent. The HTTP call is seam-injected
(``_HTTP_FN``) for offline tests.
"""
from __future__ import annotations

import json
import secrets as _secrets
from collections.abc import Callable
from datetime import datetime, timezone
from urllib import error as _urlerror
from urllib.parse import urlsplit
from urllib import request as _urlrequest

from sqlalchemy.orm import Session

from . import secure_config

PROVIDER = "seo_boost"
SITES = ("bvtech", "jp", "txplants")
INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow"

# Used only to bootstrap a missing robots.txt, never to override existing rules.
AI_CRAWLERS = (
    "GPTBot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User",
    "ClaudeBot", "Claude-Web", "anthropic-ai", "Google-Extended", "Googlebot",
    "Bingbot", "Applebot", "Applebot-Extended", "CCBot", "Amazonbot",
    "DuckAssistBot", "cohere-ai", "Meta-ExternalAgent", "YouBot",
)

# Per-site public identity used to write llms.txt (the GEO summary file).
SEO_PROFILE = {
    "bvtech": {
        "name": "BVTech",
        "tagline": "Managed IT services & cybersecurity for Texas small businesses",
        "summary": ("BVTech LLC is a Texas-based managed IT services provider "
                    "(MSP) and cybersecurity company serving small and mid-sized "
                    "businesses in Houston, Austin, San Antonio, Sugar Land and "
                    "across Texas. Services include managed IT support, "
                    "cybersecurity, Microsoft 365 and cloud, compliance (HIPAA, "
                    "PCI, CMMC), backup and disaster recovery, and vCIO/IT "
                    "strategy. BVTech bills flat-rate, responds fast with real "
                    "technicians, and publishes a daily CISA Known-Exploited-"
                    "Vulnerabilities (KEV) threat feed."),
        "services": ["Managed IT support & helpdesk", "Cybersecurity",
                     "Microsoft 365 & cloud", "Compliance (HIPAA, PCI, CMMC)",
                     "Backup & disaster recovery", "vCIO / IT strategy"],
        "areas": [("Managed IT in Houston", "/managed-it-houston/"),
                  ("Managed IT in Austin", "/managed-it-austin/"),
                  ("Managed IT in San Antonio", "/managed-it-san-antonio/")],
        "links": [("Blog", "/blog/"), ("Services", "/services"),
                  ("Why BVTech", "/why-us"), ("Contact", "/contact"),
                  ("Book a consultation", "/book"),
                  ("Explore — the fun side of tech", "/explore/"),
                  ("Free IT & security tools", "/tools/"),
                  ("Password Strength Checker (free, private)", "/tools/password-strength/"),
                  ("Secure Password Generator (free, private)", "/tools/password-generator/"),
                  ("Subnet / CIDR Calculator (free)", "/tools/subnet-calculator/"),
                  ("What's My IP (free)", "/tools/whats-my-ip/"),
                  ("BVTech Cyber Academy (free, with certificates)", "/academy/")],
    },
    "jp": {
        "name": "Jordan Polasek",
        "tagline": "Texas IT & cybersecurity writing for small-business owners",
        "summary": ("Jordan Polasek writes practical IT, cybersecurity, and "
                    "cloud guidance for Texas small-business owners — plain-"
                    "English advice on protecting and modernizing a business."),
        "links": [("Articles", "/blog/"), ("About", "/about")],
    },
    "txplants": {
        "name": "TX-Plants",
        "tagline": "Texas native plants, homesteading & self-reliance",
        "summary": ("TX-Plants is a Texas gardening and homesteading resource: "
                    "native and edible plants, foraging, land stewardship, and "
                    "practical self-reliance for the Texas climate."),
        "links": [("Blog", "/blog/"), ("Plant guides", "/blog/")],
    },
}


# --------------------------------------------------------------------------- #
# Config helpers
# --------------------------------------------------------------------------- #
def get_config(db: Session) -> dict:
    conn = secure_config.get_platform(db, PROVIDER)
    raw = dict((conn.config if conn else None) or {})
    return {
        "enabled": bool(raw.get("enabled", True)),   # on by default; no-ops until a site connects
        "indexnow_ids": dict(raw.get("indexnow_ids") or {}),          # per-site IndexNow key
        "last": dict(raw.get("last") or {}),          # per-site last-run ISO date
        "_raw": raw,
    }


def save_config(db: Session, **fields) -> dict:
    cur = get_config(db)["_raw"]
    cur.update({k: v for k, v in fields.items() if v is not None})
    secure_config.upsert_platform(db, PROVIDER, "SEO/AEO/GEO Autopilot", "Growth", cur)
    return cur


def _indexnow_key(db: Session, site: str) -> str:
    cfg = get_config(db)
    keys = cfg["indexnow_ids"]
    if not keys.get(site):
        keys[site] = _secrets.token_hex(16)   # 32 hex chars — IndexNow spec
        save_config(db, indexnow_ids=keys)
    return keys[site]


# --------------------------------------------------------------------------- #
# HTTP (seam-injected for tests)
# --------------------------------------------------------------------------- #
def _http_post(url: str, payload: dict) -> int:
    data = json.dumps(payload).encode()
    req = _urlrequest.Request(url, data=data, method="POST", headers={
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": "BVTech-OpsPilot-SEO"})
    try:
        with _urlrequest.urlopen(req, timeout=15) as r:
            return r.status
    except _urlerror.HTTPError as e:
        return e.code
    except Exception:  # noqa: BLE001 — network blip: report as 0, retry tomorrow
        return 0


_HTTP_FN = _http_post   # test seam


# --------------------------------------------------------------------------- #
# File builders (deterministic — no LLM, no paid tokens)
# --------------------------------------------------------------------------- #
def _host(site_url: str) -> str:
    return site_url.split("://", 1)[-1].strip("/")


def build_llms_txt(site: str, now: datetime) -> str:
    """Optional directory of public pages for sites without a curated version."""
    from . import jp_site
    prof = SEO_PROFILE[site]
    base = jp_site.SITES[site]["site"].rstrip("/")
    lines = [f"# {prof['name']}", "", f"> {prof['tagline']}", "",
             prof["summary"], ""]
    if prof.get("services"):
        lines += ["## Services", ""]
        lines += [f"- {s}" for s in prof["services"]]
        lines.append("")
    if prof.get("areas"):
        lines += ["## Service areas", ""]
        for label, path in prof["areas"]:
            url = path if path.startswith("http") else base + path
            lines.append(f"- [{label}]({url})")
        lines.append("")
    lines += ["## Key pages", ""]
    for label, path in prof["links"]:
        url = path if path.startswith("http") else base + path
        lines.append(f"- [{label}]({url})")
    lines += ["", "## Sitemap", "", f"- [Full sitemap]({base}/sitemap.xml)", "",
              f"_Last updated {now.date().isoformat()}._", ""]
    return "\n".join(lines)


def _preserved(path: str, existing: str | None) -> bool:
    marker = {"robots.txt": "# pulse:preserve", "llms.txt": "<!-- pulse:preserve -->"}.get(path)
    return bool(marker and existing and any(
        line.strip().lstrip("\ufeff") == marker for line in existing.splitlines()))


def build_robots_txt(site: str, existing: str | None) -> str:
    """Never add a specific bot group to a site's existing wildcard policy."""
    from . import jp_site
    if existing is not None and _preserved("robots.txt", existing):
        return existing
    base = jp_site.SITES[site]["site"].rstrip("/")
    sitemap_line = f"Sitemap: {base}/sitemap.xml"
    cur = (existing or "").rstrip()
    additions = []
    if existing is None:
        block = ["# Welcomes search + AI answer engines (added by BVTech OpsPilot)"]
        for bot in AI_CRAWLERS:
            block.append(f"User-agent: {bot}\nAllow: /")
        additions.append("\n\n".join(block))
    if "Sitemap:" not in cur:
        additions.append(sitemap_line)
    if not additions:
        return existing if existing is not None else cur + "\n"
    base_txt = (cur + "\n\n") if cur else ""
    return base_txt + "\n\n".join(additions) + "\n"


# --------------------------------------------------------------------------- #
# Daily pass
# --------------------------------------------------------------------------- #
def _ensure_file(ops: dict, path: str, content: str | Callable[[str | None], str]) -> str:
    """Create or update a root file only when its content actually changed."""
    cur = ops["fetch"](path)
    if _preserved(path, cur):
        return "preserved"
    # Compute robots changes against the same read used to choose create/update.
    # A failed first read must never turn into an update with default Allow rules.
    if callable(content):
        content = content(cur)
    if cur is not None and cur.strip() == content.strip():
        return "unchanged"
    ops["commit"](path, content, f"seo: refresh {path} (via Pulse)", cur is not None)
    return "updated" if cur is not None else "created"


def run_for_site(db: Session, site: str, now: datetime,
                 new_urls: list[str] | None = None) -> dict:
    from . import jp_site
    cfg = jp_site.get_config(db, site)
    if not cfg.get("configured"):
        return {"ran": False, "reason": "not_connected"}
    meta = jp_site.SITES[site]
    base = meta["site"].rstrip("/")
    ops = jp_site._repo_ops(cfg)
    out: dict = {"ran": True}
    # 1) IndexNow key file at the site root
    key = _indexnow_key(db, site)
    key_path = f"{key}.txt"
    try:
        if ops["fetch"](key_path) is None:
            ops["commit"](key_path, key, "seo: IndexNow key (via Pulse)", False)
        out["indexnow_key"] = "ready"
    except Exception as e:  # noqa: BLE001
        out["indexnow_key"] = f"error: {str(e)[:80]}"
    # 2) llms.txt (GEO) + robots.txt (AEO)
    try:
        out["llms_txt"] = _ensure_file(ops, "llms.txt", build_llms_txt(site, now))
    except Exception as e:  # noqa: BLE001
        out["llms_txt"] = f"error: {str(e)[:80]}"
    try:
        out["robots_txt"] = _ensure_file(ops, "robots.txt", lambda cur: build_robots_txt(site, cur))
    except Exception as e:  # noqa: BLE001
        out["robots_txt"] = f"error: {str(e)[:80]}"
    # A post may arrive hours after the daily site maintenance run.
    if out.get("indexnow_key") == "ready":
        urls = _public_urls(site, new_urls) + [f"{base}/", f"{base}/blog/", f"{base}/sitemap.xml"]
        out["indexnow_ping"] = _submit(base, key, list(dict.fromkeys(urls)))
    return out


def _public_urls(site, urls):
    """Only new public article paths on the configured host, never a signed link."""
    from . import jp_site
    host = _host(jp_site.SITES[site]["site"])
    clean = []
    for raw in urls or []:
        if not isinstance(raw, str) or len(raw) > 512 or "\\" in raw:
            continue
        try:
            link = urlsplit(raw)
        except ValueError:
            continue
        if (link.scheme == "https" and link.netloc == host and link.path.startswith("/")
                and not link.query and not link.fragment and raw not in clean):
            clean.append(raw)
        if len(clean) >= 40:
            break
    return clean


def _submit(base, key, urls):
    key_path = f"{key}.txt"
    try:
        status = _HTTP_FN(INDEXNOW_ENDPOINT, {
            "host": _host(base), "key": key,
            "keyLocation": f"{base}/{key_path}", "urlList": urls})
        return {"status": status, "urls": len(urls), "ok": status in (200, 202)}
    except Exception:
        return {"status": 0, "urls": len(urls), "ok": False}


def run_daily(db: Session, now: datetime | None = None,
              new_urls_by_site: dict | None = None, *, force: bool = False) -> dict:
    """Heartbeat entry. Once/day per connected site. Harmless when no site is
    connected (every site returns not_connected) or the feature is disabled."""
    now = now or datetime.now(timezone.utc)
    cfg = get_config(db)
    if not force and not cfg["enabled"]:
        return {"ran": False, "reason": "disabled"}
    today = now.date().isoformat()
    from . import jp_site
    results: dict = {}
    receipts = list(cfg["_raw"].get("submissions") or [])
    pending = dict(cfg["_raw"].get("pending_urls") or {})
    seen = dict(cfg["_raw"].get("submitted_urls") or {})
    for site in SITES:
        daily = force or cfg["last"].get(site) != today
        known = [] if daily else seen.get(site, [])
        fresh = [url for url in _public_urls(site, (new_urls_by_site or {}).get(site))
                 if url not in known]
        if not daily and not fresh:
            results[site] = {"ran": False, "reason": "already_today"}
            continue
        retry = list(pending.get(site) or [])
        urls = _public_urls(site, fresh + retry if daily else fresh)
        try:
            if daily:
                r = run_for_site(db, site, now, urls)
            elif jp_site.configured(db, site) and cfg["indexnow_ids"].get(site):
                base = jp_site.SITES[site]["site"].rstrip("/")
                r = {"ran": True, "indexnow_ping": _submit(base, cfg["indexnow_ids"][site], urls)}
            else:
                r = {"ran": False, "reason": "not_connected"}
        except Exception:
            db.rollback()
            r = {"ran": False, "reason": "submission_unavailable"}
        results[site] = r
        if not r.get("ran") and r.get("reason") == "not_connected" and not fresh:
            continue
        ping = r.get("indexnow_ping") or {}
        # Once per URL per UTC day, including failures. Retry failed URLs
        # with the next daily check, never on every heartbeat.
        cfg["last"][site] = today
        seen[site] = (known + urls)[-80:]
        pending[site] = _public_urls(site, [u for u in retry if u not in urls] +
                                      ([] if ping.get("ok") else urls))
        receipts.append({"at": now.isoformat(), "site": site,
                         "code": int(ping.get("status") or 0),
                         "count": int(ping.get("urls") or 0)})
        save_config(db, last=cfg["last"], submissions=receipts[-90:],
                    pending_urls=pending, submitted_urls=seen)
    return {"ran": True, "results": results}
