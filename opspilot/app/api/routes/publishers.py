"""v0.41 Publishers — LinkedIn auto-publisher + website (reputation) settings.

One Settings surface for everything that posts on the MSP's behalf:
  * LinkedIn        — store token/person URN (encrypted); "post now" works from here.
  * Website (BVTech) — auto-publishing schedule/persona/repo settings.
  * Website (Jordan) — jordanpolasek.com auto-post settings (reputation mgmt).

Secrets are encrypted at rest and never returned to the browser. Staff-only.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles
from ...models import Role, User
from ...services import audit, publishers, secure_config

router = APIRouter(prefix="/api/publishers", tags=["publishers"])

# Provider keys for the three publisher channels.
LINKEDIN = "pub_linkedin"
WEB_BVTECH = "pub_web_bvtech"
WEB_JP = "pub_web_jp"

_WEBSITE_DEFAULTS = {
    WEB_BVTECH: {"name": "BVTech.org Auto-Publisher", "site_url": "https://bvtech.org"},
    WEB_JP: {"name": "JordanPolasek.com Auto-Publisher", "site_url": "https://jordanpolasek.com"},
}


def _ip(req: Request) -> str:
    return req.headers.get("cf-connecting-ip") or (req.client.host if req.client else "?")


def _channel_state(db: Session, provider: str) -> dict:
    conn = secure_config.get_platform(db, provider)
    cfg = (conn.config if conn else None) or {}
    return {"provider": provider, "enabled": bool(conn.enabled) if conn else False,
            "fields": secure_config.public_view(cfg)}


# --------------------------------------------------------------------------- #
# Read all publisher settings at once (for the Settings tab)
# --------------------------------------------------------------------------- #
@router.get("/settings")
def all_settings(db: Session = Depends(get_db),
                 user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    li = secure_config.get_platform(db, LINKEDIN)
    li_cfg = (li.config if li else None) or {}
    return {
        "linkedin": {
            "configured": secure_config.configured(li_cfg, ("access_token", "person_urn")),
            "fields": secure_config.public_view(li_cfg),
        },
        "website_bvtech": _channel_state(db, WEB_BVTECH),
        "website_jp": _channel_state(db, WEB_JP),
    }


# --------------------------------------------------------------------------- #
# LinkedIn
# --------------------------------------------------------------------------- #
class LinkedInIn(BaseModel):
    access_token: str | None = None
    person_urn: str | None = None
    li_client_id: str | None = None       # LinkedIn app — enables one-click Connect
    li_client_secret: str | None = None
    org_urn: str | None = None            # set -> post to this company PAGE; "" -> back to personal


def _normalize_org(v) -> str | None:
    """Turn whatever the operator pastes for a company page into a clean org URN:
    a full 'urn:li:organization:123', a bare numeric id, or an admin URL like
    .../company/123/admin. Returns None when there's no usable org id."""
    import re as _re
    s = str(v or "").strip()
    if not s:
        return None
    m = (_re.search(r"urn:li:organization:(\d+)", s)
         or _re.search(r"/company/(\d+)", s)
         or _re.search(r"\borganization[:/](\d+)", s)
         or (_re.fullmatch(r"\d{3,}", s) and _re.match(r"(\d+)", s)))
    return f"urn:li:organization:{m.group(1)}" if m else None


@router.put("/linkedin")
def save_linkedin(body: LinkedInIn, request: Request, db: Session = Depends(get_db),
                  user: User = Depends(require_roles(Role.OWNER))):
    from ...services.env_credentials import clean_value
    from ...services import autopost as _ap
    # v1.171: normalize pastes (quotes / trailing ' # comment' / placeholders)
    # so a sloppy paste can never be stored as a "configured" credential.
    data = body.model_dump()
    org_in = data.pop("org_urn", None)   # company-page target, handled specially below
    payload = {k: clean_value(v) for k, v in data.items() if v is not None}
    payload = {k: v for k, v in payload.items() if v is not None}
    # v1.179 COMPANY PAGE: a value sets the org to post to (normalized to an org
    # URN); an explicit empty string switches back to the personal profile. An
    # unparseable value is reported, never silently clearing an existing page.
    org_note = None
    if org_in is not None:
        s = str(org_in).strip()
        if not s:
            payload["org_urn"] = ""
        else:
            norm = _normalize_org(s)
            if norm:
                payload["org_urn"] = norm
            else:
                org_note = ("Couldn't read a company-page id from that — paste the numeric id "
                            "from your page's admin URL (linkedin.com/company/<id>/admin) or "
                            "the full urn:li:organization:<id>.")
    new_token = payload.get("access_token")
    if new_token:
        # v1.185: never store a token LinkedIn already calls dead. Saving one used
        # to lift the delivery pause, the next tick got a 401 and paused again:
        # the "it went orange again" loop.
        if _ap.check_linkedin_token(str(new_token)) == 401:
            raise HTTPException(status.HTTP_400_BAD_REQUEST,
                                "LinkedIn says that access token is expired or revoked "
                                "(HTTP 401), so it was NOT saved. Click “Connect LinkedIn” "
                                "instead: approve once and LinkedIn issues a fresh 60-day login.")
        # v1.185: stamp the paste so token ranking knows how fresh it is (LinkedIn
        # tokens live 60 days) — a fresh paste now beats a dead Connect token.
        from datetime import datetime as _dt, timezone as _tz
        payload["access_token_saved_at"] = _dt.now(_tz.utc).isoformat()
    conn = secure_config.upsert_platform(db, LINKEDIN, "LinkedIn Publisher", "Marketing", payload)
    # v1.185: lift the delivery pause only when something that can post changed:
    # a new live token, or a setting change while a live login exists. Lifting it
    # over an unchanged dead login was the other half of the reconnect loop.
    _st = _ap.linkedin_connection_status(db)
    if new_token or (_st["connected"] and not _st["expired"]):
        _ap.clear_reauth(db, LINKEDIN)
    cfg = conn.config or {}
    if new_token and not payload.get("person_urn"):
        # v1.185: a NEW token may belong to a different LinkedIn member than the
        # stored URN (e.g. pasted from another login). Re-read the author from
        # THIS token so token + author always match; keep the old URN if
        # LinkedIn won't say (narrow token).
        try:
            _ap._derive_linkedin_urn(db, str(new_token))
        except Exception:  # noqa: BLE001
            pass
        conn = secure_config.get_platform(db, LINKEDIN)
        cfg = (conn.config if conn else None) or {}
    # v1.178 ONE-PASTE CONNECT: a member token cannot post without the author URN,
    # which the operator has no way to look up. Derive it from the token itself
    # (LinkedIn userinfo) and store it — so pasting JUST the access token is enough
    # to go live. This closes the #1 reason a "connected" LinkedIn never actually
    # posted: no URN, so every post sat queued forever with no error.
    token = secure_config.get_secret(cfg, "access_token")
    urn = _ap._clean_urn(secure_config.get_secret(cfg, "person_urn") or cfg.get("person_urn"))
    note = org_note
    if token and not urn:
        try:
            _ap._derive_linkedin_urn(db, str(token))   # fetches + persists person_urn
        except Exception:  # noqa: BLE001 — a dead/narrow token just leaves urn unset
            pass
        conn = secure_config.get_platform(db, LINKEDIN)            # re-read the persisted urn
        cfg = (conn.config if conn else None) or {}
        urn = _ap._clean_urn(secure_config.get_secret(cfg, "person_urn") or cfg.get("person_urn"))
        if not urn and not note:
            note = ("Token saved, but LinkedIn didn't return your profile id — the token "
                    "needs the 'openid' and 'profile' scopes (plus 'w_member_social' to "
                    "post). Regenerate it with those three scopes and paste it again.")
    org = _ap._clean_urn(secure_config.get_secret(cfg, "org_urn") or cfg.get("org_urn"))
    if org and not note:
        note = ("Posting to your company page — make sure this token also has the "
                "'w_organization_social' scope, or the daily post will be refused.")
    audit.record(db, action="publisher.configure", actor_user_id=user.id, actor_email=user.email,
                 actor_role=user.role.value, target_type="integration", target_id=str(conn.id),
                 ip=_ip(request), detail="linkedin credentials")
    # "configured" = can post: a token plus an author (the company page OR your profile)
    return {"ok": True, "configured": bool(token and (org or urn)),
            "urn_detected": bool(urn), "org_urn": org,
            "target": ("company page" if org else "personal profile"),
            "note": note, "fields": secure_config.public_view(cfg)}


@router.post("/linkedin/detect-orgs")
def detect_linkedin_orgs(db: Session = Depends(get_db),
                         user: User = Depends(require_roles(Role.OWNER))):
    """List the LinkedIn company pages this member administers, so the operator can
    pick one to post to. Best-effort: needs the token's r_organization_admin scope."""
    from ...services import autopost as _ap
    token = _ap.best_linkedin_token(db)   # v1.185: never a dead Connect token over a fresh paste
    if not token:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Paste your LinkedIn access token and Save first, then detect pages.")
    orgs = _ap.linkedin_admined_orgs(str(token))
    return {"ok": True, "orgs": orgs,
            "note": (None if orgs else
                     "No pages detected — your token may lack the 'r_organization_admin' scope, "
                     "or you're not an admin of a page. You can paste the page's numeric id instead.")}


class LinkedInPostIn(BaseModel):
    text: str
    url: str | None = None


@router.post("/linkedin/post")
def post_linkedin(body: LinkedInPostIn, request: Request, db: Session = Depends(get_db),
                  user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    if not body.text.strip():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Post text is required.")
    # v1.185: the SAME poster the daily drip uses — best token first with 401
    # failover, and the company page when one is set — so "Post now" and the
    # autopilot can never disagree about which token/author works.
    from ...services import autopost as _ap
    poster = _ap._linkedin_poster(db)
    if poster is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                            "LinkedIn not configured — click Connect LinkedIn (or paste a token) in Settings.")
    try:
        post_id = str(poster(body.text, body.url or ""))
    except publishers.PublishError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e))
    _ap.clear_reauth(db, LINKEDIN)   # a real post proves the connection works
    audit.record(db, action="publisher.linkedin.post", actor_user_id=user.id, actor_email=user.email,
                 actor_role=user.role.value, target_type="linkedin", target_id=post_id,
                 ip=_ip(request), detail=body.text[:120])
    return {"ok": True, "post_id": post_id}


# --------------------------------------------------------------------------- #
# Website auto-publishers (settings consumed by the box-side daily cron)
# --------------------------------------------------------------------------- #
class WebsiteIn(BaseModel):
    site_url: str | None = None
    schedule: str | None = None         # e.g. "07:30 America/Chicago"
    persona: str | None = None          # short tone/voice guidance
    topics: str | None = None           # comma-separated focus areas
    cross_post_linkedin: bool | None = None
    enabled: bool | None = None


def _save_website(db: Session, provider: str, body: WebsiteIn, user: User, request: Request) -> dict:
    defaults = _WEBSITE_DEFAULTS[provider]
    payload = {k: v for k, v in body.model_dump().items() if v is not None and k != "enabled"}
    conn = secure_config.upsert_platform(db, provider, defaults["name"], "Marketing", payload)
    if body.enabled is not None:
        conn.enabled = body.enabled
        db.commit()
    audit.record(db, action="publisher.configure", actor_user_id=user.id, actor_email=user.email,
                 actor_role=user.role.value, target_type="integration", target_id=str(conn.id),
                 ip=_ip(request), detail=f"{provider} settings")
    return _channel_state(db, provider)


@router.put("/website/bvtech")
def save_web_bvtech(body: WebsiteIn, request: Request, db: Session = Depends(get_db),
                    user: User = Depends(require_roles(Role.OWNER))):
    return _save_website(db, WEB_BVTECH, body, user, request)


@router.put("/website/jp")
def save_web_jp(body: WebsiteIn, request: Request, db: Session = Depends(get_db),
                user: User = Depends(require_roles(Role.OWNER))):
    return _save_website(db, WEB_JP, body, user, request)
