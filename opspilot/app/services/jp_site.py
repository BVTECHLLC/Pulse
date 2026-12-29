"""v1.20/v1.21 GitLab site publisher — bvtech.org AND jordanpolasek.com, verified.

Both sites are static sites in private GitLab repos, deployed by Cloudflare on
push (NEITHER is WordPress). This service publishes to both and watches the
deploy:

  1. publish(post, site) — clone the newest post's HTML as a skeleton (the
     site's real header/footer/CSS carry over), transplant the new content, and
     commit via the GitLab API. Layouts differ per site:
        bvtech.org         -> blog/<slug>.html        (blog-file)
        jordanpolasek.com  -> <slug>/index.html       (slug-folder)
  2. verify_pending(site) — check a tracked GitLab pipeline and notify the
     operator on failure. Verification never rewrites the repository.

ZERO-TOUCH TOKEN: the GitLab token resolves through a chain, so the credential
that already lives on the box keeps working with no re-entry:
  site's vault config -> shared vault provider "gitlab" -> env (GITLAB_TOKEN /
  BV_GL_TOKEN) -> /etc/bvtech/publisher.env -> /etc/bvtech/agent.env (JSON,
  same aliases the old cron used). Values are never logged.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from ..models import Notification
from . import secure_config

# BVTech is a Texas business, so every human-facing date must read in Central
# time — NOT the box's UTC. Without this a post published at, say, 9pm Central
# gets stamped with tomorrow's UTC date ("posting the future"). tzdata (in
# requirements) makes ZoneInfo work on the slim image; we fall back to UTC only
# if the zone is somehow unavailable.
BIZ_TZ = "America/Chicago"


def biz_now(now: datetime | None = None) -> datetime:
    """`now` (UTC) as Central time, for datelines and date-based slugs."""
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    try:
        from zoneinfo import ZoneInfo
        return now.astimezone(ZoneInfo(BIZ_TZ))
    except Exception:  # noqa: BLE001 — missing tzdata: degrade to UTC, never crash
        return now

DEFAULT_BASE = "https://gitlab.com"

SITES = {
    "jp": {"provider": "jp_site", "name": "JordanPolasek.com Site",
           "default_project": "BVTECHLLC-group/jordanpolasek-website",
           "style": "slug-folder", "site": "https://jordanpolasek.com",
           "org": "Jordan Polasek", "author_url": "https://jordanpolasek.com",
           "content_classes": ("content",),
           # Listing pages that must show the new post (homepage "Writing" +
           # the /blog/ index). Without updating these, a published post is live
           # at its URL but invisible in the site's navigation.
           "index_paths": ("index.html", "blog/index.html"),
           # v1.43: the HOMEPAGE is a PREVIEW — newest N cards only. The full
           # archive lives on /blog/. Without a cap the homepage section grew a
           # card for every post ever published (the "100 writings" flood).
           "preview_caps": {"index.html": 6}},
    "bvtech": {"provider": "bvtech_site", "name": "BVTech.org Site",
               "default_project": "BVTECHLLC-group/bvtech-website-new",
               "style": "blog-file", "site": "https://bvtech.org",
               "org": "BVTech LLC", "author_url": "https://bvtech.org",
               "content_classes": None,
               "render": "chrome", "chrome_page": "blog/index.html",
               "index_paths": ("blog/index.html", "index.html"),
               # v1.171: homepage shows the 3 newest DAYS (one card per day) -
               # a clean preview; the full archive lives on /blog/.
               "preview_caps": {"index.html": 3}},
    # bvtech.org's SEPARATE news section ("This Week in Cybersecurity" KEV
    # briefings live at /news/, not /blog/). Same repo/token, own folder+index.
    # The /news/ page is a LISTING whose cards link to /blog/ files (the
    # Splunk edition lives at /blog/jordan-polasek-june-20-...). So news
    # editions publish as BLOG files and their card lands on news/index.html.
    # sweep=False: the hourly sweep must never sync ALL blog posts onto the
    # news page - the bvtech site entry already guards the blog dir itself.
    "bvtech_news": {"provider": "bvtech_site", "name": "BVTech.org News",
                    "default_project": "BVTECHLLC-group/bvtech-website-new",
                    "style": "blog-file", "file_dir": "blog",
                    # v1.98: backfill news editions ONLY (prefix) - news/index.html
                    # had no backfill at all, so every edition whose listing
                    # injection hit a GitLab error stayed off the news page.
                    "backfill": True, "backfill_prefix": "bvtech-news-", "sweep": False,
                    "site": "https://bvtech.org", "org": "BVTech LLC",
                    "author_url": "https://bvtech.org", "content_classes": None,
                    "render": "chrome", "chrome_page": "blog/index.html",
                    "index_paths": ("news/index.html", "blog/index.html", "index.html"),
                    "preview_caps": {"index.html": 3}},
    # tx-plants.com — the plants/homesteading/survival blog. The v8 site source
    # lives at bvtechllc-group/tx-plants-site (pushed 2026-07-28) with a Pulse-
    # compatible /blog/ Field Notes section, so that repo is the default. The
    # site still can't be touched without a resolvable GitLab token, only the
    # /blog/ listing is ever edited, and sweep=False keeps the flood-guard away
    # from the store entirely.
    "txplants": {"provider": "txplants_site", "name": "TX-Plants.com Site",
                 "default_project": "bvtechllc-group/tx-plants-site",
                 "style": "blog-file", "file_dir": "blog",
                 "site": "https://tx-plants.com", "org": "Texas Roots",
                 "author_url": "https://jordanpolasek.com", "content_classes": None,
                 "clean_blog": True,
                 "index_paths": ("blog/index.html",), "sweep": False},
}

# Alias list matching the old cron's lib_env.sh — the token that already exists
# on the box under any of these names just works.
_TOKEN_ALIASES = ("gitlab_token", "bv_gl_token", "gl_token", "gitlab_deploy_token",
                  "deploy_token", "deploy_token_value", "gitlab_pat")
_BOX_FILES = ("/etc/bvtech/publisher.env", "/etc/bvtech/agent.env")


_RETRY_STATUS = (429, 502, 503, 504)


def _http(method: str, url: str, token: str, payload: dict | None = None,
          timeout: int = 30) -> dict:
    """GitLab API call. v1.98: rate limits (429) and transient 5xx are RETRIED
    with Retry-After / backoff instead of failing the whole job — Pulse's own
    hourly sweeps were tripping GitLab's limits and silently skipping listings.
    v1.135: `timeout` is tunable (big commits need longer than 30s) and a socket
    timeout / connection error on an idempotent GET is retried too, not just HTTP
    status codes."""
    import time as _time, socket as _socket
    data = json.dumps(payload).encode() if payload is not None else None
    # v1.133: 6 attempts (was 4) with a higher 429 backoff ceiling, so a sustained
    # rate limit during a big publish sweep rides out instead of aborting the job.
    _ATTEMPTS = 6
    body = ""
    for attempt in range(_ATTEMPTS):
        req = urllib.request.Request(url, method=method,
                                     headers={"PRIVATE-TOKEN": token,
                                              "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, data=data, timeout=timeout) as r:
                body = r.read().decode()
            break
        except urllib.error.HTTPError as e:
            if method.upper() == "GET" and e.code in _RETRY_STATUS and attempt < _ATTEMPTS - 1:
                try:
                    wait = float(e.headers.get("Retry-After") or 0)
                except (TypeError, ValueError):
                    wait = 0
                _time.sleep(min(max(wait, 2 ** attempt * 2), 30))
                continue
            _raise_gitlab(e)
        except (urllib.error.URLError, TimeoutError, _socket.timeout) as e:
            # Transient network / read timeout. Retry idempotent GETs with
            # backoff; never auto-retry a write (POST/PUT) — it may already have
            # landed server-side, and a retry would duplicate it.
            if method.upper() == "GET" and attempt < _ATTEMPTS - 1:
                _time.sleep(min(2 ** attempt * 2, 30))
                continue
            raise RuntimeError(f"GitLab request failed: {getattr(e, 'reason', e)}") from e
    return json.loads(body) if body else {}


def _list_all_paths(cfg: dict) -> list[str]:
    """Every blob path in the repo (recursive, any file type) — the authoritative
    existence set, so a bulk commit can decide create-vs-update from ONE listing
    instead of a GET per file. Paginated; bounded to 30 pages (3000 files)."""
    out: list = []
    for page in range(1, 31):
        batch = _HTTP("GET", f"{_proj_url(cfg)}/repository/tree?recursive=true&per_page=100"
                      f"&page={page}&ref={cfg['branch']}", cfg["token"])
        out += batch or []
        if not batch or len(batch) < 100:
            break
    return [t["path"] for t in out if t.get("type") == "blob"]


def _raise_gitlab(e: "urllib.error.HTTPError") -> None:
    """Surface GitLab's ACTUAL message ("A file with this name already exists",
    "branch not found", ...) instead of a bare "HTTP Error 400"."""
    detail = ""
    try:
        raw = e.read().decode()[:300]
        detail = str(json.loads(raw).get("message", raw))[:200]
    except Exception:  # noqa: BLE001
        pass
    raise RuntimeError(f"GitLab {e.code}: {detail or e.reason}") from e


# Tests override this to script GitLab responses offline.
_HTTP = _http


def _token_from_box_files() -> str | None:
    """Read the token the old cron used, straight off the box (never logged)."""
    for path in _BOX_FILES:
        try:
            if not os.path.isfile(path):
                continue
            with open(path, encoding="utf-8-sig") as fh:
                raw = fh.read()
            try:      # agent.env is JSON
                d = json.loads(raw)
                low = {str(k).lower(): v for k, v in d.items()
                       if isinstance(v, (str, int, float))}
                for a in _TOKEN_ALIASES:
                    v = str(low.get(a) or "").strip()
                    if v:
                        return v
            except ValueError:   # publisher.env is KEY=VALUE shell
                for line in raw.splitlines():
                    m = re.match(r"\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)\s*$", line)
                    if not m:
                        continue
                    k, v = m.group(1).lower(), m.group(2).strip().strip("'\"")
                    if k in _TOKEN_ALIASES or k in ("bv_gl_token",):
                        if v:
                            return v
        except Exception:  # noqa: BLE001
            continue
    return None


def _resolve_token(db: Session, cfg_token: str | None) -> str | None:
    if cfg_token:
        return cfg_token
    shared = secure_config.get_platform(db, "gitlab")
    scfg = (shared.config if shared else None) or {}
    tok = secure_config.get_secret(scfg, "token")
    if tok:
        return tok
    for env_key in ("GITLAB_TOKEN", "BV_GL_TOKEN"):
        if os.environ.get(env_key, "").strip():
            return os.environ[env_key].strip()
    return _token_from_box_files()


def verify_token(db: Session) -> dict:
    """Live check: does the resolved GitLab token actually authenticate AND can
    it see both site repos? Returns {ok, detail}. This is what makes the tile's
    green/red mean 'the key works', not just 'a string is stored'."""
    cfg = get_config(db, "jp")
    token = cfg["token"]
    if not token:
        return {"ok": False, "detail": "No GitLab token stored yet."}
    try:
        me = _HTTP("GET", f"{cfg['base']}/api/v4/user", token)
        who = me.get("username") or me.get("name") or "user"
    except Exception as e:  # noqa: BLE001
        msg = str(e)
        if "401" in msg:
            return {"ok": False, "detail": "Token rejected (401) - expired or revoked. Generate a new one (scope: api)."}
        if "403" in msg:
            return {"ok": False, "detail": "Token lacks scope (403) - it needs the 'api' scope."}
        return {"ok": False, "detail": f"Could not reach GitLab: {msg[:120]}"}
    seen = []
    for site in ("bvtech", "jp"):
        sc = get_config(db, site)
        import urllib.parse as _u
        try:
            _HTTP("GET", f"{sc['base']}/api/v4/projects/{_u.quote_plus(sc['project'])}", token)
            seen.append(sc["project"])
        except Exception as e:  # noqa: BLE001
            m = str(e)
            hint = "not found or no access" if ("404" in m or "403" in m) else m[:80]
            return {"ok": False,
                    "detail": f"Authenticated as {who}, but can't reach {sc['project']} ({hint})."}
    return {"ok": True, "detail": f"Verified as {who} - can publish to {' + '.join(seen)}."}


def get_config(db: Session, site: str = "jp") -> dict:
    meta = SITES[site]
    conn = secure_config.get_platform(db, meta["provider"])
    cfg = (conn.config if conn else None) or {}
    # v1.37 added an optional GitHub forge; v1.38 makes it strictly OPT-IN.
    # The live bvtech.org repo is on GitLab (BVTECHLLC-group/bvtech-website-new),
    # so GitLab stays authoritative unless a GitHub token is stored AND the
    # switch hasn't been turned off. Setting github_active to "no" (or clearing
    # the token) always falls straight back to GitLab.
    gh_token = secure_config.get_secret(cfg, "gh_token")
    gh_active = str(cfg.get("github_active", "yes")).strip().lower()
    if site == "bvtech" and gh_token and gh_active not in ("no", "false", "0", "off"):
        return {
            "forge": "github",
            "base": GITHUB_API,
            "project": cfg.get("github_repo") or DEFAULT_GITHUB_REPO,
            "branch": cfg.get("github_branch") or cfg.get("branch") or "main",
            "token": gh_token,
            "pending": cfg.get("pending") or [],
            "configured": True,
            "style": meta["style"], "site": meta["site"], "org": meta["org"],
        }
    token = _resolve_token(db, secure_config.get_secret(cfg, "token"))
    project = cfg.get("project") or meta["default_project"]
    return {
        "forge": "gitlab",
        "base": (cfg.get("base") or DEFAULT_BASE).rstrip("/"),
        "project": project,
        "branch": cfg.get("branch") or "main",
        "token": token,
        "pending": cfg.get("pending") or [],
        "configured": bool(project and token),
        "style": meta["style"], "site": meta["site"], "org": meta["org"],
        "file_dir": meta.get("file_dir", "blog"),
    }


def save_config(db: Session, *, site: str = "jp", project: str | None = None,
                token: str | None = None, branch: str | None = None,
                base: str | None = None) -> dict:
    meta = SITES[site]
    conn = secure_config.get_platform(db, meta["provider"])
    cfg = dict((conn.config if conn else None) or {})
    if project is not None:
        cfg["project"] = project.strip()
    if token:
        cfg["token"] = token.strip()          # is_secret_key -> encrypted at rest
    if branch is not None:
        cfg["branch"] = branch.strip() or "main"
    if base is not None:
        cfg["base"] = base.strip() or DEFAULT_BASE
    secure_config.upsert_platform(db, meta["provider"], meta["name"], "Publishing", cfg)
    out = get_config(db, site)
    return {"configured": out["configured"], "project": out["project"], "branch": out["branch"]}


def save_shared_token(db: Session, token: str) -> dict:
    """One paste connects BOTH sites: store the token on the shared 'gitlab'
    provider that every site's resolution chain consults."""
    secure_config.upsert_platform(db, "gitlab", "GitLab", "Publishing",
                                  {"token": token.strip()})
    return {"jp": configured(db, "jp"), "bvtech": configured(db, "bvtech")}


# --------------------------------------------------------------------------- #
# v1.91 SELF-HEALING GitLab token — paste once, Pulse keeps it alive forever.
#
# GitLab personal access tokens expire, and when they do EVERY site stops
# posting with 401 Unauthorized. GitLab supports SELF-ROTATION: a token with
# the `api` scope can mint its own replacement before it expires. So the daily
# heartbeat checks the token's remaining life and, well before expiry, rotates
# it automatically and stores the fresh one everywhere. The operator pastes a
# token exactly once; from then on it renews hands-free. If the token is already
# dead (can't self-rotate), Pulse raises a LOUD, specific alert with the fix.
# --------------------------------------------------------------------------- #
TOKEN_ROTATE_THRESHOLD_DAYS = 21     # rotate when <= this many days remain
TOKEN_ROTATE_EXPIRES_DAYS = 364      # new token life (GitLab caps PATs at 365)


def gitlab_token_info(db: Session) -> dict:
    """What GitLab says about the token we're using: active? expiry? Returns
    {ok, active, expires_at, days_left, name}."""
    cfg = get_config(db, "jp")
    token = cfg["token"]
    if not token:
        return {"ok": False, "detail": "No GitLab token stored."}
    try:
        info = _HTTP("GET", f"{cfg['base']}/api/v4/personal_access_tokens/self", token)
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "detail": str(e)[:160]}
    exp = info.get("expires_at")
    days_left = None
    if exp:
        try:
            from datetime import date
            y, m, d = (int(x) for x in str(exp).split("-")[:3])
            days_left = (date(y, m, d) - date.today()).days
        except Exception:  # noqa: BLE001
            pass
    return {"ok": True, "active": bool(info.get("active", True)),
            "expires_at": exp, "days_left": days_left, "name": info.get("name")}


def rotate_gitlab_token(db: Session, *, expires_days: int = TOKEN_ROTATE_EXPIRES_DAYS) -> dict:
    """Self-rotate the GitLab token: GitLab mints a fresh one, revokes the old,
    and we store the new everywhere the resolver looks. Returns {ok, expires_at,
    detail}. Requires the current token to be valid and have the `api` scope."""
    cfg = get_config(db, "jp")
    token = cfg["token"]
    if not token:
        return {"ok": False, "detail": "No GitLab token to rotate."}
    from datetime import date, timedelta
    new_exp = (date.today() + timedelta(days=expires_days)).isoformat()
    try:
        out = _HTTP("POST", f"{cfg['base']}/api/v4/personal_access_tokens/self/"
                    f"rotate?expires_at={new_exp}", token)
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "detail": f"rotate failed: {e}"[:180]}
    new_token = out.get("token")
    if not new_token:
        return {"ok": False, "detail": "rotate returned no token"}
    save_shared_token(db, str(new_token))
    for prov, nm in (("jp_site", "JordanPolasek.com Site"),
                     ("bvtech_site", "BVTech.org Site"),
                     ("txplants_site", "TX-Plants.com Site")):
        conn = secure_config.get_platform(db, prov)
        raw = dict((conn.config if conn else None) or {})
        raw["token"] = str(new_token)
        secure_config.upsert_platform(db, prov, nm, "Publishing", raw)
    return {"ok": True, "expires_at": out.get("expires_at") or new_exp,
            "detail": "rotated"}


def _token_alert(db: Session, msg: str, *, warn: bool = True) -> None:
    """Loud, never-silent: a Notification + best-effort email to the shop inbox."""
    try:
        from ..models import Notification
        db.add(Notification(client_id=None, target_user_id=None, kind="system",
                            severity="warning" if warn else "info",
                            message=msg[:1000]))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()
    try:
        from . import outbound
        fn, _ = outbound.resolve_send_fn(db)
        if fn:
            fn("help@bvtech.org", "Pulse — GitLab publishing token", msg)
    except Exception:  # noqa: BLE001
        pass


def token_self_heal(db: Session, now: "datetime | None" = None) -> dict:
    """Daily heartbeat step. Keeps the GitLab token alive hands-free:
      * valid + expiring soon  -> auto-rotate, confirm by email.
      * valid + plenty of life -> nothing to do.
      * dead/revoked           -> LOUD alert with the exact one-paste fix.
    Stamped once/day; never raises."""
    now = now or datetime.now(timezone.utc)
    conn = secure_config.get_platform(db, "gitlab")
    raw = dict((conn.config if conn else None) or {})
    today = now.date().isoformat()
    if raw.get("heal_on") == today:
        return {"ran": False, "reason": "already_today"}
    out: dict = {"ran": True}
    v = verify_token(db)
    out["verify_ok"] = v.get("ok")
    if not v.get("ok"):
        # Only re-alert once/day (the stamp below handles that).
        _token_alert(db, "🔴 ACTION NEEDED — your GitLab publishing token is "
                     "DEAD, so bvtech.org, jordanpolasek.com and tx-plants.com "
                     "have stopped posting. " + str(v.get("detail", "")) +
                     " Fix: create a new token at gitlab.com (scope: api) and "
                     "paste it once — Pulse will then auto-rotate it before it "
                     "ever expires again.")
        out["action"] = "alerted_dead"
    else:
        info = gitlab_token_info(db)
        dl = info.get("days_left")
        out["days_left"] = dl
        if dl is not None and dl <= TOKEN_ROTATE_THRESHOLD_DAYS:
            rot = rotate_gitlab_token(db)
            out["rotated"] = rot
            if rot.get("ok"):
                _token_alert(db, f"✅ Pulse auto-rotated your GitLab token — a "
                             f"fresh one is now good through {rot['expires_at']}. "
                             "No action needed; your sites keep posting.",
                             warn=False)
            else:
                _token_alert(db, f"🟠 Heads up — your GitLab token expires in "
                             f"{dl} day(s) and auto-rotation failed "
                             f"({rot.get('detail')}). Paste a fresh token "
                             "(scope: api) soon to avoid an outage.")
        else:
            out["note"] = ("healthy" if dl is None else f"{dl}d left")
    # stamp once/day WITHOUT touching the token (partial-update keeps it)
    secure_config.upsert_platform(db, "gitlab", "GitLab", "Publishing",
                                  {"heal_on": today})
    return out


def listings_self_heal(db: Session, now: "datetime | None" = None, *,
                       force: bool = False) -> dict:
    """Daily heartbeat step (v1.92). BACKFILL + ALARM for frozen blog listings.

    The daily publisher injects each new post's card into its site's listing
    pages. When that injection silently fails — a page whose custom markup the
    deterministic finder can't clone, with the LLM repair fallback unavailable —
    posts go live at their URLs but never appear in the blog index. That's
    exactly how jordanpolasek.com, tx-plants.com and bvtech.org/blog drifted ~2
    months behind while the daily report still read 'OK'.

    This runs sync_listings for every configured site once/day: it injects any
    published-but-unlisted post into the /blog archive pages (capped homepage
    previews are left to the daily publisher) and purges the edge cache. If it
    had to add ANYTHING, that means same-day injection has been failing, so it
    raises a NOT-silent notice naming the sites and counts. Never raises."""
    now = now or datetime.now(timezone.utc)
    conn = secure_config.get_platform(db, "listings_meta")
    raw = dict((conn.config if conn else None) or {})
    today = now.date().isoformat()
    if raw.get("heal_on") == today and not force:
        return {"ran": False, "reason": "already_today"}
    out: dict = {"ran": True, "sites": {}}
    healed: list[str] = []
    # v1.98: bvtech_news too (news/index.html had no backfill at all), and the
    # capped homepage previews are refreshed to the newest posts.
    try:
        # Listing maintenance must not create a second unscheduled article.
        from . import publication_week
        if not publication_week.in_effect(biz_now(now).date()):
            out["feature"] = ensure_feature_published(db)
    except Exception as e:  # noqa: BLE001
        db.rollback()
        out["feature"] = {"ok": False, "error": str(e)[:200]}
    for site in ("jp", "bvtech", "bvtech_news", "txplants"):
        try:
            config = get_config(db, site)
            if not config["configured"]:
                out["sites"][site] = {"skipped": "not configured"}
                continue
            if _jp_generated(site, config):
                out["sites"][site] = {"ok": True, "generated": True, "added": 0,
                                      "restamped": 0, "preview": 0}
                continue
            res = sync_listings(db, site)
            n = len(res.get("added") or [])
            # v1.93: after backfilling missing posts, re-stamp every card's date
            # to its post's true date and sort newest-first. bvtech_news shares
            # bvtech's repo, so it only re-dates its own news page.
            red = redate_listings(db, site, paths=("news/index.html",)
                                  if site == "bvtech_news" else None)
            rd = len(red.get("restamped") or [])
            prev = (refresh_preview(db, site) if site != "bvtech_news"
                    else {"ok": True, "refreshed": []})
            if site != "bvtech_news":
                out.setdefault("sitemap", {})[site] = sitemap_sync(db, site)
            pv = len(prev.get("refreshed") or [])
            out["sites"][site] = {"ok": bool(res.get("ok") and red.get("ok") and prev.get("ok")),
                                  "added": n, "restamped": rd, "preview": pv,
                                  "error": res.get("error") or red.get("error")
                                  or prev.get("error")}
            if n or rd or pv:
                healed.append(f"{SITES[site]['site']}"
                              f"{' news' if site == 'bvtech_news' else ''} "
                              f"(+{n} listed, {rd} re-dated, {pv} preview)")
        except Exception as e:  # noqa: BLE001
            db.rollback()
            out["sites"][site] = {"error": str(e)[:200]}
    if healed:
        _listing_alert(db, "🩹 Pulse backfilled blog posts that had gone live but "
                       "were missing from the site index: " + ", ".join(healed) +
                       ". Same-day listing injection had been failing — now "
                       "repaired, and this check runs every day so it can't "
                       "silently pile up again.")
        out["healed"] = healed
    secure_config.upsert_platform(db, "listings_meta", "Blog Listings",
                                  "Publishing", {"heal_on": today})
    return out


def _listing_alert(db: Session, msg: str, *, subject: str = "Pulse — blog listings backfilled",
                   warn: bool = False) -> None:
    """Never-silent notice for the listings self-heal: Notification + email."""
    try:
        from ..models import Notification
        db.add(Notification(client_id=None, target_user_id=None, kind="system",
                            severity="warning" if warn else "info", message=msg[:1000]))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()
    try:
        from . import outbound
        fn, _ = outbound.resolve_send_fn(db)
        if fn:
            fn("help@bvtech.org", subject, msg)
    except Exception:  # noqa: BLE001
        pass


_MONTHS = {m.lower(): i for i, m in enumerate(
    ("January", "February", "March", "April", "May", "June", "July", "August",
     "September", "October", "November", "December"), start=1)}
# How many days a site's newest VISIBLE post may age before the tripwire fires.
# Posts are daily; this tolerates a weekend/stagger gap but catches a real stall.
LISTING_STALE_DAYS = 5


def _newest_card_date(h: str, link_pat: str):
    """The date shown on the TOP (newest) card of a listing page, as a date, or
    None. Reads what a VISITOR sees — the whole point of the freshness audit is
    to judge the page by its visible dates, not by what's in the repo."""
    import datetime as _dt
    spans = _all_card_spans(h, link_pat)
    if not spans:
        return None
    card = h[spans[0][0]:spans[0][1]]
    m = re.search(r"([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})", card)
    if m and m.group(1).lower() in _MONTHS:
        try:
            return _dt.date(int(m.group(3)), _MONTHS[m.group(1).lower()], int(m.group(2)))
        except ValueError:
            pass
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", card)
    if m:
        try:
            return _dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            pass
    return None


def listings_freshness_audit(db: Session, now: "datetime | None" = None) -> dict:
    """Daily TRIPWIRE (v1.93). Independent of why a blog might stall, this reads
    the newest VISIBLE card date on every site's listing pages and alarms if any
    site's freshest post is older than LISTING_STALE_DAYS. It catches every
    failure mode at once — publishing stopped, a date-stamp bug (the ALL-CAPS
    freeze), a silent injection miss — so 'the report says OK but the blog is
    old' can never go unnoticed again. Read-only; never raises; once/day."""
    now = now or datetime.now(timezone.utc)
    conn = secure_config.get_platform(db, "listings_meta")
    raw = dict((conn.config if conn else None) or {})
    today = now.date().isoformat()
    if raw.get("fresh_on") == today:
        return {"ran": False, "reason": "already_today"}
    today_d = biz_now(now).date()
    out: dict = {"ran": True, "sites": {}}
    stale: list[str] = []
    for site in ("jp", "bvtech", "txplants"):
        try:
            cfg = get_config(db, site)
            if not cfg["configured"]:
                out["sites"][site] = {"skipped": "not configured"}
                continue
            meta = SITES[site]
            lp_pat = _link_pat_for(cfg["style"], cfg.get("file_dir", "blog"),
                                   clean=meta.get("clean_blog", False))
            newest = None
            generated = _jp_generated(site, cfg)
            for lp in (("blog/index.html",) if generated else meta.get("index_paths", ())):
                h = _jp_public_listing() if generated else _fetch_file(cfg, lp)
                if not h:
                    continue
                d = _newest_card_date(h, lp_pat)
                if d and (newest is None or d > newest):
                    newest = d
            if newest is None:
                out["sites"][site] = {"newest": None}
                continue
            age = (today_d - newest).days
            out["sites"][site] = {"newest": newest.isoformat(), "age_days": age}
            if age > (9 if site in ("bvtech", "jp") else LISTING_STALE_DAYS):
                stale.append(f"{meta['site']} (newest {newest.isoformat()}, {age}d old)")
        except Exception as e:  # noqa: BLE001
            db.rollback()
            out["sites"][site] = {"error": str(e)[:200]}
    if stale:
        _listing_alert(db, "⚠️ A site blog looks STALE — the newest post visitors "
                       "can see is older than it should be: " + "; ".join(stale) +
                       ". The daily publisher and/or listing injection may be "
                       "failing for that site; check the content autopilot.",
                       subject="Pulse — blog freshness alert", warn=True)
        out["stale"] = stale
    secure_config.upsert_platform(db, "listings_meta", "Blog Listings",
                                  "Publishing", {"fresh_on": today})
    return out


def _clusters_of(spans: list, gap: int = 2500) -> list:
    """Group card spans into sections by proximity — a homepage may hold a small
    featured strip plus the big archive grid. Cards within `gap` chars of the
    previous one are the same section."""
    if not spans:
        return []
    spans = sorted(spans)
    out = [[spans[0]]]
    for sp in spans[1:]:
        if sp[0] - out[-1][-1][1] < gap:
            out[-1].append(sp)
        else:
            out.append([sp])
    return out


def _redate_html(h: str, cfg: dict, style: str, fdir: str, lp_pat: str,
                 cache: dict) -> tuple[str, int]:
    """Re-stamp every card in a listing page to its post's true date and sort
    each card section newest-first. Returns (html, sections changed). Sections
    split by proximity, so a featured strip never merges into the grid; a
    section is re-ordered only when EVERY card in it has a known date."""
    out_h, changed = h, 0
    for cluster in sorted(_clusters_of(_all_card_spans(h, lp_pat)), reverse=True):
        entries = []                      # (date_or_None, card_html) in page order
        for a, b in cluster:
            card = h[a:b]
            lm = re.search(lp_pat, card)
            slug = _slug_of(lm.group(0)[6:-1]) if lm else ""
            if not slug or slug == "index" or any(slug.startswith(p) for p in _PAGE_SLUGS):
                entries.append((None, card))
                continue
            d = _true_post_date(cfg, card, slug, style, fdir, cache)
            if d:
                card2, _ = _swap_card_date(card, f"{_MONTH_NAMES[d.month - 1]} {d.day}, {d.year}")
                entries.append((d, card2))
            else:
                entries.append((None, card))
        ordered = entries
        # A card can be the inner body of an article. Reassembling the
        # cluster with newlines erased closing and opening article tags.
        # Sort only sibling cards and keep all inter-card markup verbatim.
        siblings = all(not h[b:c].strip() for (_, b), (c, _) in zip(cluster, cluster[1:]))
        if entries and siblings and all(d for d, _ in entries):
            ordered = sorted(entries, key=lambda e: e[0], reverse=True)
        updated = False
        for (a, b), (_, card) in zip(reversed(cluster), reversed(ordered)):
            if card != h[a:b]:
                out_h = out_h[:a] + card + out_h[b:]
                updated = True
        changed += int(updated)
    return out_h, changed


def redate_listings(db: Session, site: str, paths: tuple | None = None) -> dict:
    """ROBUST RE-DATER + RE-ORDERER (v1.93.2; v1.98 `paths` to limit pages).
    Every card on every listing page gets its post's TRUE date (title date ->
    page date -> NEWEST commit) and each section is put newest-first. One
    commit per changed page + cache purge. Idempotent; never raises."""
    meta = SITES[site]
    cfg = get_config(db, site)
    if not cfg["configured"]:
        return {"ok": False, "error": f"{meta['site']} not connected (GitLab token needed)"}
    if _jp_generated(site, cfg) or detect_layout(cfg)["format"] == "markdown":
        return {"ok": True, "restamped": [], "detail": "generated site - its build owns dates"}
    style = cfg["style"]
    fdir = cfg.get("file_dir", "blog")
    lp_pat = _link_pat_for(style, fdir, clean=meta.get("clean_blog", False))
    try:
        ops = _repo_ops(cfg)
        cache: dict = {}
        restamped: list[str] = []
        purge: list[str] = []
        generated_home = _bv_generated(site, cfg)
        for lp in (paths or meta.get("index_paths", ())):
            if generated_home and lp == "index.html":
                continue
            h = _fetch_file(cfg, lp)
            if not h:
                continue
            out_h, changed = _redate_html(h, cfg, style, fdir, lp_pat, cache)
            if changed and out_h != h:
                ops["commit"](lp, out_h, "blog: re-date + re-order cards to true "
                              "post dates, newest-first (via Pulse)", True)
                restamped.append(f"{lp} ({changed} section(s))")
                purge.append(f"{meta['site']}/{lp}".replace("/index.html", "/"))
        if purge:
            from . import cloudflare
            cloudflare.purge_urls(db, site, purge + [meta["site"] + "/"])
        return {"ok": True, "restamped": restamped}
    except Exception as e:  # noqa: BLE001
        db.rollback()
        return {"ok": False, "error": str(e)[:300]}


_SECONDARY_SLUG_PREFIXES = ("bvtech-news-", "bvtech-dispatch-")


def _one_per_day(newest: list) -> list:
    """[(date, slug)] newest-first -> one entry per date, preferring the day's
    main article over a news briefing / dispatch."""
    ranked = sorted(newest, key=lambda e: (e[0], not e[1].startswith(_SECONDARY_SLUG_PREFIXES)),
                    reverse=True)
    out, seen = [], set()
    for d, sl in ranked:
        if d in seen:
            continue
        seen.add(d)
        out.append((d, sl))
    return out


def _outside_intel(h: str, spans: list) -> list:
    """Drop card spans that sit inside the homepage "This Week in Cybersecurity"
    intel-grid. v1.171: with the blog strip capped at 3, the intel block (featured
    + 3 briefings = 4 cards) became the BIGGEST cluster, and 'trim the biggest
    cluster' would have eaten it. Excluding it explicitly makes that impossible."""
    if 'class="intel-grid"' not in h:
        return spans
    try:
        from . import content_studio
        reg = content_studio.element_inner_span(h, cls="intel-grid")
    except Exception:  # noqa: BLE001
        reg = None
    if not reg:
        return spans
    return [sp for sp in spans if not (reg[0] <= sp[0] < reg[1])]


def _preview_cluster(h: str, style: str, fdir: str) -> list:
    """Card spans of the biggest card cluster (the homepage blog strip) - the
    same section-aware rule _trim_listing uses, so the intel block is never hit."""
    spans = _outside_intel(h, _all_card_spans(h, _link_pat_for(style, fdir)))
    if not spans:
        return []
    clusters: list[list[tuple[int, int]]] = [[spans[0]]]
    for sp in spans[1:]:
        if sp[0] - clusters[-1][-1][1] < 2500:
            clusters[-1].append(sp)
        else:
            clusters.append([sp])
    return max(clusters, key=len)


def _card_slug(card: str, style: str, fdir: str) -> str:
    lm = re.search(_link_pat_for(style, fdir), card)
    return _slug_of(lm.group(0)[6:-1]) if lm else ""


def _count_extra(h: str, style: str, fdir: str, keep: set) -> int:
    return sum(1 for s, e in _preview_cluster(h, style, fdir)
               if _card_slug(h[s:e], style, fdir) not in keep)


def _keep_only_slugs(h: str, style: str, fdir: str, keep: set) -> tuple[str, int]:
    """Drop preview-strip cards whose post isn't in `keep` (v1.171)."""
    big = _preview_cluster(h, style, fdir)
    if not keep or len(big) <= 1:
        return h, 0
    n = 0
    for s, e in reversed(big):
        if _card_slug(h[s:e], style, fdir) not in keep:
            h = h[:s] + h[e:]
            n += 1
    return h, n


def refresh_preview(db: Session, site: str) -> dict:
    """v1.98: make each CAPPED homepage preview show the site's newest posts.
    Backfill deliberately skips capped pages, so when a day's injection failed
    the homepage just went stale (bvtech.org's 'Writing from the Workbench'
    sat on old news editions). The archive page is the source of truth: take
    its newest `cap` posts by true date, inject any the preview lacks (cloning
    the preview's own card), re-date + sort, trim to cap, one commit."""
    meta = SITES[site]
    caps = meta.get("preview_caps") or {}
    cfg = get_config(db, site)
    if not caps or not cfg["configured"] or _jp_generated(site, cfg) or _bv_generated(site, cfg):
        return {"ok": True, "refreshed": []}
    style, fdir = cfg["style"], cfg.get("file_dir", "blog")
    lp_pat = _link_pat_for(style, fdir)
    archive = next((lp for lp in meta.get("index_paths", ()) if lp not in caps), None)
    try:
        arch = _fetch_file(cfg, archive) if archive else None
        if not arch:
            return {"ok": True, "refreshed": [], "detail": "no archive page"}
        cache: dict = {}
        newest = []
        for a, b in _all_card_spans(arch, lp_pat):
            card = arch[a:b]
            lm = re.search(lp_pat, card)
            slug = _slug_of(lm.group(0)[6:-1]) if lm else ""
            if not slug or any(slug.startswith(p) for p in _PAGE_SLUGS):
                continue
            d = _true_post_date(cfg, card, slug, style, fdir, cache)
            if d:
                newest.append((d, slug))
        newest = sorted(set(newest), reverse=True)
        # v1.171 ONE CARD PER DAY: three same-day posts stacked on the homepage
        # read as a content farm. Keep the day's MAIN article (news briefings /
        # dispatches are secondary) and show the newest `cap` DAYS.
        newest = _one_per_day(newest)
        ops = _repo_ops(cfg)
        refreshed = []
        for lp, cap in caps.items():
            h = _fetch_file(cfg, lp)
            if not h:
                continue
            target = {sl for _d, sl in newest[:cap]}
            want = [(d, sl) for d, sl in newest[:cap] if not _slug_listed(h, sl)]
            extra = _count_extra(h, style, fdir, target)
            if not want and not extra:
                continue
            new_h = h
            for d, sl in reversed(want):          # oldest first -> newest on top
                ppath = f"{fdir}/{sl}.html" if style == "blog-file" else f"{sl}/index.html"
                page = _fetch_file(cfg, ppath) or ""
                title, excerpt = _post_meta_from_html(page)
                url = (f"/{fdir}/{sl}.html" if style == "blog-file" else f"/{sl}/")
                new_h, _ = inject_post_into_listing(
                    new_h, title=title, url=url, excerpt=excerpt,
                    date_str=f"{_MONTH_NAMES[d.month - 1]} {d.day}, {d.year}",
                    style=style, file_dir=fdir)
            new_h, _ = _redate_html(new_h, cfg, style, fdir, lp_pat, cache)
            # Only drop the extras once EVERY target card is really on the page -
            # a failed card clone must never leave the strip short or empty.
            present = {_card_slug(new_h[s:e], style, fdir)
                       for s, e in _preview_cluster(new_h, style, fdir)}
            if target <= present:
                new_h, _ = _keep_only_slugs(new_h, style, fdir, target)
            new_h, _ = _trim_listing(new_h, style, cap, fdir)
            if new_h != h:
                ops["commit"](lp, new_h, f"blog: refresh {lp} preview with the newest "
                              f"{cap} posts (via Pulse)", True)
                refreshed.append(f"{lp} (+{len(want)})")
        if refreshed:
            from . import cloudflare
            cloudflare.purge_urls(db, site, [meta["site"] + "/"])
        return {"ok": True, "refreshed": refreshed}
    except Exception as e:  # noqa: BLE001
        db.rollback()
        return {"ok": False, "error": str(e)[:300]}


def sitemap_sync(db: Session, site: str, extra: dict | None = None) -> dict:
    """v1.101: keep sitemap.xml's POST entries in step with the repo - every
    post listed with its real date as <lastmod>, deleted posts dropped (no dead
    URLs for Google to crawl). Non-post URLs are left exactly as they are.
    `extra` = {absolute_url: "YYYY-MM-DD"} for other pages to add/refresh."""
    meta = SITES[site]
    cfg = get_config(db, site)
    if not cfg["configured"]:
        return {"ok": False, "error": "not connected"}
    try:
        if _jp_generated(site, cfg) or _bv_generated(site, cfg):
            return {"ok": True, "added": 0, "dropped": 0, "detail": "sitemap generated at build"}
        sm = _fetch_file(cfg, "sitemap.xml")
        if not sm or "<urlset" not in sm:
            return {"ok": True, "detail": "no sitemap.xml"}
        style, fdir, base = cfg["style"], cfg.get("file_dir", "blog"), meta["site"]
        clean = meta.get("clean_blog", False)
        pat = _link_pat_for(style, fdir, clean=clean)
        caps = meta.get("preview_caps") or {}
        archive = next((lp for lp in meta.get("index_paths", ()) if lp not in caps), None)
        dates: dict = {}
        arch = _fetch_file(cfg, archive) if archive else None
        for a, b in (_all_card_spans(arch, pat) if arch else []):
            card = arch[a:b]
            lm = re.search(pat, card)
            d = _date_from_text(re.sub(r"<[^>]+>", " ", card))
            if lm and d:
                dates[_slug_of(lm.group(0)[6:-1])] = d.isoformat()
        want = {}
        for path in _list_post_paths(cfg, style):
            want[_post_url_for(meta, path, style)] = dates.get(_slug_of(path))
        want.update(extra or {})
        is_post = (lambda loc: loc.startswith(f"{base}/{fdir}/") and loc.endswith(".html")
                   ) if style == "blog-file" else (lambda loc: loc in want)
        if clean:
            # Only single post slugs, never /blog/ itself or nested sections.
            post_url = re.compile(re.escape(f"{base}/{fdir}/") + r"[a-z0-9-]+(?:\.html)?")
            is_post = post_url.fullmatch
        head = sm[:sm.find("<url>")] if "<url>" in sm else sm[:sm.rfind("</urlset>")]
        out, seen, dropped = [], set(), 0
        for blk in re.findall(r"<url>.*?</url>", sm, re.S):
            m = re.search(r"<loc>\s*(.*?)\s*</loc>", blk, re.S)
            loc = m.group(1) if m else ""
            if clean and is_post(loc):
                if loc.endswith(".html") and loc.removesuffix(".html") in want:
                    # Preserve dates and annotations while migrating a known URL.
                    blk = blk.replace(loc, loc.removesuffix(".html"), 1)
                    loc = loc.removesuffix(".html")
                if loc in seen:
                    continue
            if is_post(loc) and loc not in want:
                dropped += 1
                continue                              # post no longer exists
            if loc in want and want[loc]:
                if "<lastmod>" in blk:
                    blk = re.sub(r"<lastmod>.*?</lastmod>", f"<lastmod>{want[loc]}</lastmod>", blk)
                else:
                    blk = blk.replace("</loc>", f"</loc><lastmod>{want[loc]}</lastmod>", 1)
            seen.add(loc)
            out.append(blk)
        added = 0
        for loc, d in want.items():
            if loc not in seen:
                out.append(f"<url><loc>{loc}</loc>" + (f"<lastmod>{d}</lastmod>" if d else "")
                           + "</url>")
                added += 1
        n_posts = sum(1 for b in re.findall(r"<loc>\s*(.*?)\s*</loc>", sm) if is_post(b))
        if dropped and (not want or dropped > max(5, n_posts // 4)):
            # a short/failed repo listing must never wipe real URLs from Google
            return {"ok": False, "error": f"refusing to drop {dropped} of {n_posts} post "
                                          "URLs - repo listing looks incomplete"}
        new_sm = head + "\n  ".join(out) + "\n</urlset>\n"
        if new_sm.strip() == sm.strip():
            return {"ok": True, "added": 0, "dropped": 0, "detail": "already current"}
        _repo_ops(cfg)["commit"]("sitemap.xml", new_sm,
                                 f"seo: sync sitemap.xml with posts (+{added}, -{dropped}, via Pulse)",
                                 True)
        return {"ok": True, "added": added, "dropped": dropped}
    except Exception as e:  # noqa: BLE001
        db.rollback()
        return {"ok": False, "error": str(e)[:300]}


def post_exists(db: Session, site: str, title: str) -> bool:
    """Is a post with this title's slug already on the site? (v1.101: the
    autopilot must never re-publish a backup article as if it were new.)"""
    cfg = get_config(db, site)
    if not cfg["configured"]:
        return False
    slug = _slugify(title)
    fdir = SITES[site].get("file_dir", "blog")
    path = f"{fdir}/{slug}.html" if cfg["style"] == "blog-file" else f"{slug}/index.html"
    return _fetch_file(cfg, path) is not None


def configured(db: Session, site: str = "jp") -> bool:
    return get_config(db, site)["configured"]



def _proj_url(cfg: dict) -> str:
    return f"{cfg['base']}/api/v4/projects/{urllib.parse.quote_plus(cfg['project'])}"


def _slugify(title: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (title or "post").lower()).strip("-")
    if len(s) > 70:
        # v1.101.1: keep a trailing date. Cutting "...-and-more-october-21-2026"
        # to "...-and-more-o" gave consecutive daily editions with the same
        # vendors the SAME file, so each one overwrote the day before.
        m = re.search(r"-(?:" + "|".join(_MONTH_NAMES).lower() + r")-\d{1,2}-\d{4}$", s)
        if m:
            return s[:70 - len(m.group(0))].rstrip("-") + m.group(0)
    return s[:70] or "post"


def _fetch_file(cfg: dict, path: str) -> str | None:
    """Return a repo file's text (decoded) or None if it doesn't exist."""
    import base64
    try:
        f = _HTTP("GET", f"{_proj_url(cfg)}/repository/files/"
                  f"{urllib.parse.quote_plus(path)}?ref={cfg['branch']}", cfg["token"])
        content = base64.b64decode(f["content"]).decode("utf-8", "replace")
        if f.get("last_commit_id"):
            cfg.setdefault("_versions", {}).setdefault(path, f["last_commit_id"])
        return content
    except Exception as e:  # noqa: BLE001
        # v1.98: only a genuinely missing file is None. A rate limit or outage
        # used to read as "missing", so publish skipped the listing silently.
        if _TRANSIENT_RE.search(str(e)) or isinstance(e, (TimeoutError, OSError)) \
                and not isinstance(e, RuntimeError):
            raise
        return None


_TRANSIENT_RE = re.compile(r"GitLab (429|5\d\d)\b")


def _jp_generated(site, cfg):
    """Only the Jordan portfolio builder owns its cards, RSS and sitemap.

    A legacy copy of the site without this generator still needs injection.
    Inspect the actual build script without executing repository code.
    """
    if site != "jp" or cfg.get("forge") == "github" or cfg.get("style") != "slug-folder":
        return False
    script = _fetch_file(cfg, "scripts/publish.mjs") or ""
    return all(token in script for token in (".jp-generated", "articles.push(",
               "listing('index.html'", "listing('blog/index.html'", "write('sitemap.xml'"))


def _bv_generated(site, cfg):
    """The live BVTech builder owns homepage previews and indexable URLs."""
    if site not in ("bvtech", "bvtech_news") or cfg.get("forge") == "github":
        return False
    script = _fetch_file(cfg, "scripts/discovery.mjs") or ""
    return all(part in script for part in ("sitemap.xml", "insights.xml", "noindex"))


def _jp_public_listing():
    """The checked-in template is not the rendered archive."""
    url = "https://jordanpolasek.com/blog/"
    with urllib.request.urlopen(url, timeout=8) as response:
        if response.geturl() != url:
            raise ValueError("Unexpected public archive redirect")
        return response.read(1_000_000).decode("utf-8", "replace")


def _versioned(cfg, actions):
    """GitLab rejects a stale edit when its file changed during the scan."""
    for action in actions:
        version = cfg.get("_versions", {}).get(action["file_path"])
        if version and action["action"] in ("update", "delete"):
            action["last_commit_id"] = version
    return actions


def _find_generic_card(html_text: str, link_pat: str) -> tuple[int, int] | None:
    """Universal fallback: locate the source span of the SMALLEST container
    element (article/li/section/div) that wraps the first post link together
    with a heading. Uses the stdlib HTML parser with real source positions, so
    it works on ANY card markup — no assumptions about class names. This is
    what lets bvtech.org's custom blog cards get injected, not just <article>s."""
    import re as _re

    # v1.44.1: a post's link can appear OUTSIDE its card first (JSON-LD blocks,
    # raw head links) — try every occurrence until one is inside a real card,
    # instead of giving up on the first non-card hit.
    for _m in list(_re.finditer(link_pat, html_text))[:20]:
        span = _find_card_at(html_text, _m.start())
        if span:
            return span
    return None


def _find_card_at(html_text: str, link_pos: int) -> tuple[int, int] | None:
    from html.parser import HTMLParser

    lines = html_text.split("\n")
    line_off = [0]
    for ln in lines:
        line_off.append(line_off[-1] + len(ln) + 1)

    class _P(HTMLParser):
        # v1.39: <a> counts as a container too — modern card grids often make
        # the whole card ONE anchor (<a class="card"><h3>...</h3>...</a>), so
        # the smallest element wrapping the link+heading IS the link itself.
        CONTAINERS = ("article", "li", "section", "div", "a")

        def __init__(self):
            super().__init__(convert_charrefs=False)
            self.stack: list[tuple[str, int]] = []
            self.headings: list[int] = []
            self.best: tuple[int, int] | None = None

        def _off(self) -> int:
            ln, col = self.getpos()
            return line_off[ln - 1] + col

        def handle_starttag(self, tag, attrs):
            if tag in self.CONTAINERS:
                self.stack.append((tag, self._off()))
            if tag in ("h1", "h2", "h3", "h4", "h5", "h6"):
                self.headings.append(self._off())
            elif tag in ("div", "span", "p", "strong", "b"):
                # Heading-less cards: a class named *title* is the headline.
                cls = next((v for k, v in attrs if k == "class" and v), "")
                if "title" in cls.lower():
                    self.headings.append(self._off())

        def handle_endtag(self, tag):
            if tag not in self.CONTAINERS:
                return
            for i in range(len(self.stack) - 1, -1, -1):
                if self.stack[i][0] == tag:
                    start = self.stack[i][1]
                    end = self._off() + len(tag) + 3          # '</tag>'
                    del self.stack[i:]
                    span = end - start
                    if (start <= link_pos < end and span < 6000
                            and any(start <= h < end for h in self.headings)):
                        if self.best is None or span < (self.best[1] - self.best[0]):
                            self.best = (start, end)
                    break

    p = _P()
    try:
        p.feed(html_text)
        p.close()
    except Exception:  # noqa: BLE001 — malformed HTML: give up, never corrupt
        return None
    return p.best


def _swap_card_date(card: str, date_str: str) -> tuple[str, int]:
    """Replace the visible date in a single card with `date_str` ("October 19,
    2026"), matching the card's own case and format. Handles full dates after a
    '>' or a middot separator in ANY case (Titlecase or ALL-CAPS), ISO dates,
    and — only if no full date matched — a year-less badge ("· August 22").
    Returns (new_card, n_swapped). Shared by _rewrite_card (new posts) and
    redate_listings (re-stamping an existing card to its post's true date)."""
    import re as _re
    if not date_str:
        return card, 0
    n = 0
    _mid = r"·|&middot;|&#0*183;|&#x0*[bB]7;|&bull;"

    def _dated(m):
        return m.group(1) + (date_str.upper() if m.group(2).split()[0].isupper()
                             else date_str) + m.group(3)
    card, _n = _re.subn(r"(>\s*)([A-Za-z]+ \d{1,2}, \d{4})(\s*(?:<|" + _mid + r"))",
                        _dated, card, count=1); n += _n
    card, _n = _re.subn(r"(>\s*)(\d{4}-\d{2}-\d{2})(\s*<)",
                        lambda m: m.group(1) + date_str + m.group(3), card, count=1); n += _n
    card, _n = _re.subn(r"((?:" + _mid + r")\s*)([A-Za-z]+ \d{1,2}, \d{4})(\s*)",
                        lambda m: m.group(1) + (date_str.upper()
                                                if m.group(2).split()[0].isupper()
                                                else date_str) + m.group(3),
                        card, count=1); n += _n
    if not n:
        # Year-less badge ("NEW · JUNE 22", "· August 22") — swap month+day,
        # keep the badge text. Only when NO full date matched (a card with a
        # full date has no bare month-day, so this can't hit prose).
        _md = date_str.rsplit(",", 1)[0]          # "October 19, 2026" -> "October 19"
        card, _n = _re.subn(r"\b(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|"
                            r"SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER) \d{1,2}\b(?!, \d{4})",
                            _md.upper(), card, count=1); n += _n
        card, _n = _re.subn(r"\b(January|February|March|April|May|June|July|August|"
                            r"September|October|November|December) \d{1,2}\b(?!, \d{4})",
                            _md, card, count=1); n += _n
    return card, n


def _rewrite_card(card: str, *, title: str, url: str, excerpt: str,
                  date_str: str, link_pat: str) -> str:
    """Turn a cloned card into the new post's card (links, heading, excerpt, date)."""
    import html as _html
    import re as _re
    card = _re.sub(link_pat, f'href="{url}"', card)
    card, n_head = _re.subn(r"(<h[1-6][^>]*>\s*(?:<a[^>]*>)?)(.*?)((?:</a>\s*)?</h[1-6]>)",
                            lambda m: m.group(1) + _html.escape(title) + m.group(3),
                            card, count=1, flags=_re.S)
    if not n_head:
        # Heading-less cards: rewrite the first element whose class says "title".
        card = _re.sub(r'(<(\w+)[^>]*class="[^"]*[Tt]itle[^"]*"[^>]*>)(.*?)(</\2>)',
                       lambda m: m.group(1) + _html.escape(title) + m.group(4),
                       card, count=1, flags=_re.S)
    # v1.47.6: the fresh excerpt goes in as a SENTINEL until the date swaps are
    # done. The no-year date swap used to hit month-day mentions INSIDE the new
    # excerpt text ("...the rest of the June 9 KEV additions" turned into "the
    # rest of the April 5 KEV additions") - prose must never be date-swapped.
    _SENT = "\x00PULSE-EXCERPT\x00"
    if _re.search(r'class="excerpt"', card):
        card = _re.sub(r'(<p[^>]*class="excerpt"[^>]*>)(.*?)(</p>)',
                       lambda m: m.group(1) + _SENT + m.group(3),
                       card, count=1, flags=_re.S)
    elif excerpt:
        # v1.40: cards without class="excerpt" kept the CLONED post's summary —
        # every card on bvtech.org showed the same stale text. The first
        # substantial paragraph (>=40 chars of plain text) is the summary.
        card = _re.sub(r"(<p[^>]*>)([^<]{40,}?)(</p>)",
                       lambda m: m.group(1) + _SENT + m.group(3),
                       card, count=1)
    # v1.93: all date-swap logic (any-case, ISO, year-less badge) now lives
    # in the shared _swap_card_date so re-stamping an existing card to its
    # post's true date uses the exact same rules. Empty date_str leaves it.
    card, _ = _swap_card_date(card, date_str)
    return card.replace(_SENT, _html.escape(excerpt))


def inject_post_into_listing(listing_html: str, *, title: str, url: str,
                             excerpt: str, date_str: str, style: str,
                             file_dir: str = "blog") -> tuple[str, bool]:
    """Clone the newest post card in a listing page and insert a fresh card for
    `url` at the top of the posts grid. Returns (new_html, changed). Never raises;
    returns (listing_html, False) when the listing already has the post or its
    card structure isn't recognized (so a weird page is left untouched, not
    corrupted)."""
    import html as _html
    h = listing_html
    # Already listed under ANY href form (absolute/relative) -> never re-inject.
    if f'href="{url}"' in h or _slug_listed(h, _slug_of(url)):
        return h, False
    link_pat = _link_pat_for(style, file_dir, clean=url.startswith(SITES["txplants"]["site"] + "/"))
    # A featured link above a card grid is not a card. In particular the
    # introduction to Texas Roots links to another post. Cloning that section
    # duplicated its h1 and bypassed the archive, RSS and search adapters.
    grid = re.search(r'<div class="blog-grid">', h)
    if grid and style == "blog-file":
        card = re.match(r'\s*(<a [^>]*class="blog-card"[^>]*>.*?</a>)', h[grid.end():], re.S)
        if not card or not _single_card(card[1], link_pat):
            return h, False
        copy = _rewrite_card(card[1], title=title, url=url, excerpt=excerpt,
                             date_str=date_str, link_pat=link_pat)
        if url not in copy or _html.escape(title) not in copy:
            return h, False
        return h[:grid.end()] + "\n" + copy + h[grid.end():], True
    # Prefer the standard posts grid (leaves any 'featured' card alone).
    grid = re.search(r'<div[^>]*class="[^"]*\bposts\b[^"]*"[^>]*>', h)
    art_re = re.compile(r'<article\b[^>]*>.*?</article>', re.S | re.I)
    template = None
    if grid:
        for m in art_re.finditer(h, grid.end()):
            if _single_card(m.group(0), link_pat):
                template = m
                break
    if not template:
        for m in art_re.finditer(h):
            if _single_card(m.group(0), link_pat):
                template = m
                break
    if template:
        card = _rewrite_card(template.group(0), title=title, url=url, excerpt=excerpt,
                             date_str=date_str, link_pat=link_pat)
        pos = grid.end() if (grid and grid.end() <= template.start()) else template.start()
        return h[:pos] + "\n" + card + "\n" + h[pos:], True
    # Strategy 2 — universal: any container element (div/li/section) that wraps
    # a post link + heading, found with a real parser. Handles custom card
    # markup (bvtech.org's blog index) with zero class-name assumptions.
    span = _find_generic_card(h, link_pat)
    if not span or not _single_card(h[span[0]:span[1]], link_pat):
        return h, False
    card = _rewrite_card(h[span[0]:span[1]], title=title, url=url, excerpt=excerpt,
                         date_str=date_str, link_pat=link_pat)
    return h[:span[0]] + card + "\n" + h[span[0]:], True


def _single_card(card, pattern):
    # A malformed archive can contain a hundred headings under one article.
    # Never turn every matching archive link into a single post URL.
    return (len(card) <= 6000 and len(re.findall(r"<h[1-6]\b", card, re.I)) <= 1
            and len(set(re.findall(pattern, card))) == 1)


def _link_pat_for(style: str, file_dir: str = "blog", *, clean: bool = False) -> str:
    suffix = r'(?:\.html)?"' if clean else r'\.html"'
    return (r'href="[^"]*' + re.escape(file_dir) + r'/[a-z0-9\-]+' + suffix
            if style == "blog-file" else r'href="(?:https?://(?:www\.)?jordanpolasek\.com)?/[a-z0-9\-]{6,}/"')


def _ai_inject_listing(html_text: str, *, title: str, url: str, excerpt: str,
                       date_str: str, link_pat: str) -> tuple[str, bool]:
    """v1.39 last resort: when the deterministic card-finder can't parse the
    page's markup, have an LLM clone the page's OWN newest card for the new
    post. The model only AUTHORS the card + names an anchor; the splice itself
    is deterministic and validated hard (the anchor must exist verbatim near
    the first post link, the card must link the new URL and carry its title) —
    a wrong answer changes NOTHING, exactly like an unrecognized listing today.

    v1.92: this runs on the FREE LLM (Groq) when one is configured — ai.complete
    routes single-shot calls there first. Gating this on ai.enabled() (an
    Anthropic key) was a silent trap: turning Claude OFF to save cost killed
    this fallback, which froze every listing whose custom markup the
    deterministic finder can't clone (jordanpolasek.com's homepage, tx-plants'
    Field Notes, bvtech.org's /blog/) while /news/ — deterministically parseable
    — kept updating. Accept EITHER engine so the repair never depends on a paid
    balance again."""
    import html as _html
    import re as _re
    from . import ai as ai_svc
    if not (ai_svc.enabled() or ai_svc.free_llm_enabled()):
        return html_text, False
    m = _re.search(link_pat, html_text)
    if not m:
        return html_text, False
    frag = html_text[max(0, m.start() - 4000): m.start() + 4000]
    system = (
        "You are an exact HTML templating engine for a static blog listing page. "
        "Clone the existing post-card markup for a NEW post: same tags, same class "
        "names, same attribute style, same indentation. Never invent classes or "
        "restructure anything. Reply in EXACTLY this format (nothing else):\n"
        "ANCHOR: <the first 60-120 characters of the newest existing post card, copied "
        "VERBATIM from the fragment starting at its opening tag; the new card will be "
        "inserted immediately before this text>\n"
        "CARD_START\n<the new card's html>\nCARD_END")
    user = (f"New post to insert:\nTITLE: {title}\nURL: {url}\nDATE: {date_str}\n"
            f"EXCERPT: {excerpt}\n\nListing page fragment:\n{frag}")
    try:
        raw = ai_svc.complete(system, user, max_tokens=1600)
    except Exception:  # noqa: BLE001 — AI down: behave like "not recognized"
        return html_text, False
    am = _re.search(r"ANCHOR:[ \t]*(.+)", raw)
    cm = _re.search(r"CARD_START\s*\n(.*?)\nCARD_END", raw, _re.S)
    if not am or not cm:
        return html_text, False
    anchor = am.group(1).strip()[:200]
    card = cm.group(1).strip()
    idx = html_text.find(anchor)
    # Validation gauntlet — every miss returns the page untouched.
    if (len(anchor) < 20 or idx < 0 or not card or len(card) > 4000
            or f'href="{url}"' not in card
            or (title[:40] not in card and _html.escape(title)[:40] not in card)
            or "<html" in card.lower() or "<body" in card.lower()
            or abs(idx - m.start()) > 8000):
        return html_text, False
    return html_text[:idx] + card + "\n" + html_text[idx:], True


def _inject_listing(html_text: str, *, title: str, url: str, excerpt: str,
                    date_str: str, style: str, allow_ai: bool = True,
                    file_dir: str = "blog") -> tuple[str, bool]:
    """Deterministic injection first; AI card-clone fallback when the markup
    isn't recognized (and Claude is connected). This is what publish and
    sync_listings actually call."""
    new_html, changed = inject_post_into_listing(
        html_text, title=title, url=url, excerpt=excerpt,
        date_str=date_str, style=style, file_dir=file_dir)
    clean = url.startswith(SITES["txplants"]["site"] + "/")
    if changed or f'href="{url}"' in html_text or not allow_ai or _slug_listed(html_text, _slug_of(url)):
        return new_html, changed
    return _ai_inject_listing(html_text, title=title, url=url, excerpt=excerpt,
                              date_str=date_str,
                              link_pat=_link_pat_for(style, file_dir, clean=clean))


def _newest_skeleton(cfg: dict, style: str) -> str | None:
    """Fetch the most recent post's HTML to clone header/footer/CSS from."""
    import base64
    if style == "blog-file":
        _fd = cfg.get("file_dir", "blog")
        tree = _HTTP("GET", f"{_proj_url(cfg)}/repository/tree?path={_fd}&ref={cfg['branch']}&per_page=100",
                     cfg["token"])
        files = sorted([t["path"] for t in tree if t.get("type") == "blob"
                        and t["path"].endswith(".html")
                        and t["path"] != f"{_fd}/index.html"], reverse=True)
        for path in files[:5]:
            try:
                f = _HTTP("GET", f"{_proj_url(cfg)}/repository/files/"
                          f"{urllib.parse.quote_plus(path)}?ref={cfg['branch']}", cfg["token"])
                return base64.b64decode(f["content"]).decode("utf-8", "replace")
            except Exception:  # noqa: BLE001
                continue
        return None
    tree = _HTTP("GET", f"{_proj_url(cfg)}/repository/tree?ref={cfg['branch']}&per_page=100",
                 cfg["token"])
    dirs = [t["path"] for t in tree if t.get("type") == "tree"
            and t["path"] != "observe"
            and not t["path"].startswith((".", "_", "assets", "static", "css", "js", "img"))]
    for d in sorted(dirs, reverse=True):
        if cfg.get("_jp_build") and (d in {"blog", "work", "resume", "topics", "private", "scripts"}
                                     or d.startswith(_PAGE_SLUGS)):
            continue
        try:
            f = _HTTP("GET", f"{_proj_url(cfg)}/repository/files/"
                      f"{urllib.parse.quote_plus(d + '/index.html')}?ref={cfg['branch']}",
                      cfg["token"])
            page = base64.b64decode(f["content"]).decode("utf-8", "replace")
            if cfg.get("_jp_build") and ('class="article"' not in page or 'class="content"' not in page):
                continue
            return page
        except Exception:  # noqa: BLE001
            continue
    return None


# --------------------------------------------------------------------------- #
# v1.171 ONE NEW POST PER SITE PER DAY — the hard failsafe.
# Several bots publish to the same domains (bvtech.org got the 9:00 SMB article,
# the 9:30 KEV briefing AND the Tech Dispatch — three posts a day, which reads
# as an automated content farm to Google). Every website bot funnels through
# publish(), so the cap lives HERE, keyed by DOMAIN (bvtech + bvtech_news share
# bvtech.org) and by the CENTRAL-time calendar day. Two independent checks:
#   1. a ledger written on every successful new post, and
#   2. the live repo itself — any 'blog: <title> (via Pulse)' post commit since
#      Central midnight — so a post made by ANY process still counts.
# Re-publishing an existing slug (repair / retry) is never blocked. Only an
# explicit operator override (post["allow_second_today"]) bypasses the cap.
# --------------------------------------------------------------------------- #
DAILY_GUARD_PROVIDER = "site_daily_guard"
DAILY_CAP_PREFIX = "DAILY CAP:"
_MAINT_COMMIT_PREFIXES = ("blog: sync listings", "blog: remove ", "blog: refresh ",
                          "blog: rebuild ", "blog: re-render ", "blog: re-date",
                          "blog: bvtech news", "blog: trim")


def daily_cap_enabled() -> bool:
    """ON in production. Only the offline test suite turns it off (it publishes
    many fake posts to the same fake site in one run)."""
    import os as _os
    return str(_os.environ.get("PULSE_SITE_DAILY_CAP", "1")).strip().lower() not in (
        "0", "false", "off", "no")


def _domain_of(site: str) -> str:
    return SITES[site]["site"].split("//", 1)[-1].strip("/").lower()


# v1.180: bvtech.org intentionally publishes TWO distinct posts a day — the SMB
# blog article (site "bvtech") AND the daily CISA-KEV briefing (site
# "bvtech_news"). Both resolve to the same domain, so a single per-DOMAIN daily
# guard let the blog (which runs first in the channel order) trip the guard and
# STARVE the news briefing every single day — which is exactly why "This Week in
# Cybersecurity" froze on the newest briefing while the blog + KEV marquee stayed
# current. Give the news briefing its own guard lane so each gets one post/day.
_NEWS_LANE_SITES = {"bvtech_news"}


def _guard_key(site: str) -> str:
    base = _domain_of(site)
    return base + "#news" if site in _NEWS_LANE_SITES else base


def _is_post_commit(title: str) -> bool:
    t = (title or "").strip()
    return (t.startswith("blog: ") and t.endswith("(via Pulse)")
            and not any(t.startswith(p) for p in _MAINT_COMMIT_PREFIXES))


def site_posted_today(db: Session, site: str, now: datetime | None = None, *,
                      check_repo: bool = True, strict: bool = False) -> dict | None:
    """Has this site's DOMAIN already received a NEW post today (Central time)?
    Returns {"slug", "title", "source"} or None. Fails OPEN on API errors (the
    ledger still guards Pulse's own publishers) so a GitLab blip never freezes
    posting."""
    if not daily_cap_enabled():
        return None
    biz = biz_now(now)
    today = biz.date().isoformat()
    dom = _guard_key(site)
    conn = secure_config.get_platform(db, DAILY_GUARD_PROVIDER)
    led = (((conn.config if conn else None) or {}).get(dom)) or {}
    if isinstance(led, dict) and led.get("date") == today:
        return {"slug": led.get("slug"), "title": led.get("title"), "source": "ledger"}
    # v1.180: the news-briefing lane is guarded ONLY by its own ledger entry (above)
    # plus content_autopilot's per-channel day guard — never by the shared repo
    # commit scan below, which cannot tell a news "blog:" commit from the SMB blog's
    # own and would otherwise let the blog's daily post starve the briefing.
    if not check_repo or site in _NEWS_LANE_SITES:
        return None
    try:
        cfg = get_config(db, site)
        if not cfg["configured"] or cfg.get("forge") == "github":
            return None
        since = biz.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
        commits = _HTTP("GET", f"{_proj_url(cfg)}/repository/commits?ref_name="
                        f"{urllib.parse.quote_plus(cfg['branch'])}&per_page=50&since="
                        f"{urllib.parse.quote_plus(since.isoformat())}", cfg["token"])
        if strict and not isinstance(commits, list):
            raise RuntimeError("No commit history")
        for c in commits or []:
            t = (c.get("title") or "").strip()
            if _is_post_commit(t):
                return {"slug": None, "title": t[len("blog: "):-len("(via Pulse)")].strip(),
                        "source": "repo"}
    except Exception:  # noqa: BLE001
        if strict:
            raise
        return None
    return None


def confirm_candidate(cfg, candidate, stamp):
    """A missing target permits retry only on a confirmed file lookup."""
    import base64, html
    try:
        f = _HTTP("GET", f"{_proj_url(cfg)}/repository/files/"
                  f"{urllib.parse.quote_plus(candidate['path'])}?ref={cfg['branch']}", cfg["token"])
    except RuntimeError as exc:
        if str(exc).startswith("GitLab 404:") and "file" in str(exc).lower():
            return False
        raise
    source = html.unescape(base64.b64decode(f["content"]).decode("utf-8"))
    if candidate["title"] not in source or stamp not in source:
        raise ValueError("conflicting version")
    return True


def _record_daily_post(db: Session, site: str, slug: str, title: str,
                       now: datetime | None = None) -> None:
    try:
        conn = secure_config.get_platform(db, DAILY_GUARD_PROVIDER)
        raw = dict((conn.config if conn else None) or {})
        raw[_guard_key(site)] = {"date": biz_now(now).date().isoformat(), "slug": slug,
                                 "title": (title or slug)[:140], "site": site,
                                 "at": datetime.now(timezone.utc).isoformat()}
        secure_config.upsert_platform(db, DAILY_GUARD_PROVIDER, "Site daily post guard",
                                      "Publishing", raw)
    except Exception:  # noqa: BLE001 — the repo check still guards
        db.rollback()


def _daily_cap_result(site: str, g: dict) -> dict:
    what = g.get("title") or g.get("slug") or "a post"
    return {"ok": False, "capped": True,
            "error": (f"{DAILY_CAP_PREFIX} {SITES[site]['site']} already got today's post "
                      f"(“{what[:90]}”). One new post per site per day keeps Google "
                      "happy - the next one ships tomorrow.")}


def publish(db: Session, post: dict, site: str = "jp") -> dict:
    """Commit the rendered post to the site repo. Returns {ok, sha, url, slug}."""
    meta = SITES[site]
    cfg = get_config(db, site)
    if not cfg["configured"]:
        return {"ok": False, "error": f"{meta['site']} not connected (GitLab token needed)"}
    slug = post.get("slug") or _slugify(post.get("title") or "")
    fdir = meta.get("file_dir", "blog")
    file_path = (f"{fdir}/{slug}.html" if cfg["style"] == "blog-file"
                 else f"{slug}/index.html")
    public_url = _post_url_for(meta, file_path, cfg["style"])
    if not post.get("allow_second_today"):
        try:
            g = site_posted_today(db, site)
            if g and g.get("slug") != slug and _fetch_file(cfg, file_path) is None:
                return _daily_cap_result(site, g)
        except Exception as e:  # noqa: BLE001 — a GitLab outage fails this publish too
            return {"ok": False, "error": f"daily-cap check failed ({str(e)[:160]}); retry later"}
    try:
        from . import content_studio
        # Adaptive: a generated site (Astro/Next/Hugo/...) only ships what its
        # build produces — publish MARKDOWN into its content folder, cloned from
        # its own newest post. The generator then builds the page AND all its
        # listing/index pages for us.
        company = site in ("bvtech", "bvtech_news") and post.get("daily_create_only")
        if company:
            if post.get("edition") != ("news" if site == "bvtech_news" else "bvtech"):
                return {"ok": False, "error": "Wrong edition for this publisher"}
            if cfg.get("forge") == "github" or cfg["style"] != "blog-file":
                return {"ok": False, "error": "Daily editions need the BVTech website repository"}
        layout = {"format": "html"} if company else detect_layout(cfg)
        if layout["format"] == "markdown":
            ops = _repo_ops(cfg)
            excerpt_md = (post.get("description") or post.get("excerpt")
                          or content_studio._excerpt_from_html(post.get("html") or ""))[:220]
            sample = ops["fetch"](layout["sample_path"]) or "---\ntitle: x\n---\n"
            ext = layout["sample_path"].rsplit(".", 1)[-1]
            md_path = f"{layout['content_dir']}/{slug}.{ext}"
            md_url = f"{meta['site']}/blog/{slug}/"
            current_md = ops["fetch"](md_path)
            exists_md = current_md is not None
            content_md = _markdown_for(post, slug, sample, excerpt_md)
            if current_md == content_md:
                return {"ok": True, "unchanged": True, "slug": slug, "url": md_url,
                        "sha": cfg.get("_versions", {}).get(md_path), "listing_generated": True,
                        "content_path": md_path, "listings_updated": [], "listings_skipped": []}
            sha = ops["commit"](md_path, content_md,
                                f"blog: {post.get('title', slug)[:80]} (via Pulse)",
                                exists_md)
            if not exists_md:
                _record_daily_post(db, site, slug, post.get("title") or slug)
            conn = secure_config.get_platform(db, meta["provider"])
            raw = dict((conn.config if conn else None) or {})
            # GitLab pipelines report the build status.
            # GitHub-forge commits deploy via Cloudflare's GitHub integration,
            # which doesn't report back here — skip the pending watch for those.
            if cfg.get("forge") != "github":
                pending = list(raw.get("pending") or [])
                pending.append({"sha": sha, "slug": slug,
                                "at": datetime.now(timezone.utc).isoformat(), "checks": 0})
                raw["pending"] = pending[-10:]
                secure_config.upsert_platform(db, meta["provider"], meta["name"],
                                              "Publishing", raw)
            from . import cloudflare
            purge = cloudflare.purge_urls(db, site, [md_url, f"{meta['site']}/blog/",
                                                     f"{meta['site']}/"])
            return {"ok": True, "sha": sha, "slug": slug, "url": md_url,
                    "listings_updated": [], "listings_skipped": [],
                    "listing_generated": True, "engine": layout["engine_file"],
                    "forge": cfg.get("forge", "gitlab"),
                    "content_path": md_path,
                    "cache_purged": purge.get("ok"), "cache_detail": purge.get("detail")}

        generated = _jp_generated(site, cfg)
        if generated:
            if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,160}", slug) or slug in {
                    "about", "blog", "contact", "work", "resume", "topics", "private", "scripts"}:
                return {"ok": False, "error": "Invalid portfolio article path"}
            cfg["_jp_build"] = True
        _post = {**post, "slug": slug, "site": meta["site"], "org": meta["org"],
                 "path_style": cfg["style"],
                 "author_url": ("https://bvtech.org/jordan-polasek/" if site == "bvtech" else meta["author_url"])}
        chrome = (_fetch_file(cfg, meta.get("chrome_page", "blog/index.html"))
                  if meta.get("render") == "chrome" else None)
        if company and (not chrome or "</head>" not in chrome or "</body>" not in chrome):
            return {"ok": False, "error": "Missing BVTech archive template"}
        if chrome:
            # v1.99: bvtech.org posts are a clean article inside the site's own
            # chrome - cloning the "newest" post (alphabetically: an April 26
            # Cisco article) leaked its breadcrumb, date, tags and body.
            rendered = content_studio.render_in_chrome(_post, chrome)
        else:
            skeleton = _newest_skeleton(cfg, cfg["style"])
            rendered = content_studio.render(
                _post, skeleton_html=skeleton, content_classes=meta["content_classes"])
            # v1.41: the cloned skeleton carries the ORIGINAL post's visible date
            # - swap that exact stale date for today's so the page tells the truth.
            rendered = _refresh_cloned_date(rendered, skeleton)
        # Idempotent: if this slug was already published (same-day re-run, retry
        # after a partial failure, deliberate re-publish), OVERWRITE it instead
        # of letting GitLab reject the commit with "file already exists".
        existing = _fetch_file(cfg, file_path)
        exists = existing is not None
        if post.get("daily_create_only") and exists:
            return {"ok": False, "error": "An article already owns this path"}
        if generated and ('class="article"' not in rendered or 'class="content"' not in rendered
                          or not re.search(r'"@type"\s*:\s*"(?:BlogPosting|Article)"', rendered)
                          or not re.search(r'"datePublished"\s*:\s*"\d{4}-\d\d-\d\d', rendered)
                          or re.search(r'<meta [^>]*\bnoindex\b', rendered, re.I)
                          or (exists and 'class="article"' not in existing)):
            return {"ok": False, "error": "Portfolio builder requires a dated, indexable article"}
        actions = [] if existing == rendered else [
            {"action": "update" if exists else "create", "file_path": file_path, "content": rendered}]

        # Add the post to the site's listing pages IN THE SAME COMMIT so it shows
        # up in navigation, not just at its own URL. Best-effort per file: an
        # unrecognized/absent listing is skipped (and reported), never corrupted.
        # v1.79: prefer the composer's own clean one-line excerpt; only fall back
        # to deriving one from the rendered page (which now strips head/style so
        # it can't leak CSS) when the post didn't supply one.
        excerpt = (post.get("description") or post.get("excerpt")
                   or content_studio._excerpt_from_html(rendered))[:220]
        date_str = (datetime.fromisoformat(post["date"]) if company else biz_now()).strftime("%B %-d, %Y")
        listings_updated, listings_skipped = [], []
        required = ("blog/index.html", "news/index.html") if site == "bvtech_news" else ("blog/index.html",)
        listings = required if company else (() if generated else meta.get("index_paths", ()))
        for lp in listings:
            current = chrome if company and lp == "blog/index.html" else _fetch_file(cfg, lp)
            if company:
                if not current or not cfg.get("_versions", {}).get(lp):
                    return {"ok": False, "error": "Archive version unavailable"}
                new_html, changed = content_studio.daily_card(
                    current, public_url, post["title"], excerpt, date_str, site == "bvtech_news")
                if not changed:
                    return {"ok": False, "error": "Missing or duplicate archive link"}
                actions.append({"action": "update", "file_path": lp, "content": new_html})
                listings_updated.append(lp)
                continue
            if current is None:
                continue                              # no such listing on this site
            new_html, changed = _inject_listing(
                current, title=post.get("title", slug), url=public_url,
                excerpt=excerpt, date_str=date_str, style=cfg["style"],
                allow_ai=not post.get("daily_create_only") and site != "bvtech_news",
                file_dir=cfg.get("file_dir", "blog"))
            cap = (meta.get("preview_caps") or {}).get(lp)
            if cap:                                   # homepage = preview only
                new_html, trimmed = _trim_listing(new_html, cfg["style"], cap)
                changed = changed or bool(trimmed)
            if changed and new_html != current:
                actions.append({"action": "update", "file_path": lp, "content": new_html})
                listings_updated.append(lp)
            else:
                listings_skipped.append(lp)

        if post.get("daily_create_only") and not generated and "blog/index.html" not in listings_updated:
            return {"ok": False, "error": "Missing archive link"}
        if site == "txplants" and actions:
            from . import field_sitemap
            field_sitemap.stage(cfg, actions, public_url)
        if not actions:
            return {"ok": True, "unchanged": True, "slug": slug, "url": public_url,
                    "sha": cfg.get("_versions", {}).get(file_path), "listing_generated": generated,
                    "content_path": file_path, "listings_updated": [], "listings_skipped": []}
        # Separate commit prefixes keep a briefing from consuming the guide
        # guard when the guide retries later. A fixed KEV slug guards its lane.
        prefix = "kev" if company and site == "bvtech_news" else "blog"
        commit = _HTTP("POST", f"{_proj_url(cfg)}/repository/commits", cfg["token"], {
            "branch": cfg["branch"],
            "commit_message": f"{prefix}: {post.get('title', slug)[:80]} (via Pulse)",
            "actions": _versioned(cfg, actions),
        })
        sha = commit.get("id")
        if not sha:
            return {"ok": False, "error": "Repository receipt unavailable"}
        if not exists:
            _record_daily_post(db, site, slug, post.get("title") or slug)
        conn = secure_config.get_platform(db, meta["provider"])
        raw = dict((conn.config if conn else None) or {})
        pending = list(raw.get("pending") or [])
        pending.append({"sha": sha, "slug": slug,
                        "at": datetime.now(timezone.utc).isoformat(), "checks": 0})
        raw["pending"] = pending[-10:]
        secure_config.upsert_platform(db, meta["provider"], meta["name"], "Publishing", raw)
        # Purge Cloudflare's edge cache for everything this commit changed so the
        # new post + updated listings are visible IMMEDIATELY (best-effort; a
        # missing token never blocks the publish).
        from . import cloudflare
        purge = cloudflare.purge_urls(db, "bvtech" if company else site, [public_url]
                                      + ([public_url.removesuffix(".html"), meta["site"] + "/",
                                          meta["site"] + "/explore/", meta["site"] + "/insights.xml"] if company else [])
                                      + ([meta["site"] + "/", meta["site"] + "/blog/"] if generated else [])
                                      + [f"{meta['site']}/{lp}".replace("/index.html", "/")
                                         for lp in listings_updated])
        return {"ok": True, "sha": sha, "slug": slug, "url": public_url,
                "listing_generated": generated, "content_path": file_path,
                "listings_updated": listings_updated, "listings_skipped": listings_skipped,
                "cache_purged": purge.get("ok"), "cache_detail": purge.get("detail")}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": str(e)[:300]}


# --------------------------------------------------------------------------- #
# v1.37 GitHub forge support (OPTIONAL) — kept for sites whose repo lives on
# GitHub. The live bvtech.org repo is confirmed on GitLab
# (BVTECHLLC-group/bvtech-website-new), so this path only activates when the
# operator explicitly connects a GitHub token AND leaves github_active on.
# When active, publishing goes through the GitHub Contents API with the same
# adaptive (markdown/frontmatter-clone) pipeline.
# --------------------------------------------------------------------------- #
GITHUB_API = "https://api.github.com"
DEFAULT_GITHUB_REPO = "BVTECHLLC/bvtech-website-new"


def _gh_http(method: str, url: str, token: str, payload: dict | None = None) -> dict | list:
    req = urllib.request.Request(url, method=method,
                                 headers={"Authorization": f"Bearer {token}",
                                          "Accept": "application/vnd.github+json",
                                          "X-GitHub-Api-Version": "2022-11-28",
                                          "User-Agent": "BVTech-OpsPilot"})
    data = json.dumps(payload).encode() if payload is not None else None
    try:
        with urllib.request.urlopen(req, data=data, timeout=30) as r:
            body = r.read().decode()
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            raw = e.read().decode()[:300]
            detail = str(json.loads(raw).get("message", raw))[:200]
        except Exception:  # noqa: BLE001
            pass
        raise RuntimeError(f"GitHub {e.code}: {detail or e.reason}") from e
    return json.loads(body) if body else {}


_GH = _gh_http   # test seam


def _repo_ops(cfg: dict) -> dict:
    """Forge-agnostic repo operations so detect_layout/publish work identically
    against GitLab (API v4) and GitHub (Contents API):
      tree(path)  -> [{"path": str, "type": "blob"|"tree"}]
      fetch(path) -> str | None
      commit(path, content, message, update) -> sha
    """
    import base64
    if cfg.get("forge") == "github":
        repo, branch, token = cfg["project"], cfg["branch"], cfg["token"]

        def tree(path: str = ""):
            try:
                out = _GH("GET", f"{GITHUB_API}/repos/{repo}/contents/"
                          f"{urllib.parse.quote(path)}?ref={branch}", token)
            except Exception:  # noqa: BLE001
                return []
            if isinstance(out, dict):
                out = [out]
            return [{"path": it.get("path"),
                     "type": "tree" if it.get("type") == "dir" else "blob"}
                    for it in out]

        def fetch(path: str):
            try:
                out = _GH("GET", f"{GITHUB_API}/repos/{repo}/contents/"
                          f"{urllib.parse.quote(path)}?ref={branch}", token)
                return base64.b64decode(out["content"]).decode("utf-8", "replace")
            except Exception:  # noqa: BLE001
                return None

        def commit(path: str, content: str, message: str, update: bool):
            payload = {"message": message, "branch": branch,
                       "content": base64.b64encode(content.encode()).decode()}
            if update:
                cur = _GH("GET", f"{GITHUB_API}/repos/{repo}/contents/"
                          f"{urllib.parse.quote(path)}?ref={branch}", token)
                payload["sha"] = cur.get("sha")
            out = _GH("PUT", f"{GITHUB_API}/repos/{repo}/contents/"
                      f"{urllib.parse.quote(path)}", token, payload)
            return (out.get("commit") or {}).get("sha")
        return {"tree": tree, "fetch": fetch, "commit": commit}

    def tree(path: str = ""):
        q = f"&path={urllib.parse.quote_plus(path)}" if path else ""
        try:
            return _HTTP("GET", f"{_proj_url(cfg)}/repository/tree?ref={cfg['branch']}"
                         f"&per_page=100{q}", cfg["token"]) or []
        except Exception:  # noqa: BLE001
            return []

    def fetch(path: str):
        return _fetch_file(cfg, path)

    def commit(path: str, content: str, message: str, update: bool):
        out = _HTTP("POST", f"{_proj_url(cfg)}/repository/commits", cfg["token"], {
            "branch": cfg["branch"], "commit_message": message,
            "actions": _versioned(cfg, [{"action": "update" if update else "create",
                         "file_path": path, "content": content}])})
        return out.get("id")
    return {"tree": tree, "fetch": fetch, "commit": commit}


def gh_verify(db: Session) -> dict:
    """Live check of the bvtech GitHub connection: token + repo reachability."""
    cfg = get_config(db, "bvtech")
    if cfg.get("forge") != "github":
        return {"ok": False, "detail": "No GitHub token stored yet (paste a fine-grained "
                                       "PAT with Contents read/write)."}
    try:
        me = _GH("GET", f"{GITHUB_API}/user", cfg["token"])
        repo = _GH("GET", f"{GITHUB_API}/repos/{cfg['project']}", cfg["token"])
        perm = (repo.get("permissions") or {})
        if not (perm.get("push") or perm.get("admin") or perm.get("maintain")):
            return {"ok": False,
                    "detail": f"Token sees {cfg['project']} but can't WRITE - grant "
                              "Contents: Read and write on the fine-grained token."}
        return {"ok": True, "detail": f"Verified as {me.get('login', '?')} - can publish "
                                      f"to {cfg['project']} (branch {cfg['branch']})."}
    except Exception as e:  # noqa: BLE001
        m = str(e)
        if "401" in m:
            return {"ok": False, "detail": "GitHub rejected the token (401) - generate a "
                                           "new fine-grained PAT."}
        if "404" in m:
            return {"ok": False, "detail": f"Token can't see {cfg['project']} (404) - on the "
                                           "fine-grained token, set Repository access to "
                                           "include it."}
        return {"ok": False, "detail": f"GitHub check failed: {m[:140]}"}


# --------------------------------------------------------------------------- #
# v1.36 Adaptive publishing — detect what KIND of site each repo is and publish
# the format that will actually ship. jordanpolasek.com is plain HTML (commit ->
# live). A generated site (Astro/Next/Hugo/Eleventy) only ships what its BUILD
# produces from its content folder — raw HTML committed into blog/ never appears
# (or breaks the build and gets auto-reverted). That is exactly "Pulse says
# posted but the site never changes." For generated repos we clone the newest
# real post's frontmatter and commit MARKDOWN into the content folder instead.
# --------------------------------------------------------------------------- #
_ENGINE_FILES = ("package.json", "astro.config.mjs", "astro.config.ts", "next.config.js",
                 "next.config.mjs", "hugo.toml", "config.toml", ".eleventy.js",
                 "eleventy.config.js", "gatsby-config.js", "svelte.config.js")
_CONTENT_DIRS = ("src/content/blog", "src/content/posts", "content/blog", "content/posts",
                 "src/posts", "_posts", "posts", "src/pages/blog", "blog")


def detect_layout(cfg: dict) -> dict:
    """{"format": "html"|"markdown", "content_dir": str|None, "sample_path": str|None,
        "engine_file": str|None} — one root-tree call + a few cheap dir probes.
    Forge-agnostic (GitLab or GitHub) via _repo_ops."""
    ops = _repo_ops(cfg)
    root = ops["tree"]("")
    if not root:
        return {"format": "html", "content_dir": None, "sample_path": None, "engine_file": None}
    names = {t.get("path") for t in root if t.get("type") == "blob"}
    engine = next((f for f in _ENGINE_FILES if f in names), None)
    if not engine:
        return {"format": "html", "content_dir": None, "sample_path": None, "engine_file": None}
    for d in _CONTENT_DIRS:
        tree = ops["tree"](d)
        md = sorted([t["path"] for t in tree if t.get("type") == "blob"
                     and t["path"].rsplit(".", 1)[-1] in ("md", "mdx", "markdown")],
                    reverse=True)
        if md:
            return {"format": "markdown", "content_dir": d, "sample_path": md[0],
                    "engine_file": engine}
    # Generated site but no recognizable content dir: fall back to HTML (and the
    # Doctor will say so) rather than guessing blindly.
    return {"format": "html", "content_dir": None, "sample_path": None, "engine_file": engine}


def _markdown_for(post: dict, slug: str, sample_md: str, excerpt: str) -> str:
    """Clone the sample post's frontmatter line-by-line, swapping the values that
    identify the post (title/description/date/slug/draft) and copying everything
    else verbatim — the same 'mimic the site's own newest post' philosophy the
    HTML skeleton cloning uses. Body: the article HTML (all major generators
    render embedded HTML inside markdown)."""
    import json as _json
    today = biz_now().strftime("%Y-%m-%d")
    title_q = _json.dumps((post.get("title") or slug)[:180])
    desc_q = _json.dumps((excerpt or "")[:220])
    fm_lines, body_start = [], 0
    lines = sample_md.split("\n")
    if lines and lines[0].strip() == "---":
        for i in range(1, len(lines)):
            if lines[i].strip() == "---":
                body_start = i
                break
            fm_lines.append(lines[i])
    out, seen = ["---"], set()
    def put(key: str, val: str):
        out.append(f"{key}: {val}")
        seen.add(key.lower())
    for ln in fm_lines:
        m = re.match(r"^([A-Za-z_][\w-]*)\s*:", ln)
        if not m:
            out.append(ln)                      # nested/list lines: copy verbatim
            continue
        key, lk = m.group(1), m.group(1).lower()
        if lk == "title":
            put(key, title_q)
        elif lk in ("description", "excerpt", "summary", "subtitle"):
            put(key, desc_q)
        elif lk in ("date", "pubdate", "publishdate", "published", "publish_date",
                    "created", "updateddate", "updated"):
            put(key, today)
        elif lk == "slug":
            put(key, slug)
        elif lk == "draft":
            put(key, "false")
        else:
            out.append(ln)                      # keep the site's own metadata as-is
            seen.add(lk)
    if "title" not in seen:
        put("title", title_q)
    if "description" not in seen:
        put("description", desc_q)
    if "date" not in seen and "pubdate" not in seen:
        put("date", today)
    out.append("---")
    body = post.get("html") or post.get("body") or ""
    return "\n".join(out) + "\n\n" + body + "\n"


def _tree_all(cfg: dict, path: str | None = None) -> list[dict]:
    """Every entry of a repo directory. v1.98: paginated - the old single
    per_page=100 call silently hid every post past the first 100 files."""
    q = f"path={urllib.parse.quote(path)}&" if path else ""
    out: list[dict] = []
    for page in range(1, 201):
        batch = _HTTP("GET", f"{_proj_url(cfg)}/repository/tree?{q}ref={cfg['branch']}"
                      f"&per_page=100&page={page}", cfg["token"])
        out += batch or []
        if not batch or len(batch) < 100:
            break
    else:
        raise RuntimeError("Repository pagination limit reached, refusing partial inventory")
    return out


def _list_all_html(cfg: dict) -> list[str]:
    """Every .html file in the repo (recursive), for site-wide passes like the
    nav sweep and the broken-link scan. Paginated; bounded to 30 pages."""
    q = urllib.parse.quote
    out: list[str] = []
    for page in range(1, 31):
        batch = _HTTP("GET", f"{_proj_url(cfg)}/repository/tree?recursive=true&per_page=100"
                      f"&page={page}&ref={cfg['branch']}", cfg["token"])
        out += batch or []
        if not batch or len(batch) < 100:
            break
    return [t["path"] for t in out if t.get("type") == "blob" and t["path"].endswith(".html")]


def _list_post_paths(cfg: dict, style: str) -> list[str]:
    """All post files in the repo for this site's layout, newest-ish first."""
    if style == "blog-file":
        _fd = cfg.get("file_dir", "blog")
        tree = _tree_all(cfg, _fd)
        return sorted([t["path"] for t in tree if t.get("type") == "blob"
                       and t["path"].endswith(".html")
                       and not t["path"].endswith("index.html")], reverse=True)
    tree = _tree_all(cfg)
    dirs = [t["path"] for t in tree if t.get("type") == "tree"
            and t["path"] != "observe"
            and not t["path"].startswith((".", "_", "assets", "static", "css", "js",
                                          "img", "images", "fonts", "blog", "book",
                                          "cdn-cgi", "functions"))]
    return [f"{d}/index.html" for d in sorted(dirs, reverse=True)]


def _post_meta_from_html(page_html: str) -> tuple[str, str]:
    """Pull (title, excerpt) out of a published post page."""
    import html as _h
    t = re.search(r"<title>(.*?)</title>", page_html, re.S)
    title = _h.unescape((t.group(1) if t else "").split("|")[0].strip()) or "Untitled"
    d = re.search(r'<meta\s+name="description"\s+content="(.*?)"', page_html, re.S)
    excerpt = _h.unescape(d.group(1).strip()) if d else ""
    if len(excerpt) > 220:
        # v1.47.6: cut on a word boundary — the hard [:220] slice left cards
        # ending mid-word ("...and the rest of the June 9 KEV additio").
        excerpt = excerpt[:220].rsplit(" ", 1)[0].rstrip(" ,;:-") + "…"
    return title[:180], excerpt


def _post_url_for(meta: dict, path: str, style: str) -> str:
    if style == "blog-file":
        if meta.get("clean_blog"):
            path = path.removesuffix(".html")
        return f"{meta['site']}/{path}"
    return f"{meta['site']}/{path.removesuffix('index.html')}"


def sync_listings(db: Session, site: str, *, limit: int = 15) -> dict:
    """BACKFILL: find published posts that exist in the repo but are missing
    from the blog listing pages (the pre-v1.28 'orphaned post' situation) and
    inject them — one commit per site, then purge the Cloudflare cache. Safe to
    run any time: already-listed posts are untouched, and an unrecognized
    listing is skipped, never corrupted."""
    meta = SITES[site]
    cfg = get_config(db, site)
    if not cfg["configured"]:
        return {"ok": False, "error": f"{meta['site']} not connected (GitLab token needed)"}
    if _jp_generated(site, cfg) or detect_layout(cfg)["format"] == "markdown":
        return {"ok": True, "added": [],
                "detail": "generated site - the build produces its own blog index; nothing to sync"}
    if cfg.get("forge") == "github":
        return {"ok": False, "error": "GitHub site with an unrecognized layout - run the "
                                      "Doctor for details"}
    try:
        all_paths = _list_post_paths(cfg, cfg["style"])
        if meta.get("backfill_prefix"):
            all_paths = [p for p in all_paths
                         if _slug_of(p).startswith((meta["backfill_prefix"],
                                                   "this-week-in-cybersecurity-"))]
        post_paths = all_paths[:60]          # repair pass stays bounded
        listings = {lp: _fetch_file(cfg, lp) for lp in meta.get("index_paths", ())}
        listings = {lp: h for lp, h in listings.items() if h is not None}
        if _bv_generated(site, cfg):
            listings.pop("index.html", None)
        if not listings:
            return {"ok": False, "error": "no listing pages found in the repo"}
        date_str = biz_now().strftime("%B %-d, %Y")
        added, actions, purge_urls = [], [], []
        ai_misses: dict[str, int] = {}
        page_fetches = 0
        # v1.98: backfill scans EVERY post (was the first 60 by name, which hid
        # new posts); only missing ones cost an API call, capped per run.
        for path in (all_paths if meta.get("backfill", True) else []):
            if cfg["style"] == "slug-folder" and (_slug_of(path).startswith(_PAGE_SLUGS)
                    or _slug_of(path) in {"work", "topics", "private", "scripts"}):
                continue
            url = _post_url_for(meta, path, cfg["style"])
            rel = url.replace(meta["site"], "")            # href form used in listings
            slug = _slug_of(path)
            # v1.42: listed-detection by SLUG across any href form — exact-string
            # matching re-injected "already listed" posts on every sync (the
            # duplicate-card spam on bvtech.org's blog page).
            caps = meta.get("preview_caps") or {}
            missing = [lp for lp, h in listings.items()
                       if lp not in caps and not _slug_listed(h, slug)]
            if not missing:
                continue
            if page_fetches >= 40:
                break                        # bounded API use per run
            page_fetches += 1
            page = _fetch_file(cfg, path)
            if not page:
                continue
            title, excerpt = _post_meta_from_html(page)
            # v1.46: date the backfilled card by the POST'S own date — stamping
            # TODAY on every backfilled card made whole batches look same-day
            # published (the "multi post per day" spam look). v1.47.6: page
            # date first, first-commit fallback (see _post_date_label).
            post_date = _post_date_label(cfg, path, page) or date_str
            any_change = False
            for lp in missing:
                # AI fallback is capped per listing page: after 2 misses the
                # page clearly isn't AI-fixable either — stop burning calls.
                use_ai = ai_misses.get(lp, 0) < 2
                new_html, changed = _inject_listing(
                    listings[lp], title=title, url=rel, excerpt=excerpt,
                    date_str=post_date, style=cfg["style"], allow_ai=use_ai,
                    file_dir=cfg.get("file_dir", "blog"))
                if changed:
                    listings[lp] = new_html
                    any_change = True
                elif use_ai:
                    ai_misses[lp] = ai_misses.get(lp, 0) + 1
            if not any_change:
                continue                    # nothing injectable for this post
            added.append({"path": path, "title": title, "url": url})
            purge_urls.append(url)
            if len(added) >= limit:
                break
        # v1.40 REPAIR: cards whose text was CLONED from another post (the
        # "every card shows the same stale excerpt/date badge" bug) get rebuilt
        # from their own post's metadata. Deterministic span replace only.
        import html as _html40
        repaired = []
        for path in post_paths[:40]:
            slug_root = (path.rsplit("/", 1)[-1] if cfg["style"] == "blog-file"
                         else path.split("/")[0])
            if any(slug_root.startswith(pfx) for pfx in _PAGE_SLUGS):
                continue
            url = _post_url_for(meta, path, cfg["style"])
            rel = url.replace(meta["site"], "")
            page = title = excerpt = None
            date_lbl = date_str
            for lp in list(listings):
                h = listings[lp]
                pat = _slug_href_pat(_slug_of(path))     # any href form (v1.42)
                if not re.search(pat, h):
                    continue
                span = _find_generic_card(h, pat)
                if not span:
                    continue
                if page is None:
                    page = _fetch_file(cfg, path) or ""
                    title, excerpt = _post_meta_from_html(page)
                    # v1.47.6: page date first, first-commit fallback — git
                    # "first commit" follows renames on GitLab and stamped
                    # months-early dates on repaired cards. Unknown -> leave
                    # the card's date untouched ("" = no date swap).
                    date_lbl = _post_date_label(cfg, path, page)
                card = h[span[0]:span[1]]
                ex_ok = (not excerpt or excerpt[:60] in card
                         or _html40.escape(excerpt)[:60] in card)
                # v1.44: a card can have the RIGHT excerpt but the WRONG date
                # (every JP card said "July 14" after the flood era) — repair
                # whenever the visible date disagrees with the commit date too.
                # v1.93: detect the visible date in ANY case ([A-Za-z]+) and
                # accept an upper-cased copy of the true date as already-correct,
                # so ALL-CAPS cards ("AUGUST 16, 2026") are both recognized as
                # wrong AND left alone once repaired (no re-commit churn).
                date_ok = (not date_lbl or date_lbl in card or date_lbl.upper() in card
                           or not re.search(r"(>\s*|\u00b7\s*)[A-Za-z]+ \d{1,2}, \d{4}",
                                            card))
                if ex_ok and date_ok:
                    continue              # card already tells the truth
                new_card = _rewrite_card(card, title=title, url=rel, excerpt=excerpt,
                                         date_str=date_lbl, link_pat=pat)
                if new_card != card:
                    listings[lp] = h[:span[0]] + new_card + h[span[1]:]
                    repaired.append(f"{lp}: {rel}")
                    purge_urls.append(f"{meta['site']}/{lp}".replace("/index.html", "/"))
        # v1.43: homepage sections are PREVIEWS — newest N cards only.
        for lp, cap in (meta.get("preview_caps") or {}).items():
            if lp in listings:
                new_h, n = _trim_listing(listings[lp], cfg["style"], cap)
                if n:
                    listings[lp] = new_h
                    repaired.append(f"{lp}: trimmed {n} extra preview card(s)")
        # v1.101: ONE deterministic builder for the homepage "This Week in
        # Cybersecurity" block (pinned feature or newest edition + the 3 newest
        # dated editions) and the /news/ special-report card. Replaces the
        # v1.47.8 featured-promotion + v1.55.2 trio passes, which lost the
        # featured card entirely and labelled cards "Latest · latest".
        if "index.html" in listings or "news/index.html" in listings:
            try:
                for _lp101, _msg101 in apply_homepage_feature(db, cfg, meta, listings):
                    repaired.append(_msg101)
                    purge_urls.append(f"{meta['site']}/{_lp101}".replace("index.html", ""))
            except Exception as _e101:  # noqa: BLE001 - never block the sync
                repaired.append(f"homepage feature rebuild skipped: {_e101}"[:200])
        for lp in list(listings):
            new_h, _n45 = _strip_empty_shells(listings[lp])
            if _n45:
                listings[lp] = new_h
                repaired.append(f"{lp}: removed {_n45} empty card shell(s)")
        changed_files = []
        for lp, h in listings.items():
            orig = _fetch_file(cfg, lp)
            if orig is not None and h != orig:
                actions.append({"action": "update", "file_path": lp, "content": h})
                changed_files.append(lp)
                purge_urls.append(f"{meta['site']}/{lp}".replace("/index.html", "/"))
        if not actions:
            if ai_misses:
                return {"ok": False,
                        "error": "listing card markup not recognized (deterministic + AI "
                                 "fallback both missed) - run the Doctor; the listing "
                                 "template needs a tweak"}
            return {"ok": True, "added": [], "detail": "listings already complete - nothing to sync"}
        commit = _HTTP("POST", f"{_proj_url(cfg)}/repository/commits", cfg["token"], {
            "branch": cfg["branch"],
            "commit_message": (f"blog: sync listings - add {len(added)} missing, "
                               f"repair {len(repaired)} stale card(s) (via Pulse)"),
            "actions": _versioned(cfg, actions),
        })
        conn46 = secure_config.get_platform(db, meta["provider"])
        raw46 = dict((conn46.config if conn46 else None) or {})
        _pend = list(raw46.get("pending") or [])
        _pend.append({"sha": commit.get("id"), "slug": "sync-listings",
                      "at": datetime.now(timezone.utc).isoformat(), "checks": 0})
        raw46["pending"] = _pend[-10:]
        secure_config.upsert_platform(db, meta["provider"], meta["name"], "Publishing", raw46)
        from . import cloudflare
        purge = cloudflare.purge_urls(db, site, purge_urls)
        return {"ok": True, "sha": commit.get("id"), "added": added,
                "repaired": repaired, "listings_updated": changed_files,
                "cache_purged": purge.get("ok"), "cache_detail": purge.get("detail")}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": str(e)[:300]}


_MONTH_NAMES = ("January", "February", "March", "April", "May", "June", "July",
                "August", "September", "October", "November", "December")
# Slug prefixes that are PAGES, never blog posts — the duplicate sweeper must
# never consider (let alone delete) these.
_PAGE_SLUGS = ("about", "contact", "certification", "service", "pricing", "portfolio",
               "resume", "privacy", "terms", "book", "review", "case-stud", "academy")


# v1.101 FEATURED PIN: the homepage feature card and the /news/ special-report
# card point at a hand-picked article until `until`, then fall back to the
# newest news edition. Override (or clear with {"url": ""}) from the
# "bvtech_featured" platform config without a deploy.
FEATURED_PIN = {
    "url": "/blog/php2shell-explained-what-small-businesses-need-to-know.html",
    "title": "PHP2Shell, Explained: What Happened, Who's at Risk, and How to Check Your Site",
    "excerpt": ("Two PHP flaws took 4chan and parts of Wikimedia offline. How the attack "
                "works in plain English, which setups are at risk, what to do this week, "
                "and a free passive checker for your own site."),
    "badge": "SPECIAL REPORT \u00b7 FREE TOOL",
    "date": "2026-10-23",
    "read": "9 min read",
    "tags": ["PHP2Shell", "CVE-2026-109618", "CVE-2026-109619", "Free Checker"],
    "cta": "Read the breakdown & check your site \u2192",
    "until": "2027-01-31",
}
_DEMOTE_SPECIALS = ("/blog/jordan-polasek-june-4-2026-data-poisoning-ai-defense-free-report.html",)


def _protected_slugs() -> set:
    from . import feature_articles
    return {_slug_of(FEATURED_PIN["url"].strip("/")), feature_articles.PHP2SHELL_SLUG}


def ensure_feature_published(db: Session) -> dict:
    """Self-heal: keep the homepage 'This Week in Cybersecurity' feature CURRENT.
    v1.173: the feature now regenerates every ISO week from the live CISA KEV feed
    (weekly_cyber) instead of re-pinning one static October report, so the homepage
    can never show a month-old 'special report' again."""
    cfg = get_config(db, "bvtech")
    if not cfg["configured"]:
        return {"ok": False, "error": "not connected"}
    from . import weekly_cyber
    return weekly_cyber.ensure_weekly_feature(db)


# Never feature a pinned report older than this (days). The weekly regen keeps it
# fresh; if it ever falls behind, the homepage falls back to the latest live KEV
# briefing rather than a stale 'special report'. (See weekly_cyber.PIN_MAX_AGE_DAYS.)
FEATURE_PIN_MAX_AGE_DAYS = 10


def featured_pin(db: Session | None, today=None) -> dict | None:
    pin = dict(FEATURED_PIN)
    if db is not None:
        try:
            conn = secure_config.get_platform(db, "bvtech_featured")
            if conn and conn.config:
                pin.update(conn.config)
        except Exception:  # noqa: BLE001
            pass
    today = today or biz_now().date()
    if not pin.get("url") or (pin.get("until") and today.isoformat() > pin["until"]):
        return None
    # Freshness guard: a stale pin is never featured (self-heal → latest briefing).
    try:
        from datetime import date as _date
        if (today - _date.fromisoformat(pin["date"])).days > FEATURE_PIN_MAX_AGE_DAYS:
            return None
    except Exception:  # noqa: BLE001
        pass
    return pin


def _long_date(d) -> str:
    return f"{_MONTH_NAMES[d.month - 1]} {d.day}, {d.year}"


def _news_editions(cfg: dict, listings: dict, n: int = 4) -> list[dict]:
    """The n newest news editions, newest first, with their TRUE dates. Source:
    the /news/ listing order, re-sorted by each page's own date."""
    news = listings.get("news/index.html") or _fetch_file(cfg, "news/index.html") or ""
    seen, out = set(), []
    for href in re.findall(r'<a href="([^"]*/blog/bvtech-news-[^"]+\.html)"', news):
        rel = re.sub(r"^https?://[^/]+", "", href)
        slug = _slug_of(rel.strip("/"))
        if slug in seen:
            continue
        seen.add(slug)
        page = _fetch_file(cfg, rel.lstrip("/"))
        if not page:
            continue
        t, ex = _post_meta_from_html(page)
        d = _date_from_text(t) or _post_date_from_html(page)   # title date is authoritative
        if not d:
            continue
        t = re.sub(r"^BVTech News\s*[\u2014-]+\s*", "", t).strip()
        t = re.sub(r"\s*[\u2014-]+\s*[A-Za-z]+ \d{1,2}, \d{4}$", "", t).strip()
        out.append({"url": rel, "date": d, "title": t, "excerpt": ex})
        if len(seen) >= n + 10:
            break
    out.sort(key=lambda e: e["date"], reverse=True)
    uniq = []
    for e in out:                 # same lead vendors two days running -> show one
        if uniq and uniq[-1]["title"] == e["title"]:
            continue
        uniq.append(e)
    return uniq[:n]


def _featured_card(*, url, title, excerpt, tag, date_lbl, tags, cta="", full=False) -> str:
    import html as _h
    return ('<a href="' + url + '" class="intel-featured"'
            + (' style="grid-column:1/-1"' if full else '') + '>\n'
            '<div class="intel-featured-tag">' + _h.escape(tag) + '</div>\n'
            '<div class="intel-featured-date">' + _h.escape(date_lbl) + '</div>\n'
            '<h3>' + _h.escape(title) + '</h3>\n'
            '<p>' + _h.escape(excerpt) + '</p>\n'
            '<div class="intel-tags">' + "".join(f"<span>{_h.escape(t)}</span>" for t in tags)
            + '</div>\n'
            + ('<span style="display:inline-block;margin-top:26px;color:#EB6F24;font-weight:700">'
               + _h.escape(cta) + '</span>\n' if cta else "")
            + '</a>')


INTEL_FRESH_DAYS = 21


def build_intel_block(pin: dict | None, editions: list[dict], today=None) -> str | None:
    """Inner HTML of the homepage intel-grid: featured card + 3 dated cards.
    v1.171: only FRESH briefings (<= INTEL_FRESH_DAYS old) are shown. With fewer
    than 3 fresh ones the block is the featured card alone, full width. The old
    rule needed 3 cards or left the block untouched, so the homepage sat on
    month-old October briefings."""
    from datetime import date as _date
    today = today or biz_now().date()
    fresh = [e for e in editions if (today - e["date"]).days <= INTEL_FRESH_DAYS]
    if pin:
        d = _date.fromisoformat(pin["date"])
        fa = dict(url=pin["url"], title=pin["title"], excerpt=pin["excerpt"],
                  tag="\u2b50 " + pin.get("badge", "FEATURED"),
                  date_lbl=f"{_long_date(d)} \u00b7 {pin.get('read', '')}".strip(" \u00b7"),
                  tags=pin.get("tags") or [], cta=pin.get("cta", ""))
        trio = fresh[:3]
    elif fresh:
        e = fresh[0]
        fa = dict(url=e["url"], title=e["title"], excerpt=e["excerpt"],
                  tag="\U0001f534 KEV ALERT \u00b7 DAILY BRIEFING",
                  date_lbl=_long_date(e["date"]),
                  tags=["CISA KEV", "Daily briefing"],
                  cta="Read today's briefing \u2192")
        trio = fresh[1:4]
    else:
        return None
    if len(trio) < 3:
        return ("\n<!-- pulse:intel (rebuilt by Pulse; featured only - no fresh briefings) -->\n"
                + _featured_card(**fa, full=True) + "\n")
    feat = _featured_card(**fa)
    cards = "\n".join(_intel_mini_card(e["url"], _long_date(e["date"]), e["title"], e["excerpt"])
                      for e in trio)
    return ("\n<!-- pulse:intel (rebuilt by Pulse; featured + 3 newest briefings) -->\n"
            + feat + "\n<!-- Three recent cards -->\n<div class=\"intel-recent\">\n"
            + cards + "\n</div>\n")


def _special_news_card(pin: dict) -> str:
    import html as _h
    from datetime import date as _date
    d = _date.fromisoformat(pin["date"])
    chip = ('<span style="font-size:.72rem;background:rgba(255,255,255,.05);border:1px solid '
            'var(--border);padding:3px 9px;border-radius:4px;color:var(--muted)">{}</span>')
    return ('<a href="' + pin["url"] + '" class="blog-card" data-pulse="special" '
            'style="border-left:4px solid #4440DB;background:linear-gradient(135deg,'
            'rgba(235,111,36,0.08),rgba(68,64,219,0.10));padding:32px 36px;display:block">\n'
            '  <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px;flex-wrap:wrap">\n'
            '    <span style="background:rgba(68,64,219,0.22);color:#b9b7ff;border:1px solid '
            'rgba(68,64,219,0.5);padding:4px 12px;border-radius:4px;font-size:.68rem;font-weight:800;'
            'letter-spacing:.1em">\u2b50 ' + _h.escape(pin.get("badge", "SPECIAL REPORT")) + '</span>\n'
            '    <span style="color:var(--muted);font-size:.78rem">' + _long_date(d) + " \u00b7 "
            + _h.escape(pin.get("read", "")) + ' \u00b7 Jordan Polasek</span>\n  </div>\n'
            '  <h3 style="font-size:1.35rem;margin-bottom:10px;font-weight:700;color:var(--white);'
            'line-height:1.3">' + _h.escape(pin["title"]) + '</h3>\n'
            '  <p style="color:var(--muted);margin-bottom:14px;line-height:1.7">'
            + _h.escape(pin["excerpt"]) + '</p>\n'
            '  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">'
            + "".join(chip.format(_h.escape(t)) for t in pin.get("tags") or []) + '</div>\n'
            '  <span class="arr" style="color:#EB6F24;font-weight:700">'
            + _h.escape(pin.get("cta", "Read it \u2192")) + '</span>\n</a>')


def apply_special_card(news: str, pin: dict | None) -> str:
    """Put the pinned special-report card at the top of /news/ (idempotent) and
    demote older special cards to regular ones."""
    h = re.sub(r'<a [^>]*data-pulse="special".*?</a>\n?', "", news, flags=re.S)
    for url in _DEMOTE_SPECIALS:
        m = re.search(r'<a href="' + re.escape(url) + r'" class="blog-card" style="[^"]*"', h)
        if m:
            h = (h[:m.start()] + f'<a href="{url}" class="blog-card" '
                 'style="padding:28px 32px;display:block"' + h[m.end():])
        # its badge/date were stamped wrong by the flood era ("July 16" on a June 4 post)
        h = h.replace("SPECIAL REPORT \u00b7 FREE PDF", "FREE PDF REPORT")
        mm = re.search(r"(\w+)-(\d{1,2})-(\d{4})", url)
        if m and mm and mm.group(1).lower() in _MONTHS:
            seg = h[m.start():h.find("</a>", m.start())]
            fixed = re.sub(r'(<span style="color:var\(--muted\);font-size:\.78rem">)'
                           r"[A-Za-z]+ \d{1,2}( \u00b7)",
                           lambda x: x.group(1) + f"{mm.group(1).capitalize()} {int(mm.group(2))}"
                           + x.group(2), seg, count=1)
            h = h.replace(seg, fixed, 1)
    if pin:
        # one card per article: drop a plain card the publish step may have added
        h = re.sub(r'<a href="(?:https://bvtech\.org)?' + re.escape(pin["url"])
                   + r'"[^>]*class="blog-card".*?</a>\s*', "", h, flags=re.S)
        first = re.search(r'<a href="[^"]+" class="blog-card"', h)
        if first:
            h = h[:first.start()] + _special_news_card(pin) + "\n" + h[first.start():]
    return h


def refresh_itemlist_schema(h: str, items: list[dict]) -> str:
    """Rewrite stale ItemList JSON-LD (homepage + /news/) with the real newest
    entries: unique positions, true dates, honest description. Google flags
    duplicate positions; the old blocks still said "through June 20"."""
    import json as _json
    if not items:
        return h
    site = "https://bvtech.org"
    elems = [{"@type": "ListItem", "position": i + 1,
              "url": (site + it["url"]) if it["url"].startswith("/") else it["url"],
              "name": it["title"], "datePublished": it["date"].isoformat()}
             for i, it in enumerate(items)]
    desc = ("Daily CISA KEV briefings and special reports by Jordan Polasek, founder of "
            "BVTech LLC, written for Texas small and medium businesses.")

    def fix(obj):
        if isinstance(obj, dict):
            if obj.get("@type") == "ItemList" and "itemListElement" in obj:
                obj["itemListElement"] = elems
                obj["numberOfItems"] = len(elems)
                if "description" in obj:
                    obj["description"] = desc
                if "Weekly" in str(obj.get("name", "")):
                    obj["name"] = "BVTech News \u2014 Daily Cybersecurity Briefings"
            if obj.get("@type") == "CollectionPage" and "description" in obj:
                obj["description"] = desc
            for v in obj.values():
                fix(v)
        elif isinstance(obj, list):
            for v in obj:
                fix(v)
        return obj

    def sub(m):
        body = m.group(2)
        if '"ItemList"' not in body:
            return m.group(0)
        try:
            data = _json.loads(body)
        except ValueError:
            return m.group(0)
        return m.group(1) + "\n" + _json.dumps(fix(data), ensure_ascii=False) + "\n" + m.group(3)
    return re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', sub, h, flags=re.S)


def apply_homepage_feature(db, cfg: dict, meta: dict, listings: dict) -> list[tuple[str, str]]:
    """Rebuild the homepage intel block and the /news/ special card in place."""
    from . import content_studio
    if meta.get("site") != "https://bvtech.org":
        return []
    pin = featured_pin(db)
    done = []
    home = listings.get("index.html")
    editions = _news_editions(cfg, listings, 10)
    from datetime import date as _date
    schema_items = ([{"url": pin["url"], "title": pin["title"],
                      "date": _date.fromisoformat(pin["date"])}] if pin else []) + editions
    if home and 'class="intel-grid"' in home:
        block = build_intel_block(pin, editions)
        span = content_studio.element_inner_span(home, cls="intel-grid")
        if block and span and home[span[0]:span[1]].strip() != block.strip():
            nh = home[:span[0]] + block + "    " + home[span[1]:]
            # honest section copy: daily, with Pulse's help - not "weekly, no AI"
            nh = re.sub(r"\U0001f4f0 BVTech News \u2014 [a-z\- ]+ editions and counting",
                        "\U0001f4f0 BVTech News \u2014 daily KEV briefings", nh)
            nh = nh.replace(
                "Weekly CISA KEV breakdowns researched and written in-house at BVTech. No AI "
                "slop, no rewritten press releases \u2014 just actionable intelligence for Texas "
                "small and medium businesses.",
                "Daily CISA KEV briefings and in-depth special reports from BVTech: what was "
                "exploited, who it affects, and exactly what to do \u2014 in plain English for "
                "Texas small and medium businesses.")
            nh = nh.replace("\U0001f4f0 View All Weekly Recaps", "\U0001f4f0 All News Briefings")
            listings["index.html"] = nh
            done.append(("index.html", "index.html: rebuilt intel block (featured + 3 dated)"))
    if listings.get("index.html") and len(editions) >= 3:
        nh = refresh_itemlist_schema(listings["index.html"], schema_items)
        if nh != listings["index.html"]:
            listings["index.html"] = nh
            done.append(("index.html", "index.html: ItemList schema refreshed"))
    news = listings.get("news/index.html")
    if news:
        nn = apply_special_card(news, pin)
        if len(editions) >= 3:
            nn = refresh_itemlist_schema(nn, schema_items)
        if nn != news:
            listings["news/index.html"] = nn
            done.append(("news/index.html", "news/index.html: special-report card refreshed"))
    return done


def _intel_mini_card(url: str, date_lbl: str, title: str, excerpt: str) -> str:
    """One card for the homepage 'intel-recent' trio (under the KEV ticker)."""
    import html as _h
    ex = excerpt[:190].rsplit(" ", 1)[0].rstrip(" ,;:-") + "…" if len(excerpt) > 190 else excerpt
    return ('<a href="' + url + '" class="intel-mini">\n'
            '<div class="intel-mini-date">' + _h.escape(date_lbl) + ' \u00b7 KEV briefing</div>\n'
            '<h4>' + _h.escape(title) + '</h4>\n'
            '<p>' + _h.escape(ex) + '</p>\n</a>')


def _promote_featured(home: str, *, url: str, title: str, date_lbl: str,
                      excerpt: str) -> tuple[str, bool]:
    """Deterministically point the homepage intel-featured card at the newest
    news edition (href, headline, dateline, excerpt, generic tags). v1.47.8:
    the capped homepage no longer takes backfill, so nothing else updates it."""
    import html as _h
    m = re.search(r'<a href="([^"]*)" class="intel-featured".*?</a>', home, re.S)
    if not m:
        return home, False
    if _slug_of(url.strip("/")) == _slug_of(m.group(1).strip("/")):
        return home, False                       # already promoted
    f = m.group(0)
    f = re.sub(r'^<a href="[^"]*"', f'<a href="{url}"', f, count=1)
    f = re.sub(r"(<h3[^>]*>).*?(</h3>)",
               lambda mm: mm.group(1) + _h.escape(title) + mm.group(2),
               f, count=1, flags=re.S)
    f = re.sub(r'(intel-featured-date"[^>]*>)[^<]*(<)',
               lambda mm: mm.group(1) + date_lbl + mm.group(2), f, count=1)
    f = re.sub(r"(<p[^>]*>)[^<]{40,}?(</p>)",
               lambda mm: mm.group(1) + _h.escape(excerpt) + mm.group(2), f, count=1)
    f = re.sub(r'(<div class="intel-tags">).*?(</div>)',
               r"\1<span>CISA KEV</span><span>daily briefing</span>\2",
               f, count=1, flags=re.S)
    return home[:m.start()] + f + home[m.end():], True


def _date_from_text(s: str):
    """Parse the first "Month D, YYYY" (any case) in a string -> date | None.
    Used to read a date embedded in a card's own TITLE (bvtech news cards end
    with "… — October 17, 2026", the authoritative publish date)."""
    from datetime import date as _date
    m = re.search(r"([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})", s or "")
    if m and m.group(1).lower() in _MONTHS:
        try:
            return _date(int(m.group(3)), _MONTHS[m.group(1).lower()], int(m.group(2)))
        except ValueError:
            return None
    return None


def _true_post_date(cfg: dict, card: str, slug: str, style: str, fdir: str,
                    cache: dict):
    """The most reliable publish date for a post, as datetime.date | None.
    Priority: (1) a date embedded in the card's own title/heading, (2) the post
    page's machine/visible date, (3) the NEWEST commit that touched the file
    (the oldest is rename-poisoned on GitLab and stamps months-early dates).
    Cached per slug so a page of 99 cards does a bounded number of lookups."""
    from datetime import datetime as _dtm
    # (1) title date — free, and exact for cards that print their own date.
    t = re.search(r"<h[1-6][^>]*>(.*?)</h[1-6]>", card, re.S)
    if t:
        d = _date_from_text(re.sub(r"<[^>]+>", " ", t.group(1)))
        if d:
            return d
    if slug in cache:
        return cache[slug]
    d = None
    ppath = f"{fdir}/{slug}.html" if style == "blog-file" else f"{slug}/index.html"
    page = _fetch_file(cfg, ppath)
    if page:
        d = _post_date_from_html(page)           # (2) page's own date
    if d is None:                                 # (3) NEWEST commit, not oldest
        try:
            _old, newest = _commit_span(cfg, ppath)
            if newest:
                d = _dtm.fromisoformat(newest.replace("Z", "+00:00")).date()
        except Exception:  # noqa: BLE001
            d = None
    cache[slug] = d
    return d


def _post_date_from_html(page_html: str):
    """Best-effort publish date of a post page -> datetime.date | None."""
    from datetime import date as _date
    m = re.search(r'datetime="(\d{4})-(\d{2})-(\d{2})', page_html)
    if m:
        try:
            return _date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            return None
    # v1.93: any-case month (post pages can carry the date ALL-CAPS too), and
    # tolerate whitespace after '>'.
    m = re.search(r">\s*([A-Za-z]+) (\d{1,2}), (\d{4})\s*<", page_html)
    if m and m.group(1).lower() in _MONTHS:
        try:
            return _date(int(m.group(3)), _MONTHS[m.group(1).lower()], int(m.group(2)))
        except ValueError:
            return None
    return None


def _post_date_label(cfg: dict, path: str, page_html: str) -> str:
    """Truth hierarchy for a post's DISPLAY date -> "July 14, 2026" or "".
    v1.98: (1) a date in the post's own <title> (news editions end with
    "— October 17, 2026"), (2) the page's machine/visible date, (3) the NEWEST
    commit. The old fallback was the FIRST commit, which GitLab's rename-
    following pins to an unrelated old file - the sync repair pass kept
    re-stamping news cards "April 5, 2026", fighting the re-dater."""
    t = re.search(r"<title>(.*?)</title>", page_html or "", re.S | re.I)
    d = _date_from_text(re.sub(r"<[^>]+>", " ", t.group(1))) if t else None
    if d is None:
        d = _post_date_from_html(page_html or "")
    if d is None:
        try:
            _old, newest = _commit_span(cfg, path)
            if newest:
                d = datetime.fromisoformat(newest.replace("Z", "+00:00")).date()
        except Exception:  # noqa: BLE001
            d = None
    if d is None:
        return ""
    return f"{_MONTH_NAMES[d.month - 1]} {d.day}, {d.year}"


def _commit_span(cfg: dict, path: str) -> tuple[str | None, str | None]:
    """(oldest_iso, newest_iso) commit timestamps for `path` in ONE API call.
    v1.47.8: cleanup needs both — the oldest is rename-follow poisoned (GitLab
    matches new posts to old lookalikes), the newest says whether the file was
    touched recently at all."""
    try:
        commits = _HTTP("GET", f"{_proj_url(cfg)}/repository/commits?path="
                        f"{urllib.parse.quote_plus(path)}&ref_name={cfg['branch']}"
                        "&per_page=100", cfg["token"])
        if not commits:
            _first_commit_iso.last_error = "empty commit list"   # type: ignore[attr-defined]
            return (None, None)
        return (commits[-1].get("created_at"), commits[0].get("created_at"))
    except Exception as e:  # noqa: BLE001
        _first_commit_iso.last_error = str(e)[:200]       # type: ignore[attr-defined]
        return (None, None)


def _first_commit_iso(cfg: dict, path: str) -> str | None:
    """ISO timestamp of the FIRST commit that touched `path` — its true creation
    time. (Page-visible dates lie: skeleton-cloned pages carry the ORIGINAL
    post's date, which is exactly how the July flood hid from the sweeper.)"""
    try:
        commits = _HTTP("GET", f"{_proj_url(cfg)}/repository/commits?path="
                        f"{urllib.parse.quote_plus(path)}&ref_name={cfg['branch']}"
                        "&per_page=100", cfg["token"])
        if not commits:
            _first_commit_iso.last_error = "empty commit list"   # type: ignore[attr-defined]
            return None
        return commits[-1].get("created_at") or None      # API lists newest first
    except Exception as e:  # noqa: BLE001
        _first_commit_iso.last_error = str(e)[:200]       # type: ignore[attr-defined]
        return None


def _refresh_cloned_date(rendered: str, skeleton: str | None,
                         now: datetime | None = None) -> str:
    """The skeleton clone carries the ORIGINAL post's visible date — a post
    published July 14 rendered saying 'June 30'. Swap every copy of that EXACT
    stale date (text + datetime attrs + ISO) for today's. Exact-match only, so
    dates the new article's own prose mentions are untouched."""
    now = now or datetime.now(timezone.utc)
    old = _post_date_from_html(skeleton or "")
    if not old or old == now.date():
        return rendered
    old_txt = f"{_MONTH_NAMES[old.month - 1]} {old.day}, {old.year}"
    today_txt = f"{_MONTH_NAMES[now.month - 1]} {now.day}, {now.year}"
    rendered = rendered.replace(old_txt, today_txt)
    rendered = rendered.replace(old.isoformat(), now.date().isoformat())
    return rendered


def _slug_href_pat(slug: str) -> str:
    """Match a post link by SLUG in ANY href form — relative ("/slug/"),
    absolute ("https://site/slug/"), or blog-file ("blog/slug.html"). Listings
    accumulated MIXED forms over time, and exact-string matching is exactly how
    duplicate cards multiplied (a post 'already listed' under another form was
    re-injected on every sync)."""
    return r'href="[^"]*/' + re.escape(slug) + r'(?:/|\.html)?"'


def _slug_of(url_or_path: str) -> str:
    """Trailing slug of a post URL or repo path — "…/slug/", "…/slug.html",
    AND the slug-folder repo form "slug/index.html" (the index file is the
    page, the FOLDER is the slug)."""
    s = url_or_path.rstrip("/")
    if s.endswith("/index.html"):
        s = s[: -len("/index.html")]
    s = s.rsplit("/", 1)[-1]
    return s[:-5] if s.endswith(".html") else s


def _slug_listed(h: str, slug: str) -> bool:
    return bool(re.search(_slug_href_pat(slug), h))


def _remove_card(h: str, slug: str) -> tuple[str, bool]:
    """Delete EVERY card linking to `slug` from a listing page — matching any
    href form (relative or absolute)."""
    changed = False
    pat = _slug_href_pat(slug)
    for _ in range(30):                   # flood-duplicated cards: remove all
        if not re.search(pat, h):
            break
        span = _find_generic_card(h, pat)
        if not span:
            break
        h = h[:span[0]] + h[span[1]:]
        changed = True
    return h, changed


def _all_card_spans(h: str, link_pat: str) -> list[tuple[int, int]]:
    """Source spans of every post card on a listing page, in page order.
    v1.101: cards Pulse curates by hand-off rules - the homepage intel block
    (featured + 3 briefings) and the /news/ pinned special card - are NOT
    archive cards: re-dating sorted them out of their wrappers and the
    homepage trim counted them against its cap, which is how the featured card
    disappeared. They are skipped here, so every pass leaves them alone."""
    spans: list[tuple[int, int]] = []
    keep_out = [(m.start(), m.end()) for m in re.finditer(
        r'<a [^>]*data-pulse="special".*?</a>', h, re.S)]
    gi = h.find('class="intel-grid"')
    if gi != -1:
        from .content_studio import element_inner_span
        g = element_inner_span(h, cls="intel-grid")
        if g:
            keep_out.append(g)
    off = 0
    for _ in range(400):
        seg = h[off:]
        m = re.search(link_pat, seg)
        if not m:
            break
        # v1.43.1: nav/menu/page links match the post pattern but are NOT
        # cards — SKIP them and keep scanning. Breaking on the first one made
        # the homepage trim silently see zero cards (the wall stayed).
        slug = _slug_of(m.group(0)[6:-1])
        if slug == "index" or any(slug.startswith(p) for p in _PAGE_SLUGS):
            off += m.end()
            continue
        if any(a <= off + m.start() < b for a, b in keep_out):
            off += m.end()
            continue
        span = _find_generic_card(seg, link_pat)
        if not span:
            off += m.end()
            continue
        spans.append((off + span[0], off + span[1]))
        off += span[1]
    return spans


def _trim_listing(h: str, style: str, keep: int, file_dir: str = "blog") -> tuple[str, int]:
    """v1.43: PREVIEW listings (the homepage blog section) keep only the newest
    `keep` cards — the full archive lives on /blog/. Cards are newest-first, so
    everything after the first `keep` is removed. Returns (html, n_removed)."""
    spans = _outside_intel(h, _all_card_spans(h, _link_pat_for(style, file_dir)))
    if len(spans) <= keep:
        return h, 0
    # v1.47.4: SECTION-AWARE - the homepage has multiple card sections (a small
    # featured strip + the big archive wall). Cluster cards by proximity and
    # trim ONLY the largest cluster; small featured sections are never touched
    # (the cap once ate the This Week in Cybersecurity feature - never again).
    clusters: list[list[tuple[int, int]]] = [[spans[0]]]
    for sp in spans[1:]:
        if sp[0] - clusters[-1][-1][1] < 2500:
            clusters[-1].append(sp)
        else:
            clusters.append([sp])
    big = max(clusters, key=len)
    if len(big) <= keep:
        return h, 0
    for s, e in reversed(big[keep:]):
        h = h[:s] + h[e:]
    return h, len(big) - keep


def _strip_empty_shells(h: str) -> tuple[str, int]:
    """v1.45: card removal can leave HOLLOW WRAPPERS behind (empty divs/
    articles/li that render as bare divider lines down the page). Remove
    elements with no text and no children, iterating until stable. Elements
    with an id= are spared (functional placeholders)."""
    n = 0
    pat = re.compile(r"<(div|article|li|section|span|p)\b(?![^>]*\bid=)[^>]*>(?:\s|&nbsp;)*</\1>")
    for _ in range(30):
        h2, k = pat.subn("", h)
        if not k:
            break
        h, n = h2, n + k
    return h, n


def _dedupe_cards(h: str, slug: str) -> tuple[str, int]:
    """Keep the FIRST card linking to `slug`; remove every later duplicate card
    (the 'same card repeated down the whole page' spam). Returns (html, n)."""
    pat = _slug_href_pat(slug)
    first = _find_generic_card(h, pat)
    if not first:
        return h, 0
    removed = 0
    for _ in range(30):
        tail = h[first[1]:]
        if not re.search(pat, tail):
            break
        span = _find_generic_card(tail, pat)
        if not span:
            break
        h = h[:first[1] + span[0]] + h[first[1] + span[1]:]
        removed += 1
    return h, removed


def cleanup_duplicate_posts(db: Session, site: str, *, days: int = 3,
                            now: datetime | None = None, debug: bool = False) -> dict:
    """v1.40 FLOOD REPAIR: enforce ONE post per calendar day on the live site.
    Same-day extras (beyond the earliest-committed post) are deleted from the
    repo AND their cards removed from the listings — one commit, cache purged.
    Pages (about/contact/...) are never candidates. Idempotent: with no
    duplicates it changes nothing."""
    meta = SITES[site]
    cfg = get_config(db, site)
    if not cfg["configured"]:
        return {"ok": False, "error": f"{meta['site']} not connected"}
    if cfg.get("forge") == "github" or _jp_generated(site, cfg) or detect_layout(cfg)["format"] == "markdown":
        return {"ok": True, "removed": [],
                "detail": "generated/GitHub site - the build owns its listings"}
    now = now or datetime.now(timezone.utc)
    try:
        from datetime import timedelta
        window = {now.date() - timedelta(days=i) for i in range(days)}
        # v1.47.8: a post's "day" is its OWN page date first (the publisher
        # refreshes it on every publish since v1.44), first-commit only as a
        # fallback — GitLab's commits-by-path follows renames, so a brand-new
        # post can "first appear" on an old lookalike's date. That poisoned
        # grouping deleted a freshly published JP post two minutes after it
        # went live. News editions (bvtech-news-*) are their OWN channel: a
        # briefing and a blog post legally share a day, never dedupe across.
        by_day: dict = {}
        stamps: dict = {}
        scan: list[str] = []                     # debug: per-path dating evidence
        for path in _list_post_paths(cfg, cfg["style"])[:80]:
            slug_root = (path.rsplit("/", 1)[-1] if cfg["style"] == "blog-file"
                         else path.split("/")[0])
            if any(slug_root.startswith(p) for p in _PAGE_SLUGS):
                continue
            _first_commit_iso.last_error = ""    # type: ignore[attr-defined]
            first_ts, last_ts = _commit_span(cfg, path)
            if not first_ts:
                scan.append(f"{path} -> NO-DATE "
                            f"({getattr(_first_commit_iso, 'last_error', '')})")
                continue
            try:
                first_d = datetime.fromisoformat(first_ts.replace("Z", "+00:00")).date()
                last_d = datetime.fromisoformat((last_ts or first_ts).replace("Z", "+00:00")).date()
            except ValueError:
                scan.append(f"{path} -> UNPARSEABLE ({first_ts[:32]})")
                continue
            if first_d not in window and last_d not in window:
                scan.append(f"{path} -> {first_d.isoformat()} (untouched, outside window)")
                continue                      # floods are recent; skip the page fetch
            page = _fetch_file(cfg, path) or ""
            if ('class="bv-edition"' in page or "<!-- pulse:feature -->" in page
                    or _slug_of(path) in _protected_slugs()):
                # v1.101.2: a hand-written feature published the same day as the
                # daily post is NOT flood - the sweep deleted the PHP2Shell report.
                scan.append(f"{path} -> feature article (protected)")
                continue
            pd = _post_date_from_html(page)
            d = pd or first_d
            scan.append(f"{path} -> {d.isoformat()}"
                        + (" (page date)" if pd else " (commit date)")
                        + ("" if d in window else " (outside window)"))
            if d not in window:
                continue
            stamps[path] = first_ts
            channel = ("news" if slug_root.startswith("bvtech-news")
                       else "dispatch" if slug_root.startswith("bvtech-dispatch")
                       else "post")
            by_day.setdefault((channel, d), []).append(path)
        removed, actions, purge_urls = [], [], []
        listings = {lp: _fetch_file(cfg, lp) for lp in meta.get("index_paths", ())}
        listings = {lp: h for lp, h in listings.items() if h is not None}
        if _bv_generated(site, cfg):
            listings.pop("index.html", None)
        # v1.55.2 SHIELD: the homepage "This Week in Cybersecurity" trio (the
        # intel-mini cards under the KEV ticker) POINT AT the same 3 newest posts
        # the main archive wall shows — by design. The de-spam/dedupe passes below
        # treat that as "the same card repeated down the page" and delete the whole
        # intel-recent block, freezing the section. Stash it out of every listing
        # before the sweep and stitch it back verbatim afterwards; the sync pass
        # (rebuild-if-missing) owns keeping its contents current.
        # v1.101: also shield the featured card (its pinned article is ALSO in
        # the homepage preview wall - the sweep deleted it as a duplicate, which
        # is how the homepage lost its featured card) and the /news/ special card.
        _shielded: dict = {}
        _sh_pats = (r'<!-- pulse:intel .*?<div class="intel-recent">.*?</a>\s*</div>',
                    r'<div class="intel-recent">.*?</a>\s*</div>',
                    r'<a [^>]*data-pulse="special".*?</a>')
        for _lp_sh in list(listings):
            for _i_sh, _pat_sh in enumerate(_sh_pats):
                _m_sh = re.search(_pat_sh, listings[_lp_sh], re.S)
                if _m_sh:
                    _tok_sh = f"<!--PULSE_INTEL_SHIELD_{_lp_sh}_{_i_sh}-->"
                    _shielded[(_lp_sh, _i_sh)] = (_tok_sh, _m_sh.group(0))
                    listings[_lp_sh] = (listings[_lp_sh][:_m_sh.start()] + _tok_sh
                                        + listings[_lp_sh][_m_sh.end():])
        for (_ch48, d), paths in sorted(by_day.items()):
            if len(paths) <= 1:
                continue
            # Keep the day's EARLIEST-committed post; everything after is flood.
            paths.sort(key=lambda p: stamps[p])
            for p in paths[1:]:
                actions.append({"action": "delete", "file_path": p})
                url = _post_url_for(meta, p, cfg["style"])
                for lp in list(listings):
                    new_h, ch = _remove_card(listings[lp], _slug_of(p))
                    if ch:
                        listings[lp] = new_h
                removed.append(url)
                purge_urls.append(url)
        # v1.42: DE-SPAM pass — a post gets at most ONE card per listing. (The
        # old exact-string listed-check re-injected posts whose existing card
        # used a different href form, repeating the same card down the page.)
        cards_deduped = 0
        for path in _list_post_paths(cfg, cfg["style"])[:80]:
            for lp in list(listings):
                new_h, n = _dedupe_cards(listings[lp], _slug_of(path))
                if n:
                    listings[lp] = new_h
                    cards_deduped += n
        # v1.43: GHOST cards — cards whose post no longer exists in the repo
        # (deleted flood files whose cards survived under another href form)
        # link straight to 404s; remove them everywhere. Own-site links only,
        # never pages/nav.
        site_host = meta["site"].split("//", 1)[1]
        if cfg["style"] == "blog-file":
            ghost_rx = (r'href="[^"]*/' + re.escape(cfg.get("file_dir", "blog"))
                        + r'/([a-z0-9\-]+)\.html"')
        else:
            ghost_rx = (r'href="(?:https?://' + re.escape(site_host)
                        + r')?/([a-z0-9\-]{6,})/"')
        repo_slugs = {_slug_of(p) for p in _list_post_paths(cfg, cfg["style"])}
        ghost_cards = 0
        for lp in list(listings):
            h = listings[lp]
            for gslug in set(re.findall(ghost_rx, h)):
                if (gslug in repo_slugs or gslug == "index"
                        or any(gslug.startswith(pfx) for pfx in _PAGE_SLUGS)):
                    continue
                new_h, ch = _remove_card(h, gslug)
                if ch:
                    h = new_h
                    ghost_cards += 1
            listings[lp] = h
        # v1.43: PREVIEW cap — the homepage blog section keeps only the newest
        # N cards (the full archive lives on /blog/). This shrinks the
        # "100 writings on the main page" flood in the same commit.
        for lp, cap in (meta.get("preview_caps") or {}).items():
            if lp in listings:
                new_h, n = _trim_listing(listings[lp], cfg["style"], cap)
                if n:
                    listings[lp] = new_h
                    cards_deduped += n
        for lp in list(listings):
            new_h, n = _strip_empty_shells(listings[lp])
            if n:
                listings[lp] = new_h
                cards_deduped += n
        # v1.55.2 SHIELD (restore): stitch the intel-recent trio back in exactly
        # where it was, now that the dedupe/ghost/trim passes are done.
        for (_lp_sh, _i_sh), (_tok_sh, _blk_sh) in _shielded.items():
            if _lp_sh in listings and _tok_sh in listings[_lp_sh]:
                listings[_lp_sh] = listings[_lp_sh].replace(_tok_sh, _blk_sh, 1)
        if not removed and not cards_deduped and not ghost_cards:
            out = {"ok": True, "removed": [], "cards_deduped": 0,
                   "detail": "no same-day duplicates found"}
            if debug:
                out["scan"] = scan
            return out
        for lp, h in listings.items():
            orig = _fetch_file(cfg, lp)
            if orig is not None and h != orig:
                actions.append({"action": "update", "file_path": lp, "content": h})
                purge_urls.append(f"{meta['site']}/{lp}".replace("/index.html", "/"))
        if not actions:
            return {"ok": True, "removed": [], "cards_deduped": 0,
                    "detail": "no changes needed"}
        commit = _HTTP("POST", f"{_proj_url(cfg)}/repository/commits", cfg["token"], {
            "branch": cfg["branch"],
            "commit_message": (f"blog: remove {len(removed)} duplicate post(s), "
                               f"{cards_deduped} duplicate/extra card(s), "
                               f"{ghost_cards} ghost card(s) "
                               "(1-post-per-day flood guard, via Pulse)"),
            "actions": _versioned(cfg, actions),
        })
        conn46 = secure_config.get_platform(db, meta["provider"])
        raw46 = dict((conn46.config if conn46 else None) or {})
        _pend = list(raw46.get("pending") or [])
        _pend.append({"sha": commit.get("id"), "slug": "flood-cleanup",
                      "at": datetime.now(timezone.utc).isoformat(), "checks": 0})
        raw46["pending"] = _pend[-10:]
        secure_config.upsert_platform(db, meta["provider"], meta["name"], "Publishing", raw46)
        from . import cloudflare
        purge = cloudflare.purge_urls(db, site, purge_urls or [f"{meta['site']}/"])
        try:
            db.add(Notification(
                client_id=None, target_user_id=None, kind="content", severity="info",
                message=(f"🧹 Flood guard: {meta['site']} — removed {len(removed)} same-day "
                         f"duplicate post(s) (first of each day kept), {cards_deduped} "
                         f"repeated/extra listing card(s) and {ghost_cards} dead-link "
                         "card(s). Cache purged.")[:1000]))
            db.commit()
        except Exception:  # noqa: BLE001
            db.rollback()
        out = {"ok": True, "sha": commit.get("id"), "removed": removed,
               "cards_deduped": cards_deduped, "ghost_cards": ghost_cards,
               "cache_purged": purge.get("ok")}
        if debug:
            out["scan"] = scan
        return out
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "error": str(e)[:300]}


# Preserve the cooldown across application releases and worker restarts.
_SWEEP_EVERY_S = 24 * 3600


def sweep_duplicates(db: Session, now: datetime | None = None) -> dict:
    """Daily listing maintenance. Generated portfolios maintain their own archive."""
    now = now or datetime.now(timezone.utc)
    out: dict = {}
    for sk, meta in SITES.items():
        if not meta.get("sweep", True):
            continue                      # listing-only pseudo-sites: never sync
        conn = secure_config.get_platform(db, meta["provider"])
        raw = (conn.config if conn else None) or {}
        if not configured(db, sk):
            continue
        last = raw.get("last_dupe_sweep")
        try:
            if last and (now - datetime.fromisoformat(last)).total_seconds() < _SWEEP_EVERY_S:
                continue
        except (ValueError, TypeError):
            pass
        if _jp_generated(sk, get_config(db, sk)):
            res = {"cleanup": {"ok": True, "generated": True}, "sync": {"ok": True, "generated": True}}
        else:
            res = {"cleanup": cleanup_duplicate_posts(db, sk, now=now),
                   "sync": sync_listings(db, sk)}
        out[sk] = res
        for step, r in res.items():
            if isinstance(r, dict) and r.get("ok") is False:
                try:
                    db.add(Notification(
                        client_id=None, target_user_id=None, kind="content",
                        severity="warning",
                        message=(f"🧹 Flood-guard {step} hit a problem on {meta['site']}: "
                                 f"{str(r.get('error'))[:200]} - will retry at the next scheduled check.")[:1000]))
                    db.commit()
                except Exception:  # noqa: BLE001
                    db.rollback()
        secure_config.upsert_platform(db, meta["provider"], meta["name"], "Publishing",
                                      {"last_dupe_sweep": now.isoformat()})
    return out


def diagnose(db: Session, site: str) -> dict:
    """Publishing Doctor for one site: walk the WHOLE chain and say exactly
    what's healthy and what to fix, in plain English. Read-only."""
    meta = SITES[site]
    cfg = get_config(db, site)
    checks: list[dict] = []

    def _check(name: str, ok: bool, detail: str, fix: str | None = None):
        checks.append({"name": name, "ok": ok, "detail": detail,
                       **({"fix": fix} if (fix and not ok) else {})})

    if cfg.get("forge") == "github":
        # v1.37: this site publishes through GitHub (where Cloudflare actually
        # builds from). Token -> repo write -> engine, then done.
        v = gh_verify(db)
        _check("GitHub connection", v["ok"], v["detail"],
               "Connection Center -> bvtech.org (GitHub) -> paste a fine-grained PAT "
               "with Contents: Read and write on the site repo")
        if not v["ok"]:
            return {"site": meta["site"], "checks": checks, "healthy": False}
        layout = detect_layout(cfg)
        if layout["format"] == "markdown":
            _check("Site engine", True,
                   f"generated site ({layout['engine_file']}) - publishing markdown to "
                   f"{layout['content_dir']}/ (frontmatter cloned from "
                   f"{layout['sample_path'].rsplit('/', 1)[-1]}); the build creates the "
                   "post page AND the blog index automatically")
        else:
            _check("Site engine", False,
                   "no recognizable content folder found in the GitHub repo",
                   "expected something like src/content/blog/*.md - check the repo layout")
        from . import cloudflare
        cf = cloudflare.verify(db) if cloudflare.configured(db) else {
            "ok": False,
            "detail": "not connected - cached pages update on their own TTL (can look stale for hours)"}
        _check("Cloudflare cache purge", cf["ok"], cf["detail"],
               "Connection Center -> Cloudflare -> paste an API token (Zone:Read + Cache Purge)")
        healthy = all(c["ok"] for c in checks if not c["name"].startswith("Cloudflare cache"))
        return {"site": meta["site"], "checks": checks, "healthy": healthy}

    # v1.38 clarity: say exactly which repo this site publishes through, and —
    # if a GitHub token is stored but switched off — that GitLab is in charge.
    conn = secure_config.get_platform(db, meta["provider"])
    raw_cfg = (conn.config if conn else None) or {}
    route = f"publishing via GitLab -> {cfg['project']} (branch {cfg['branch']})"
    if secure_config.get_secret(raw_cfg, "gh_token"):
        route += "; a GitHub token is stored but github_active=no, so it is ignored"
    _check("Publish route", True, route)
    _check("GitLab token", bool(cfg["token"]),
           "token found" if cfg["token"] else "no token anywhere in the chain",
           "Connection Center -> Websites -> paste a GitLab token (scope: api)")
    if not cfg["token"]:
        return {"site": meta["site"], "checks": checks, "healthy": False}
    try:
        proj = _HTTP("GET", _proj_url(cfg), cfg["token"])
        _check("Repo access", True, f"{proj.get('path_with_namespace') or cfg['project']} reachable")
    except Exception as e:  # noqa: BLE001
        m = str(e)
        _check("Repo access", False,
               "token rejected (401)" if "401" in m else f"can't reach {cfg['project']}: {m[:80]}",
               "regenerate the token with `api` scope / check the project path")
        return {"site": meta["site"], "checks": checks, "healthy": False}
    # Site engine: what kind of site is this, and are we publishing the format
    # that will actually SHIP? (Generated sites ignore raw HTML commits — the
    # silent "posted but never appears" trap.)
    layout = detect_layout(cfg)
    if layout["format"] == "markdown":
        _check("Site engine", True,
               f"generated site ({layout['engine_file']}) - publishing markdown to "
               f"{layout['content_dir']}/ (frontmatter cloned from "
               f"{layout['sample_path'].rsplit('/', 1)[-1]}); the build creates the "
               "post page AND the blog index automatically")
        from . import cloudflare
        cf = cloudflare.verify(db) if cloudflare.configured(db) else {
            "ok": False,
            "detail": "not connected - cached pages update on their own TTL (can look stale for hours)"}
        _check("Cloudflare cache purge", cf["ok"], cf["detail"],
               "Connection Center -> Cloudflare -> paste an API token (Zone:Read + Cache Purge)")
        healthy = all(c["ok"] for c in checks if not c["name"].startswith("Cloudflare cache"))
        return {"site": meta["site"], "checks": checks, "healthy": healthy}
    if _jp_generated(site, cfg):
        _check("Site engine", True, "Portfolio build generates both listings, RSS and sitemap from articles")
        try:
            date = _newest_card_date(_jp_public_listing(), _link_pat_for("slug-folder"))
            _check("Published archive", bool(date), "Latest visible article: " + str(date),
                   "Inspect the portfolio build and dated article schema")
        except Exception:
            _check("Published archive", False, "Public archive unavailable", "Check the public URL and build")
    else:
        if layout["engine_file"]:
            _check("Site engine", False,
                   f"generated site ({layout['engine_file']}) but no recognizable content "
                   "folder found - committed HTML may never appear on the site",
                   "tell Pulse where the posts live (expected something like src/content/blog/*.md)")
        else:
            _check("Site engine", True, "static HTML site - direct publish + listing injection")
        # Listing pages present + structure our injector understands.
        recognized, missing_posts = [], []
        listings = {}
        for lp in meta.get("index_paths", ()):
            h = _fetch_file(cfg, lp)
            if h is None:
                _check(f"Listing {lp}", False, "file not found in repo",
                       "expected the blog index here - check the repo layout")
                continue
            listings[lp] = h
            _probe, changed = inject_post_into_listing(
                h, title="probe", url="/pulse-doctor-probe/", excerpt="probe",
                date_str="January 1, 2026", style=cfg["style"])
            if changed:
                _check(f"Listing {lp}", True, "structure recognized - new posts will be inserted")
                recognized.append(lp)
            else:
                # v1.39: not deterministically parseable, but Claude clones the
                # page's own card at publish/Sync time — that's a working state.
                from . import ai as _ai_svc
                if _ai_svc.enabled():
                    _check(f"Listing {lp}", True,
                           "custom card markup - Claude clones this page's own card at "
                           "publish/Sync time (validated splice; a bad answer changes nothing)")
                else:
                    _check(f"Listing {lp}", False,
                           "card structure NOT recognized - new posts won't appear here",
                           "connect Claude (Connection Center) to enable AI card cloning, or "
                           "the listing template needs a tweak")
        # Orphaned posts (in repo, absent from every listing).
        try:
            for path in _list_post_paths(cfg, cfg["style"])[:60]:
                url = _post_url_for(meta, path, cfg["style"])
                rel = url.replace(meta["site"], "")
                if listings and all(rel not in h and url not in h for h in listings.values()):
                    missing_posts.append(url)
            _check("Orphaned posts", not missing_posts,
                   "every published post is in the listings" if not missing_posts
                   else f"{len(missing_posts)} post(s) live but NOT listed: "
                        + ", ".join(missing_posts[:3]) + ("..." if len(missing_posts) > 3 else ""),
                   "click 'Sync listings' to backfill them in one commit")
        except Exception as e:  # noqa: BLE001
            _check("Orphaned posts", False, f"scan failed: {str(e)[:80]}")
    # Deploy pipeline health for the last commit we pushed.
    pend = cfg.get("pending") or []
    if pend:
        try:
            st, source = _build_status(site, cfg, pend[-1]["sha"], {})
            if source == "cloudflare_receipt":
                _check("Cloudflare build", True, "Published BVTech release matches all four validation checks.")
            elif source == "awaiting_receipt":
                _check("Cloudflare build", False, "Waiting for a matching public BVTech release receipt.",
                       "Check Workers Builds for the pending revision.")
            elif not st:
                # v1.39: Cloudflare can deploy a repo without reporting a GitLab
                # pipeline at all — "no pipeline" is NOT a failure. The posts
                # being live at their URLs is the real signal.
                _check("Cloudflare build", True,
                       "no pipeline reported for the last publish (Cloudflare can deploy "
                       "without one) - the post URLs being live is the real check")
            else:
                _check("Cloudflare build", st in ("success", "running", "pending", "created"),
                       f"last publish pipeline: {st}",
                       "review the failing job before publishing a correction")
        except Exception:  # noqa: BLE001
            _check("Cloudflare build", True, "no pipeline info (deploy may not report to GitLab)")
    from . import cloudflare
    cf = cloudflare.verify(db) if cloudflare.configured(db) else {
        "ok": False, "detail": "not connected - cached pages update on their own TTL (can look stale for hours)"}
    _check("Cloudflare cache purge", cf["ok"], cf["detail"],
           "Connection Center -> Cloudflare -> paste an API token (Zone:Read + Cache Purge)")
    healthy = all(c["ok"] for c in checks if not c["name"].startswith("Cloudflare cache"))
    return {"site": meta["site"], "checks": checks, "healthy": healthy}


MAX_CHECKS = 20   # ~40 min of heartbeat ticks before we stop waiting


_BV_RECEIPT = "https://bvtech.org/bvtech-build-check.json"


class _NoReceiptRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _public_build_revision():
    """Read the fixed public asset once. No GitLab token or commit in the request."""
    request = urllib.request.Request(_BV_RECEIPT, headers={
        "Accept": "application/json", "Cache-Control": "no-cache"})
    try:
        with urllib.request.build_opener(_NoReceiptRedirect()).open(request, timeout=5) as response:
            if (response.status != 200 or response.geturl() != _BV_RECEIPT
                    or response.headers.get_content_type() != "application/json"):
                return ""
            data = response.read(2049)
        if len(data) > 2048:
            return ""
        receipt = json.loads(data)
        if (isinstance(receipt, dict) and type(receipt.get("schema")) is int and receipt["schema"] == 1
                and receipt.get("checks") == ["seo", "trust", "site", "campus"]
                and re.fullmatch(r"[0-9a-f]{64}", receipt.get("revision", ""))):
            return receipt["revision"]
    except Exception:
        pass  # An absent, stale or malformed receipt is not evidence of a build.
    return ""


def _build_status(site, cfg, sha, cache):
    """Only BVTech production can use a Workers receipt in place of a skipped job."""
    pipes = _HTTP("GET", f"{_proj_url(cfg)}/pipelines?sha={urllib.parse.quote(sha, safe='')}",
                  cfg["token"])
    if not isinstance(pipes, list):
        return None, "unknown"
    matching = [p for p in pipes if p.get("sha", sha) == sha
                and p.get("ref", cfg["branch"]) == cfg["branch"]]
    status = matching[0].get("status") if matching else None
    # A failed, canceled or still-running pipeline retains precedence. A
    # malformed response or wrong branch also cannot opt into the fallback.
    if (site not in ("bvtech", "bvtech_news") or cfg.get("forge") != "gitlab"
            or cfg.get("base") != DEFAULT_BASE or cfg.get("branch") != "main"
            or cfg.get("project", "").lower() not in {"83904008", SITES["bvtech"]["default_project"].lower()}
            or not re.fullmatch(r"[a-f0-9]{40}", sha)
            or (pipes and (not matching or any(p.get("status") != "skipped" for p in matching)))):
        return status, "gitlab"
    if "revision" not in cache:
        cache["revision"] = _public_build_revision()
    if cache["revision"] == hashlib.sha256(("bvtech-site:" + sha).encode()).hexdigest():
        return "success", "cloudflare_receipt"
    return status, "awaiting_receipt"


def verify_pending(db: Session, now: datetime | None = None,
                   site: str | None = None) -> list[dict]:
    """Observe pipelines without generating additional builds or changing source.

    A failed or canceled GitLab job does not prove the published site is
    broken. Persist its receipt once, including for legacy retry commits.
    Never undo another editor's work on the branch.
    """
    stamp = (now or datetime.now(timezone.utc)).isoformat()
    results, visited, public = [], set(), {}
    for sk in ([site] if site else list(SITES)):
        meta = SITES[sk]
        cfg = get_config(db, sk)
        provider = meta["provider"]
        if not cfg["configured"] or not cfg["pending"] or provider in visited:
            continue
        visited.add(provider)
        keep, completed, seen = [], [], set()
        for pending in cfg["pending"]:
            sha = pending.get("sha")
            if not sha or sha in seen:
                continue
            seen.add(sha)
            try:
                status, source = _build_status(sk, cfg, sha, public)
            except Exception:
                status, source = None, "unknown"
            if status not in {"success", "failed", "canceled"}:
                checks = int(pending.get("checks") or 0) + 1
                if checks < MAX_CHECKS:
                    keep.append(dict(pending, checks=checks))
                    continue
                status = "unknown"
            receipt = {"site": sk, "sha": sha, "slug": pending.get("slug"),
                       "status": status, "source": source, "checked_at": stamp}
            if status != "success":
                receipt.update(reason="build_" + status, reverted=False)
                db.add(Notification(
                    client_id=None, target_user_id=None, kind="content", severity="warning",
                    message=(f"{meta['site']} pipeline {status} for {str(sha)[:10]}. "
                             "Check the job log and public URL. No change was made to the branch.")))
            completed.append(receipt)
        # Preserve work queued while the network calls were in flight.
        conn = secure_config.get_platform(db, provider)
        if conn is not None:
            db.refresh(conn, attribute_names=["config"])
        raw = (conn.config if conn else None) or {}
        queued = [p for p in raw.get("pending", []) if p.get("sha") not in seen]
        receipts = (list(raw.get("build_receipts") or []) + completed)[-30:]
        secure_config.upsert_platform(db, provider, meta["name"], "Publishing",
                                      {"pending": keep + queued, "build_receipts": receipts})
        results.extend(completed)
    return results


# --------------------------------------------------------------------------- #
# v1.44 LIVE CISA-KEV ticker — bvtech.org's homepage marquee gets TODAY's real
# exploited-vulnerability entries, once per day. Data straight from CISA's
# public KEV feed; the markup edit is Claude-templated and hard-validated
# (anchor must exist, new block must carry the real CVE ids, sane size) — a
# bad answer changes nothing.
# --------------------------------------------------------------------------- #
KEV_FEED_URL = ("https://www.cisa.gov/sites/default/files/feeds/"
                "known_exploited_vulnerabilities.json")


def _kev_feed() -> list[dict]:
    """The raw CISA KEV catalog (every vulnerability)."""
    req = urllib.request.Request(KEV_FEED_URL, headers={"User-Agent": "BVTech-OpsPilot"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.loads(r.read().decode())
    return data.get("vulnerabilities", [])


_KEV_FEED = _kev_feed      # test seam


def kev_as_of(vulns: list[dict], as_of, limit: int = 5) -> list[dict]:
    """The KEV entries a daily edition dated `as_of` would have covered: added
    on/before that day, newest first, the 15-day window, same sizing rule. v1.100
    uses it to REBUILD past news editions exactly as they were composed."""
    from datetime import timedelta
    day = as_of.isoformat()
    vulns = sorted([v for v in vulns if (v.get("dateAdded") or "") <= day],
                   key=lambda v: v.get("dateAdded", ""), reverse=True)
    cutoff = (as_of - timedelta(days=15)).isoformat()
    recent = [v for v in vulns if (v.get("dateAdded") or "") >= cutoff]
    vulns = (recent or vulns)[:max(limit, len(recent[:10]))]
    return [{"cve": v.get("cveID"), "name": v.get("vulnerabilityName"),
             "vendor": v.get("vendorProject"), "product": v.get("product"),
             "added": v.get("dateAdded"), "due": v.get("dueDate")} for v in vulns]


def _fetch_kev(limit: int = 5) -> list[dict]:
    from datetime import date
    return kev_as_of(_KEV_FEED(), date.today(), limit)


_KEV_FETCH = _fetch_kev   # test seam



def _notify_ticker(db: Session, raw: dict, now: datetime, msg: str) -> None:
    """One ticker status notification per day (success or failure) - the
    marquee can never fail silently again."""
    try:
        if raw.get("last_kev_note") == now.date().isoformat():
            return
        raw["last_kev_note"] = now.date().isoformat()
        secure_config.upsert_platform(db, SITES["bvtech"]["provider"],
                                      SITES["bvtech"]["name"], "Publishing", raw)
        db.add(Notification(client_id=None, target_user_id=None, kind="content",
                            severity="info", message=msg[:1000]))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()

def update_kev_ticker(db: Session, now: datetime | None = None) -> dict:
    """Refresh the homepage 'LIVE - CISA KEV FEED' marquee with the last 15
    days of real KEV entries. DETERMINISTIC (v1.47.5): the ticker's markup is
    known exactly (<div class="intel-ticker-scroll"> of tk-item/tk-sep spans,
    duplicated for the seamless scroll) - both tracks are rebuilt in place.
    Once per day, stamped; every failure notifies."""
    now = now or datetime.now(timezone.utc)
    meta = SITES["bvtech"]
    cfg = get_config(db, "bvtech")
    if not cfg["configured"]:
        return {"ok": False, "error": "bvtech.org not connected"}
    conn = secure_config.get_platform(db, meta["provider"])
    raw = dict((conn.config if conn else None) or {})
    if raw.get("last_kev_ticker") == now.date().isoformat():
        return {"ok": True, "detail": "ticker already updated today"}
    try:
        kev = _KEV_FETCH(12)
        if not kev:
            return {"ok": False, "error": "CISA KEV feed returned nothing"}
        home = _fetch_file(cfg, "index.html")
        if not home:
            return {"ok": False, "error": "index.html not found"}
        tracks = list(re.finditer(r'(<div class="intel-ticker-scroll"[^>]*>)(.*?)(</div>)',
                                  home, re.S))
        if not tracks:
            _notify_ticker(db, raw, now, "\u26a0\ufe0f KEV marquee: intel-ticker-scroll div not found")
            return {"ok": False, "error": "intel-ticker-scroll not found on homepage"}
        mons = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")
        items = []
        for v in kev:
            try:
                _y, _m, _d = (v.get("added") or "").split("-")
                lbl = f"{mons[int(_m) - 1]} {int(_d)}"
            except Exception:  # noqa: BLE001
                lbl = ""
            prod = f"{v.get('vendor', '')} {v.get('product', '')}".strip()[:40]
            name = (v.get("name") or "").replace(v.get("vendor") or "", "").replace(
                v.get("product") or "", "").strip(" -")[:42]
            items.append(f'<span class="tk-item tk-crit">{lbl} \u00b7 <strong>{v["cve"]}</strong> '
                         f"{prod} \u2014 {name} \u00b7 <em>CISA KEV</em></span>")
        body = ("\n          "
                + '\n          <span class="tk-sep">\u25cf</span>\n          '.join(items)
                + "\n        ")
        original_home = home
        for m in reversed(tracks):
            home = home[:m.start(2)] + body + home[m.end(2):]
        if home == original_home:
            secure_config.upsert_platform(db, meta["provider"], meta["name"], "Publishing",
                                          {"last_kev_ticker": now.date().isoformat()})
            return {"ok": True, "unchanged": True, "cves": [k["cve"] for k in kev]}
        _HTTP("POST", f"{_proj_url(cfg)}/repository/commits", cfg["token"], {
            "branch": cfg["branch"],
            "commit_message": f"homepage: refresh LIVE CISA KEV ticker ({kev[0]['cve']}, via Pulse)",
            "actions": _versioned(cfg, [{"action": "update", "file_path": "index.html", "content": home}])})
        from . import cloudflare
        cloudflare.purge_urls(db, "bvtech", [f"{meta['site']}/"])
        raw["last_kev_ticker"] = now.date().isoformat()
        secure_config.upsert_platform(db, meta["provider"], meta["name"], "Publishing", raw)
        _notify_ticker(db, raw, now, f"\u2705 KEV marquee updated: {', '.join(k['cve'] for k in kev[:3])}\u2026")
        return {"ok": True, "cves": [k["cve"] for k in kev]}
    except Exception as e:  # noqa: BLE001
        _notify_ticker(db, raw, now, f"\u26a0\ufe0f KEV marquee update FAILED: {str(e)[:180]} - retrying every 2 min")
        return {"ok": False, "error": str(e)[:300]}
