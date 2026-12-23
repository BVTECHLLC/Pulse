"""v1.20 Content Autopilot API — one-click daily posting to all four channels."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles
from ...models import Role, User
from ...services import audit, content_autopilot, jp_site

router = APIRouter(prefix="/api/content-autopilot", tags=["content-autopilot"])


def _ip(req: Request) -> str:
    return req.headers.get("cf-connecting-ip") or (req.client.host if req.client else "?")


@router.get("/status")
def get_status(db: Session = Depends(get_db),
               user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    return content_autopilot.status(db)


class SettingsIn(BaseModel):
    enabled: bool | None = None
    hour_utc: int | None = None
    channels: dict[str, bool] | None = None
    linkedin_mode: str | None = None     # "story_arc" (default) | "daily_themes"


@router.put("/settings")
def put_settings(body: SettingsIn, db: Session = Depends(get_db),
                 user: User = Depends(require_roles(Role.OWNER))):
    if body.linkedin_mode is not None and body.linkedin_mode not in content_autopilot.LINKEDIN_MODES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            f"linkedin_mode must be one of {', '.join(content_autopilot.LINKEDIN_MODES)}")
    return content_autopilot.save_config(db, enabled=body.enabled,
                                         hour_utc=body.hour_utc, channels=body.channels,
                                         linkedin_mode=body.linkedin_mode)


@router.get("/story-arc")
def story_arc_preview(start: str | None = None, days: int = 30, db: Session = Depends(get_db),
                      user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    """Preview the actual planner. Never generate, enqueue or release an edition here."""
    from datetime import date, timedelta
    from ...services import linkedin_daily as daily
    try:
        today = jp_site.biz_now().date()
        d0 = date.fromisoformat(start) if start else today - timedelta(days=today.weekday())
        days = max(1, min(int(days), 120))
        if d0.year < 2000 or d0.year > 9998:
            raise ValueError
    except ValueError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "start must be YYYY-MM-DD")
    posts = []
    for offset in range(days):
        day = d0 + timedelta(days=offset)
        if day < daily.SERIES_START or day.weekday() >= 5:
            continue
        item = daily.edition(day, db)
        posts.append({"date": day.isoformat(), **item})
    return {"start": d0.isoformat(), "days": days, "plan_start": daily.SERIES_START.isoformat(),
            "scheduled_daily": [], "scheduled_weekly": [], "scheduled_weekdays": posts, "posts": posts}


class JpIn(BaseModel):
    project: str | None = None
    token: str | None = None
    branch: str | None = None


@router.put("/jp-site")
def put_jp(body: JpIn, db: Session = Depends(get_db),
           user: User = Depends(require_roles(Role.OWNER))):
    if body.project is None and body.token is None and body.branch is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nothing to save.")
    return jp_site.save_config(db, site="jp", project=body.project, token=body.token,
                               branch=body.branch)


class SitesIn(BaseModel):
    token: str | None = None            # ONE token connects both sites
    jp_project: str | None = None
    bvtech_project: str | None = None
    txplants_project: str | None = None  # opt-in: connects the tx-plants.com blog
    branch: str | None = None


@router.put("/sites")
def put_sites(body: SitesIn, db: Session = Depends(get_db),
              user: User = Depends(require_roles(Role.OWNER))):
    """One-paste connect: a single GitLab token (api scope) lights up the site
    publishers. Projects default to the known repos; override if they move.
    tx-plants is opt-in — it only starts daily posts once its repo is set here."""
    if not any([body.token, body.jp_project, body.bvtech_project,
                body.txplants_project, body.branch]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Nothing to save.")
    if body.token:
        jp_site.save_shared_token(db, body.token)
    if body.jp_project or body.branch:
        jp_site.save_config(db, site="jp", project=body.jp_project, branch=body.branch)
    if body.bvtech_project or body.branch:
        jp_site.save_config(db, site="bvtech", project=body.bvtech_project,
                            branch=body.branch)
    if body.txplants_project:
        jp_site.save_config(db, site="txplants", project=body.txplants_project,
                            branch=body.branch)
        # opt-in channel defaults OFF; connecting the repo turns daily posting on.
        if jp_site.configured(db, "txplants"):
            content_autopilot.save_config(db, channels={"txplants": True})
    return {"jp": jp_site.get_config(db, "jp")["configured"],
            "bvtech": jp_site.get_config(db, "bvtech")["configured"],
            "txplants": jp_site.get_config(db, "txplants")["configured"],
            "jp_project": jp_site.get_config(db, "jp")["project"],
            "bvtech_project": jp_site.get_config(db, "bvtech")["project"],
            "txplants_project": jp_site.get_config(db, "txplants")["project"]}


@router.post("/test-sites")
def test_sites(db: Session = Depends(get_db),
               user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    """Prove the GitLab token works against BOTH site repos — read-only, and the
    per-site error explains exactly what's wrong (bad token, wrong scope, no
    access to a repo) instead of failing at tomorrow's post."""
    out = {}
    for site in ("bvtech", "jp"):
        cfg = jp_site.get_config(db, site)
        if not cfg["configured"]:
            out[site] = {"ok": False, "error": "no token found (paste one above, or "
                                               "add it to the server env)"}
            continue
        try:
            import urllib.parse as _up
            proj = jp_site._HTTP("GET", f"{cfg['base']}/api/v4/projects/"
                                 f"{_up.quote_plus(cfg['project'])}", cfg["token"])
            out[site] = {"ok": True, "project": proj.get("path_with_namespace") or cfg["project"],
                         "default_branch": proj.get("default_branch")}
        except Exception as e:  # noqa: BLE001
            msg = str(e)
            if "401" in msg:
                msg = "token rejected (401) — expired or wrong token"
            elif "403" in msg:
                msg = "token lacks access (403) — needs `api` scope + repo access"
            elif "404" in msg:
                msg = f"repo not found ({cfg['project']}) — token can't see it or path is wrong"
            out[site] = {"ok": False, "error": msg[:200]}
    return out


@router.post("/run-now")
def run_now(request: Request, db: Session = Depends(get_db),
            user: User = Depends(require_roles(Role.OWNER))):
    """Post to every enabled channel right now (ignores hour + daily dedupe)."""
    out = content_autopilot.run_daily(db, force=True)
    audit.record(db, action="content_autopilot.run_now", actor_user_id=user.id,
                 actor_email=user.email, actor_role=user.role.value,
                 target_type="content", ip=_ip(request),
                 detail=str({k: v["ok"] for k, v in out.get("results", {}).items()})[:200])
    return out


_TICK_STATE = {"last": 0.0}   # in-memory rate limit for the external tick


@router.post("/tick")
def external_tick(request: Request, db: Session = Depends(get_db)):
    """External daily trigger — the belt-and-braces twin of the in-process
    scheduler. A GitHub Actions cron (daily-content.yml) calls this every day;
    even if the portal's background thread ever dies, the day's posts still go
    out. SAFE WITHOUT AUTH BY DESIGN: it only runs the NON-FORCE daily path, so
    every gate applies (enabled, hour window, once-per-day dedupe) — hammering
    it can never post twice or post early. Optional shared secret: set
    CONTENT_TICK_KEY in the server env and the same value as a GitHub secret,
    and the header becomes required. Rate-limited to one attempt/minute."""
    import os as _os
    import time as _time
    required = _os.environ.get("CONTENT_TICK_KEY")
    if required and request.headers.get("x-tick-key") != required:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Bad or missing X-Tick-Key")
    now_m = _time.monotonic()
    if now_m - _TICK_STATE["last"] < 60:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Tick already ran <60s ago")
    _TICK_STATE["last"] = now_m
    out = content_autopilot.run_daily(db)          # non-force: all gates apply
    result = {"ran": out.get("ran"), "reason": out.get("reason"),
              "results": {k: v.get("ok") for k, v in (out.get("results") or {}).items()}}
    if result["reason"] == "disabled":
        return result  # Preserve the disabled response and avoid unnecessary reads.
    # If the separate health read fails, expose the same public profile evidence.
    from datetime import datetime, timezone
    from ...services import linkedin_daily
    try:
        cfg = content_autopilot.get_config(db)
        result["profile"] = linkedin_daily.summary(db, cfg, datetime.now(timezone.utc))
        result["profile"]["last_success"] = {
            "linkedin": content_autopilot.public_receipts(db, cfg).get("linkedin")}
        result["profile"]["weekday_schedule"] = (
            ["linkedin"] if cfg["enabled"] and cfg["channels"].get("linkedin") else [])
    except Exception:
        result["profile"] = {"linkedin_state": "unavailable"}
    return result


@router.post("/diagnose")
def diagnose(db: Session = Depends(get_db),
             user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    """Publishing Doctor: walk the whole publish chain per site (token -> repo ->
    listing structure -> orphaned posts -> deploy pipeline -> Cloudflare purge)
    and the autopilot schedule, and say exactly what to fix. Read-only."""
    cfg = content_autopilot.get_config(db)
    from ...services import scheduler
    pulse = scheduler.telemetry(db)
    scheduler_ok = pulse["ticking"] and pulse["last_tick_ok"] is True
    age = pulse["last_tick_age_seconds"]
    detail = (f"Automatic checks · {pulse['state']} · "
              + (f"last completion {age}s ago" if age is not None else "no completed check"))
    if pulse["in_progress_seconds"] is not None:
        detail += f" · current run {pulse['in_progress_seconds']}s"
    fix = ("Automatic checks are disabled. Check SCHEDULER_ENABLED." if not pulse["enabled"] else
           "Review automatic run history and provider receipts before restarting or retrying.")
    out = {"scheduler": {
               **pulse, "ok": scheduler_ok, "detail": detail,
               **({} if scheduler_ok else {"fix": fix})},
           "sites": [jp_site.diagnose(db, s) for s in ("bvtech", "jp", "txplants")],
           "autopilot": {
               "enabled": cfg["enabled"],
               "hour_utc": cfg["hour_utc"],
               "detail": ("Weekly websites and weekday LinkedIn publishing are on. Slots start at "
                          f"{cfg['hour_utc']:02d}:00 UTC" if cfg["enabled"] else
                          "Automatic publishing is off"),
               "last": cfg["last"], "last_error": cfg["last_error"]}}
    from ...services import ai as _ai
    out["ai"] = {"ok": _ai.enabled(),
                 "detail": "Claude connected" if _ai.enabled() else
                           "Claude NOT connected - the writers can't generate (Connection Center -> Claude)"}
    # Social channels — live checks so errors like Google's "invalid_client"
    # show up HERE with the fix, not buried in a failed post's result string.
    from ...services import integration_health, secure_config
    from ...models import OAuthToken
    from ...services import autopost as _ap
    channels = []
    li_pause = _ap.get_reauth(db, "linkedin")
    li_conn = secure_config.get_platform(db, "pub_linkedin")
    li_cfg = (li_conn.config if li_conn else None) or {}
    li_ok = bool(secure_config.get_secret(li_cfg, "access_token")
                 or db.query(OAuthToken).filter(OAuthToken.provider == "linkedin").count())
    if li_pause:
        channels.append({"name": "LinkedIn", "ok": False,
                         "detail": "PAUSED - token died mid-delivery; queued posts are waiting",
                         "fix": li_pause.get("reason", "Settings -> One-click Connect -> LinkedIn")})
    else:
        channels.append({"name": "LinkedIn", "ok": li_ok,
                         "detail": "connected" if li_ok else "not connected",
                         **({} if li_ok else {"fix": "Settings -> One-click Connect -> LinkedIn"})})
    gbp_pause = _ap.get_reauth(db, "google_business")
    gbp_conn = secure_config.get_platform(db, "gbp")
    gbp_cfg = dict((gbp_conn.config if gbp_conn else None) or {})
    if not gbp_cfg.get("reconnect_required") and not secure_config.get_secret(gbp_cfg, "refresh_token"):
        gbp_cfg["refresh_token"] = _ap._oauth_refresh_for(db, "gbp")
    try:
        st, det = integration_health.CHECKERS["gbp"](gbp_cfg)
        gbp_ok, gbp_det = (st == "ok"), det
    except Exception as e:  # noqa: BLE001
        gbp_ok, gbp_det = False, str(e)[:220]
    fix = None
    if gbp_pause and not gbp_ok:
        gbp_det = "PAUSED - token died mid-delivery; queued posts are waiting"
        fix = gbp_pause.get("reason")
    elif not gbp_ok:
        low = gbp_det.lower()
        if "invalid_client" in low or "oauth client was not found" in low:
            fix = ("Google rejected the OAuth client (invalid_client) - the client id/secret "
                   "stored here no longer exist in Google Cloud. Re-create an OAuth client "
                   "(console.cloud.google.com -> APIs & Services -> Credentials), update the "
                   "Google Business connector, then reconnect via Settings -> One-click Connect.")
        elif "invalid_grant" in low:
            fix = ("The Google refresh token was revoked/expired - reconnect via Settings -> "
                   "One-click Connect -> Google Business. If it dies again in ~a week, your "
                   "Google OAuth consent screen is in 'Testing' mode (tokens expire after 7 "
                   "days) - set it to 'In production' in Google Cloud -> OAuth consent screen.")
        elif "not configured" in low:
            from ...services import google_week
            fix = google_week.connection(db)["message"] or "Check business listing access."
    elif gbp_pause:
        _ap.clear_reauth(db, "gbp")   # live check passed - lift a stale pause
    channels.append({"name": "Google Business", "ok": gbp_ok, "detail": gbp_det,
                     **({"fix": fix} if fix else {})})
    out["channels"] = channels
    return out


@router.post("/sync-listings")
def sync_listings(request: Request, db: Session = Depends(get_db),
                  user: User = Depends(require_roles(Role.OWNER))):
    """Backfill: add every published-but-unlisted post to the blog listings
    (one commit per site) and purge the Cloudflare cache. Fixes posts published
    before v1.28 that are live at their URL but invisible in navigation."""
    out = {}
    for site in ("bvtech", "jp"):
        out[site] = jp_site.sync_listings(db, site)
    audit.record(db, action="content_autopilot.sync_listings", actor_user_id=user.id,
                 actor_email=user.email, actor_role=user.role.value,
                 target_type="content", ip=_ip(request),
                 detail=str({k: len(v.get("added", [])) if v.get("ok") else v.get("error", "?")[:40]
                             for k, v in out.items()})[:200])
    return out


@router.post("/cleanup-duplicates")
def cleanup_duplicates(request: Request, db: Session = Depends(get_db),
                       user: User = Depends(require_roles(Role.OWNER))):
    """v1.40 flood repair, on demand: enforce ONE post per calendar day on both
    live sites — same-day extras are deleted (repo + listing cards, one commit,
    cache purged), keeping the earliest post of each day. Idempotent."""
    out = {}
    for site in ("bvtech", "jp"):
        out[site] = jp_site.cleanup_duplicate_posts(db, site)
    removed = content_autopilot.collapse_queue(db)
    out["queue_collapsed"] = removed
    audit.record(db, action="content_autopilot.cleanup_duplicates", actor_user_id=user.id,
                 actor_email=user.email, actor_role=user.role.value,
                 target_type="content", ip=_ip(request),
                 detail=str({k: len(v.get("removed", [])) if isinstance(v, dict) and v.get("ok")
                             else v for k, v in out.items()})[:200])
    return out


class CustomPostIn(BaseModel):
    channel: str                       # bvtech | jp | linkedin | gbp
    title: str | None = None           # required for site posts
    html: str | None = None            # rendered article body (sites) or post text
    body: str | None = None            # lightweight markdown (sites) or post text
    excerpt: str | None = None
    slug: str | None = None
    keywords: str | None = None
    kind: str | None = None            # blog | advisory
    link: str | None = None
    override: bool = False             # bypass the 1-post-per-day guard (deliberate 2nd post)


@router.post("/publish-custom")
def publish_custom(body: CustomPostIn, request: Request, db: Session = Depends(get_db),
                   user: User = Depends(require_roles(Role.OWNER))):
    """Publish ONE specific, hand-written post to ONE channel through the exact
    same publishers the daily autopilot uses. This is how you ship content you
    wrote (a security report, a founder note) rather than AI-generated daily
    posts — with all the same guards, retries and Cloudflare build verification."""
    out = content_autopilot.publish_custom(
        db, body.channel, title=body.title, html=body.html, body=body.body,
        excerpt=body.excerpt, slug=body.slug, keywords=body.keywords,
        kind=body.kind, link=body.link or "", override=body.override, actor_id=user.id)
    audit.record(db, action="content_autopilot.publish_custom", actor_user_id=user.id,
                 actor_email=user.email, actor_role=user.role.value,
                 target_type="content", ip=_ip(request),
                 detail=f"{body.channel}:{out.get('ok')}:{(body.title or '')[:80]}")
    return out
