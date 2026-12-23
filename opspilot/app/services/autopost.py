"""v0.70 Auto-posting — keep the feed alive on autopilot.

The MSP queues a handful of posts; the scheduler publishes the **oldest due**
one about once a day to its channels (LinkedIn today, via the configured
publisher). A vault entry ("autopost") holds the on/off switch and the minimum
gap between posts, so it never double-posts even though the tick runs often.

The actual publish is injectable (`poster`) so the queue/cadence logic is
unit-testable offline, and an un-configured channel never burns a queued post.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from ..models import SocialPost
from . import secure_config

PROVIDER = "autopost"
# v1.144 PER-CHANNEL CADENCE. The user's hard rule: "google only likes once a
# week so never ever spam there — the rest one a day is fine." So the default
# gap is DAILY (24h) for LinkedIn and every non-Google channel, and Google
# Business has its OWN weekly gap (168h). Each is overridable in Settings.
_DEFAULT_GAP_HOURS = 24           # LinkedIn + default: one post per day
_DEFAULT_GBP_GAP_HOURS = 168      # Google Business: at most one post per WEEK


def _aware(dt):
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _truthy(v) -> bool:
    return str(v).lower() in ("1", "true", "yes", "on")


def get_config(db: Session) -> dict:
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    kws = [k.strip() for k in (cfg.get("keywords") or "").split(",") if k.strip()]
    # Default to BOTH channels so a weekly post hits LinkedIn and Google Business;
    # an unconnected channel is skipped gracefully at publish time.
    chans = [c.strip() for c in (cfg.get("gen_channels") or "linkedin,google_business").split(",") if c.strip()]
    return {"enabled": _truthy(cfg.get("enabled")),
            "gap_hours": int(cfg.get("gap_hours") or _DEFAULT_GAP_HOURS),
            # Google Business gets its own (much longer) gap so it is NEVER
            # spammed: at most one GBP post per gbp_gap_hours (default weekly).
            "gbp_gap_hours": int(cfg.get("gbp_gap_hours") or _DEFAULT_GBP_GAP_HOURS),
            # Auto-generate ("runs itself"): brand profile used to top up the queue.
            "auto_generate": _truthy(cfg.get("auto_generate")),
            "min_queue": int(cfg.get("min_queue") or 3),
            "city": cfg.get("city") or "",
            "cities": [c.strip() for c in (cfg.get("city") or "").split(",") if c.strip()],
            "voice": cfg.get("voice") or "",
            "keywords": kws,
            "cta_url": cfg.get("cta_url") or "",
            "image_url": cfg.get("image_url") or "",
            "gen_channels": [c for c in chans if c in CHANNELS] or ["linkedin", "google_business"],
            "default_channels": ["linkedin", "google_business"]}


def save_config(db: Session, **fields) -> dict:
    """Persist any subset of the auto-post settings (partial update)."""
    payload = {}
    if "enabled" in fields:
        payload["enabled"] = "true" if fields["enabled"] else "false"
    if "gap_hours" in fields and fields["gap_hours"] is not None:
        payload["gap_hours"] = str(max(1, int(fields["gap_hours"])))
    if "gbp_gap_hours" in fields and fields["gbp_gap_hours"] is not None:
        # Floor the Google gap at 24h so it can never be turned into a spammer,
        # even by a mis-click in Settings.
        payload["gbp_gap_hours"] = str(max(24, int(fields["gbp_gap_hours"])))
    if "auto_generate" in fields:
        payload["auto_generate"] = "true" if fields["auto_generate"] else "false"
    if "min_queue" in fields and fields["min_queue"] is not None:
        payload["min_queue"] = str(max(1, min(int(fields["min_queue"]), 20)))
    if "city" in fields and fields["city"] is not None:
        payload["city"] = str(fields["city"])[:200]   # comma-separated target metros
    if "voice" in fields and fields["voice"] is not None:
        payload["voice"] = str(fields["voice"])[:400]
    if "keywords" in fields and fields["keywords"] is not None:
        kws = fields["keywords"]
        payload["keywords"] = ",".join(kws) if isinstance(kws, list) else str(kws)
    if "cta_url" in fields and fields["cta_url"] is not None:
        payload["cta_url"] = str(fields["cta_url"])[:500]
    if "image_url" in fields and fields["image_url"] is not None:
        payload["image_url"] = str(fields["image_url"])[:800]
    if "gen_channels" in fields and fields["gen_channels"] is not None:
        ch = fields["gen_channels"]
        payload["gen_channels"] = ",".join(ch) if isinstance(ch, list) else str(ch)
    secure_config.upsert_platform(db, PROVIDER, "Auto-posting", "Marketing", payload)
    return get_config(db)


CHANNELS = ("linkedin", "google_business", "google_business_personal")


def check_linkedin_token(access_token: str) -> int | None:
    """v1.185: ask LinkedIn whether a member token is alive BEFORE trusting it.
    Returns the HTTP status of the OpenID userinfo call: 200 alive, 401 expired
    or revoked, 403 alive but without the openid/profile scopes. None means
    LinkedIn couldn't be reached, which is unknown and never treated as dead."""
    import urllib.error as _ue
    from urllib import request as _rq
    req = _rq.Request("https://api.linkedin.com/v2/userinfo",
                      headers={"Authorization": f"Bearer {access_token}",
                               "Accept": "application/json"})
    try:
        with _rq.urlopen(req, timeout=10) as resp:
            return int(getattr(resp, "status", 200) or 200)
    except _ue.HTTPError as he:
        return int(he.code)
    except Exception:  # noqa: BLE001 — network trouble is "unknown", not "dead"
        return None


def _derive_linkedin_urn(db: Session, access_token: str) -> str | None:
    """Fetch the author's Person URN from LinkedIn's OpenID userinfo using a live
    token, and persist it to the pub_linkedin vault. Returns the urn or None.
    Tries the registered provider first, then LinkedIn's stable userinfo URL so it
    works even before the provider registry is synced in this process."""
    from . import oauth as _oauth
    info: dict = {}
    try:
        info = _oauth.fetch_userinfo("linkedin", access_token) or {}
    except Exception:  # noqa: BLE001
        info = {}
    if not info.get("sub"):
        try:
            import json as _json
            from urllib import request as _rq
            _r = _rq.Request("https://api.linkedin.com/v2/userinfo",
                             headers={"Authorization": f"Bearer {access_token}",
                                      "Accept": "application/json"})
            with _rq.urlopen(_r, timeout=15) as _resp:
                info = _json.loads(_resp.read().decode() or "{}")
        except Exception:  # noqa: BLE001 — app may lack the openid/profile product
            return None
    sub = info.get("sub") or info.get("id")
    if not sub:
        return None
    urn = f"urn:li:person:{sub}"
    try:
        secure_config.upsert_platform(db, "pub_linkedin", "LinkedIn Publisher",
                                      "Marketing", {"person_urn": urn})
    except Exception:  # noqa: BLE001 — derivation still usable this call
        pass
    return urn


def linkedin_admined_orgs(access_token: str) -> list[dict]:
    """v1.179: the company PAGES this member administers, so the operator can pick
    one to post to instead of their personal profile. Best-effort — needs the
    token's r_organization_admin / rw_organization_admin scope; returns [] without
    it (the operator can then paste the org id by hand). Each: {urn, id, name}."""
    import json as _json
    from urllib import request as _rq
    def _get(url: str):
        req = _rq.Request(url, headers={"Authorization": f"Bearer {access_token}",
                                        "X-Restli-Protocol-Version": "2.0.0",
                                        "Accept": "application/json"})
        with _rq.urlopen(req, timeout=15) as resp:
            return _json.loads(resp.read().decode() or "{}")
    urns: list[str] = []
    try:
        data = _get("https://api.linkedin.com/v2/organizationalEntityAcls"
                    "?q=roleAssignee&role=ADMINISTRATOR&state=APPROVED")
        for el in data.get("elements", []):
            tgt = el.get("organizationalTarget") or el.get("organization") or ""
            if "urn:li:organization:" in str(tgt):
                urns.append(str(tgt))
    except Exception:  # noqa: BLE001 — scope not granted / API not enabled
        return []
    out: list[dict] = []
    seen: set[str] = set()
    for urn in urns:
        if urn in seen:
            continue
        seen.add(urn)
        oid = urn.rsplit(":", 1)[-1]
        name = None
        try:  # name is a nicety; the urn is what we actually need
            name = (_get(f"https://api.linkedin.com/v2/organizations/{oid}") or {}).get("localizedName")
        except Exception:  # noqa: BLE001
            pass
        out.append({"urn": urn, "id": oid, "name": name or f"Organization {oid}"})
    return out


_URN_RE = __import__("re").compile(r"urn:li:(?:person|member|organization):[A-Za-z0-9_-]+")


def _clean_urn(urn) -> str | None:
    """The well-formed LinkedIn author URN inside `urn`, or None."""
    if not urn:
        return None
    m = _URN_RE.search(str(urn))
    if m:
        return m.group(0)
    s = str(urn).strip()
    # bare member id (the old Settings field accepted just the id)
    return f"urn:li:person:{s}" if __import__("re").fullmatch(r"[A-Za-z0-9_-]{6,}", s) else None


def _oauth_refresh_for(db: Session, vault_key: str) -> str | None:
    """v1.171: the refresh token from the newest Google Connect for this listing.
    The OAuth callback copies it into the vault, but a vault overwrite (the old
    .env-wins boot loader replaced it with placeholder text on every deploy)
    used to lose it — the OAuthToken row is the durable copy."""
    prov = {"gbp": "google_gbp", "gbp_personal": "google_gbp_personal"}.get(vault_key)
    if not prov:
        return None
    try:
        from ..models import OAuthToken
        from . import crypto
        row = (db.query(OAuthToken).filter(OAuthToken.provider == prov,
                                           OAuthToken.client_id.is_(None),
                                           OAuthToken.refresh_token_enc.isnot(None))
               .order_by(OAuthToken.id.desc()).first())
        return crypto.decrypt(row.refresh_token_enc) if row else None
    except Exception:  # noqa: BLE001
        return None


def _usable(v) -> str | None:
    from .env_credentials import clean_value
    return clean_value(v)


LINKEDIN_TOKEN_DAYS = 60   # LinkedIn member tokens (Connect OR the token tool) live 60 days


def linkedin_token_candidates(db: Session, now: datetime | None = None) -> list[dict]:
    """v1.185: EVERY LinkedIn member token we hold, best first.

    The bug this fixes: delivery always preferred the newest one-click-Connect
    token — even after it EXPIRED (LinkedIn gives non-partner apps no refresh
    token, and get_valid_token hands back the dead token "best effort"). So a
    freshly PASTED token was never used: every post 401'd on the dead Connect
    token, the channel paused, the operator pasted again, the pause lifted, the
    next tick used the dead token again... "the LinkedIn hook never stays."

    Order: unexpired before expired; then the most recently issued first. A
    pasted token with no saved-at stamp (saved before v1.185) has an unknown
    age, so it ranks after a live Connect token but ahead of an expired one.
    No network calls — safe on the hot readiness path.
    Each: {token, source: connect|pasted, issued_at, expires_at, expired, has_refresh}."""
    now = now or datetime.now(timezone.utc)
    from ..models import OAuthToken
    from . import crypto
    out: list[dict] = []
    row = (db.query(OAuthToken).filter(OAuthToken.provider == "linkedin")
           .order_by(OAuthToken.id.desc()).first())
    if row:
        tok = None
        try:
            tok = crypto.decrypt(row.access_token_enc)
        except Exception:  # noqa: BLE001 — undecryptable row = no usable token
            tok = None
        if tok:
            exp = _aware(row.expires_at)
            has_refresh = bool(row.refresh_token_enc)
            out.append({"token": tok, "source": "connect", "issued_at": _aware(row.created_at),
                        "expires_at": exp, "has_refresh": has_refresh,
                        "expired": bool(exp is not None and exp <= now)})
    conn = secure_config.get_platform(db, "pub_linkedin")
    cfg = (conn.config if conn else None) or {}
    pasted = _usable(secure_config.get_secret(cfg, "access_token"))
    if pasted and not any(c["token"] == pasted for c in out):
        saved = None
        try:
            # The vault encrypts any key containing "token", this stamp included,
            # so read it through get_secret (plain values pass straight through).
            saved = _aware(datetime.fromisoformat(
                str(secure_config.get_secret(cfg, "access_token_saved_at"))))
        except Exception:  # noqa: BLE001 — pre-v1.185 paste: age unknown
            saved = None
        exp = saved + timedelta(days=LINKEDIN_TOKEN_DAYS) if saved else None
        out.append({"token": pasted, "source": "pasted", "issued_at": saved,
                    "expires_at": exp, "has_refresh": False,
                    "expired": bool(exp is not None and exp <= now)})

    def _rank(c: dict):
        dead = c["expired"] and not c["has_refresh"]
        issued = c["issued_at"].timestamp() if c["issued_at"] else 0.0
        return (dead, -issued)
    out.sort(key=_rank)
    return out


def best_linkedin_token(db: Session) -> str | None:
    """The token delivery should try first (refreshing a Connect token that
    has a refresh token). None when LinkedIn has no token at all."""
    cands = linkedin_token_candidates(db)
    if not cands:
        return None
    top = cands[0]
    if top["source"] == "connect" and top["expired"] and top["has_refresh"]:
        from . import oauth as _oauth
        try:
            return _oauth.get_valid_token(db, "linkedin") or top["token"]
        except Exception:  # noqa: BLE001
            return top["token"]
    return top["token"]


def linkedin_connection_status(db: Session, now: datetime | None = None) -> dict:
    """v1.171: is LinkedIn able to post RIGHT NOW? LinkedIn member tokens last 60
    days and (for non-partner apps) come with NO refresh token, so the only fix
    for an expired one is one click on Connect. Before this, the daily runner
    happily queued a post every day against a token that died Sept 30, and the
    daily receipt read 'LinkedIn OK' — nothing had actually posted since Aug 1.

    v1.185: judged on the BEST token we hold (Connect or pasted), not only the
    Connect row — a fresh paste no longer reads 'expired' because an old
    Connect token died."""
    now = now or datetime.now(timezone.utc)
    cands = linkedin_token_candidates(db, now)
    if not cands:
        return {"connected": False, "expired": False, "expires_at": None,
                "days_left": None, "source": None}
    best = cands[0]
    exp = best["expires_at"]
    days = None if exp is None else int((exp - now).total_seconds() // 86400)
    has_refresh = bool(best["has_refresh"])
    expired = bool(best["expired"] and not has_refresh)
    return {"connected": True, "expired": expired,
            "expires_at": exp.isoformat() if exp else None,
            "days_left": days, "has_refresh": has_refresh, "source": best["source"]}


def _linkedin_poster(db: Session):
    """LinkedIn poster: callable(text, url, image) -> ref, or None if unconfigured.
    Prefers the one-click OAuth token (self-refreshing) and only falls back to a
    manually-pasted token — previously delivery ONLY used the manual token, so a
    stale paste kept failing 401 even when a fresh OAuth connection existed.
    Scheduled artwork comes only from the locally reviewed guide library."""
    from . import publishers
    conn = secure_config.get_platform(db, "pub_linkedin")
    cfg = (conn.config if conn else None) or {}
    # v1.185: every token we hold, best first (a dead Connect token no longer
    # shadows a fresh paste). The first is refreshed when it can be.
    cands = linkedin_token_candidates(db)
    tokens: list[str] = []
    first = best_linkedin_token(db) if cands else None
    for t in [first] + [c["token"] for c in cands]:
        if t and t not in tokens:
            tokens.append(t)
    oauth_token = next((c["token"] for c in cands if c["source"] == "connect"
                        and not (c["expired"] and not c["has_refresh"])), None)
    urn = secure_config.get_secret(cfg, "person_urn") or cfg.get("person_urn")
    # v1.171: a MALFORMED urn (e.g. one carrying a pasted ' # comment') used to
    # count as "present", so the self-heal below never re-derived it and every
    # post was rejected. Only a well-formed author URN counts.
    urn = _clean_urn(urn)
    # v1.159 SELF-HEAL: a working OAuth token but NO author URN is the #1 reason a
    # "connected" LinkedIn never actually posts — delivery needs the author URN,
    # but it only gets stored if the OAuth callback's userinfo returned `sub`
    # (needs the openid/profile scope). When it's missing, posts pile up 'queued'
    # forever with no error. So derive it on demand from LinkedIn's userinfo
    # endpoint and persist it, so the very next tick delivers and the backlog
    # drains. Gated on a REAL oauth token (an OAuthToken row) so this never fires
    # an outbound call for a hand-pasted/placeholder token in tests.
    if oauth_token and not urn:
        urn = _derive_linkedin_urn(db, str(oauth_token))
    # v1.179 COMPANY PAGE: when an organization URN is configured, post to the
    # BVTech LLC page (author = urn:li:organization:...; the token needs the
    # w_organization_social scope and the member must be a page admin). With no
    # org set, posts go to the member's own profile exactly as before.
    org = _clean_urn(secure_config.get_secret(cfg, "org_urn") or cfg.get("org_urn"))
    author = org or urn
    if not (tokens and author):
        return None

    def _post(text, url, image=None):
        kwargs = {}
        if image:
            from . import linkedin_series
            try:
                kwargs = linkedin_series.media(text, url, image)
                if not kwargs["image_bytes"]:
                    raise ValueError
            except Exception:
                raise publishers.PublishError("LinkedIn graphic did not validate. No post was sent.") from None
        # v1.185 FAILOVER: if LinkedIn says a token is dead (401), try the next
        # one we hold before pausing the channel — so one stale token can never
        # block a good one again. Any other error is raised as-is.
        last_err = None
        for i, tok in enumerate(tokens):
            try:
                return publishers.post_linkedin(str(tok), str(author), text, url or "", **kwargs)
            except publishers.PublishError as e:
                last_err = e
                if getattr(e, "status", None) == 401 and i + 1 < len(tokens):
                    continue
                raise
        raise last_err or publishers.PublishError("LinkedIn: no usable token.")
    _post.organization_target = not author.startswith(("urn:li:person:", "urn:li:member:"))
    return _post


def _gbp_poster_from(db: Session, vault_key: str):
    """Google Business poster for a given vault entry ("gbp" = business listing,
    "gbp_personal" = personal listing): callable(text, url, image) -> ref, or
    None if that connection isn't fully configured. Publishes a localPost."""
    from . import google_week, gbp
    try:
        client = google_week.client(db, vault_key)
    except gbp.GBPError:
        return None

    def _post(text, url, image=None):
        res = client.create_post(text, url or None, image_url=(image or None))
        ref = client.ref(res)
        if res.get("state") != "LIVE":
            raise gbp.GBPError("Missing provider acknowledgement")
        return ref

    if vault_key == "gbp":
        _post.google_client = client
    return _post


def _gbp_poster(db: Session):
    return _gbp_poster_from(db, "gbp")


def _gbp_personal_poster(db: Session):
    return _gbp_poster_from(db, "gbp_personal")


def gbp_autoconfig(db: Session, vault_key: str = "gbp") -> tuple[str, str] | None:
    """Operator doctor. Never guess the location from the first API result."""
    from . import google_week
    try:
        c = google_week.client(db, vault_key, need_location=False)
        if c.account_name and c.location_name:
            c._parent()
            return c.account_name, c.location_name
        if vault_key != "gbp":
            return None
        acct, locn = google_week.choose(c, c.list_locations())
        secure_config.upsert_platform(db, vault_key, "Google Business Profile", "Marketing",
                                      {"account_name": acct, "location_name": locn})
        return acct, locn
    except Exception:
        db.rollback()
        return None


def _poster_for(db: Session, channel: str):
    if channel == "linkedin":
        return _linkedin_poster(db)
    if channel == "google_business":
        return _gbp_poster(db)
    if channel == "google_business_personal":
        return _gbp_personal_poster(db)
    return None


# --------------------------------------------------------------------------- #
# v1.36 Re-auth circuit breaker — dead tokens pause a channel cleanly instead
# of burning retries forever. When delivery fails with an AUTH error
# (invalid_grant / invalid_client / 401 / expired), the channel is marked
# "needs re-connect": posts stay safely queued, no attempts are consumed, the
# UI/Doctor say exactly which button to click, and the moment a new credential
# is saved or a one-click Connect completes, the queue drains automatically.
# --------------------------------------------------------------------------- #
_REAUTH_PROVIDER = {"linkedin": "pub_linkedin", "google_business": "gbp",
                    "google_business_personal": "gbp_personal"}
_AUTH_HINTS = ("invalid_grant", "invalid_client", "http 401", "(401", "401)",
               "unauthorized", "expired or revoked", "token is likely expired")


def _is_auth_error(msg: str) -> bool:
    low = str(msg or "").lower()
    return any(h in low for h in _AUTH_HINTS)


_PERMISSION_HINTS = ("http 403", "refused permission")


def _is_permission_error(msg: str) -> bool:
    """v1.185: a 403 means 'not allowed' (scope/product/page admin), which no
    amount of re-connecting fixes. It still pauses the channel (no retry storm,
    no attempts burned) but with the REAL reason instead of 'token expired'."""
    low = str(msg or "").lower()
    return any(h in low for h in _PERMISSION_HINTS)


def _reauth_message(channel: str, raw: str) -> str:
    low = str(raw or "").lower()
    if channel in ("google_business", "google_business_personal"):
        which = "Google Business (Personal)" if channel == "google_business_personal" else "Google Business"
        base = (f"Google needs a one-click re-connect: Settings -> One-click Connect -> "
                f"{which}. Your posts are safe in the queue and send automatically "
                f"after you reconnect.")
        if "invalid_grant" in low:
            base += (" (If this happens again in ~a week: your Google OAuth consent screen "
                     "is in 'Testing' mode - Google expires Testing tokens after 7 days. "
                     "Set it to 'In production' in Google Cloud -> OAuth consent screen.)")
        return base
    if channel == "linkedin":
        said = ""
        if "linkedin says:" in low:
            said = " (LinkedIn said: " + str(raw)[low.index("linkedin says:") + 14:].strip()[:180] + ")"
        if _is_permission_error(raw):
            return ("LinkedIn refused the post for a PERMISSION reason - reconnecting won't fix "
                    "this one." + said + " If a company page is set (Settings -> LinkedIn -> "
                    "'Post to a company page'), clear it to post to your profile - page posting "
                    "needs LinkedIn's Community Management approval. Otherwise check your LinkedIn "
                    "app has the 'Share on LinkedIn' product. Posts stay queued and send once fixed.")
        return ("LinkedIn's login expired (LinkedIn logins last 60 days)" + said + ". Fix: "
                "Settings -> Connection Center -> LinkedIn -> 'Connect LinkedIn' and approve. "
                "Your posts are safe in the queue and send automatically after you reconnect.")
    return f"{channel} needs re-authorization; posts stay queued until reconnected."


def get_reauth(db: Session, channel: str) -> dict | None:
    prov = _REAUTH_PROVIDER.get(channel)
    if not prov:
        return None
    conn = secure_config.get_platform(db, prov)
    return ((conn.config if conn else None) or {}).get("needs_reauth") or None


def set_reauth(db: Session, channel: str, reason: str) -> None:
    prov = _REAUTH_PROVIDER.get(channel)
    if not prov:
        return
    names = {"pub_linkedin": ("LinkedIn Publisher", "Marketing"), "gbp": ("GBP", "Publishing")}
    nm, cat = names.get(prov, (prov, "Publishing"))
    secure_config.upsert_platform(db, prov, nm, cat, {
        "needs_reauth": {"reason": reason[:400],
                         "at": datetime.now(timezone.utc).isoformat()}})


def clear_reauth(db: Session, provider_key: str) -> bool:
    """Called when a fresh credential lands (one-click Connect callback, a
    connector save, or a successful delivery). Returns True if a pause was
    lifted — the queued posts then send on the next tick.

    v1.165 FIX: the needs_reauth flag is stored under the CHANNEL name (e.g.
    'linkedin') by set_reauth, but callers pass either the channel OR the
    connector-save key (e.g. 'pub_linkedin'). They never matched, so the
    'Reconnect needed' banner was permanent — a successful save/connect looked
    broken. Clear the flag under every equivalent key so the pause always lifts."""
    keys = {provider_key}
    inv = {v: k for k, v in _REAUTH_PROVIDER.items()}   # save-key -> channel
    if provider_key in inv:
        keys.add(inv[provider_key])
    if provider_key in _REAUTH_PROVIDER:                # channel -> save-key
        keys.add(_REAUTH_PROVIDER[provider_key])
    cleared = False
    for k in keys:
        conn = secure_config.get_platform(db, k)
        cfg = dict((conn.config if conn else None) or {})
        if conn and cfg.pop("needs_reauth", None) is not None:
            conn.config = cfg
            db.commit()
            cleared = True
    return cleared


def channel_readiness(db: Session) -> dict:
    return {ch: (_poster_for(db, ch) is not None) for ch in CHANNELS}


def _last_posted_at(db: Session) -> datetime | None:
    row = (db.query(SocialPost).filter(SocialPost.status == "posted")
           .order_by(SocialPost.posted_at.desc()).first())
    return _aware(row.posted_at) if row and row.posted_at else None


# --------------------------------------------------------------------------- #
# v1.144 PER-CHANNEL cadence state. We record the moment a channel ACTUALLY
# delivers (not merely when a post that *listed* the channel went out) in the
# autopost vault as `last_post_<channel>`. This is what lets LinkedIn run daily
# while Google Business is gated to weekly: a both-channels post that only
# reached LinkedIn on a non-Google day must NOT reset Google's weekly clock.
# These keys aren't secret-looking, so they store + read back as plain ISO text.
# --------------------------------------------------------------------------- #
def _mark_channel_posted(db: Session, channel: str, when: datetime) -> None:
    secure_config.upsert_platform(db, PROVIDER, "Auto-posting", "Marketing",
                                  {f"last_post_{channel}": when.isoformat()})


def _last_posted_channel(db: Session, channel: str) -> datetime | None:
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    raw = cfg.get(f"last_post_{channel}")
    if raw:
        try:
            return _aware(datetime.fromisoformat(str(raw)))
        except Exception:
            pass
    # Back-compat: before per-channel tracking existed, fall back to the newest
    # posted row that listed this channel (approximate, but only used once until
    # the first real per-channel delivery stamps the vault).
    rows = (db.query(SocialPost).filter(SocialPost.status == "posted")
            .order_by(SocialPost.posted_at.desc()).limit(50).all())
    for r in rows:
        # Mixed rows are marked posted if ANY target succeeded. They cannot
        # establish which recipient actually acknowledged the post.
        if list(r.channels or []) == [channel] and r.posted_at:
            return _aware(r.posted_at)
    return None


def _channel_gap_hours(cfg: dict, channel: str) -> int:
    # Both Google listings (business + personal) are weekly-gated so neither is
    # ever spammed; everything else (LinkedIn) is daily.
    if channel == "google_business":
        return max(168, cfg["gbp_gap_hours"])
    if channel == "google_business_personal":
        return cfg["gbp_gap_hours"]
    return cfg["gap_hours"]


def _due_channels(db: Session, cfg: dict, now: datetime) -> list[str]:
    """Channels whose cadence gap has elapsed, so a post may go there now.
    LinkedIn (and any non-Google channel) = daily; Google Business = weekly."""
    from .jp_site import biz_now
    from . import google_week, publication_week as editorial
    due = []
    for ch in CHANNELS:
        if ch == google_week.CHANNEL and google_week.native_hold(now, _channel_gap_hours(cfg, ch)):
            continue
        last = _last_posted_channel(db, ch)
        if ch == "linkedin" and editorial.in_effect(biz_now(now).date()):
            sent = {"linkedin": biz_now(last).date().isoformat()} if last else {}
            # Calendar cap applies even to the separate campaign queue.
            # Operator-scheduled posts keep their explicit choice of weekday.
            if not editorial.eligible(ch, biz_now(now).date(), sent, force=True):
                continue
        if last is None:
            due.append(ch)
            continue
        # v1.171 HARD RULE: never two posts on one channel in the same Central
        # calendar day, whatever the gap setting says (the live gap was 20h,
        # which allowed an edge-case second same-day post).
        if biz_now(last).date() == biz_now(now).date():
            continue
        if (now - last) >= timedelta(hours=_channel_gap_hours(cfg, ch)):
            due.append(ch)
    return due


def _next_due_for_channels(db: Session, now: datetime, channels: list[str], *,
                           editorial_only=False, operator_queue=False) -> SocialPost | None:
    """Oldest queued, schedule-ready post that targets at least one due channel.
    Skips a post whose only channel isn't due yet (so a Google-only post never
    stalls the daily LinkedIn drip, and vice-versa)."""
    from .content_autopilot import stale_story_draft
    want = {c for c in channels if c in CHANNELS}
    rows = (db.query(SocialPost).filter(SocialPost.status == "queued")
            .order_by(SocialPost.created_at.asc()).all())
    for p in rows:
        sf = _aware(p.scheduled_for)
        if sf is not None and sf > now:
            continue
        pch = {c for c in (p.channels or ["linkedin"]) if c in CHANNELS} or {"linkedin"}
        if editorial_only and p.created_by_user_id and not operator_queue:
            continue  # An editorial heartbeat does not authorize staff drafts.
        if pch & want:
            if editorial_only and pch == {"google_business"} and not p.created_by_user_id:
                from . import google_week
                if not sf or google_week.week(sf) != google_week.week(now):
                    continue  # Content Autopilot refreshes old drafts before delivery.
            if editorial_only and "linkedin" in pch:
                from . import linkedin_daily
                from .jp_site import biz_now
                day = biz_now(now).date()
                legacy = operator_queue and p.created_by_user_id and day < linkedin_daily.SERIES_START
                if not legacy and not linkedin_daily.matches(p, day, db):
                    continue
            # v1.185: yesterday's story-arc part waits for today's rewrite.
            if "linkedin" in pch and stale_story_draft(db, p, now):
                continue
            return p
    return None


def next_due(db: Session, now: datetime) -> SocialPost | None:
    """Oldest queued post whose scheduled_for (if any) has arrived."""
    q = db.query(SocialPost).filter(SocialPost.status == "queued")
    rows = q.order_by(SocialPost.created_at.asc()).all()
    for p in rows:
        sf = _aware(p.scheduled_for)
        if sf is None or sf <= now:
            return p
    return None


MAX_ATTEMPTS = 3   # transient API errors retry on later ticks, then fail loudly

# Documented brand rule: BVTech targets Sugar Land / Houston / Austin / San
# Antonio — never El Campo. Enforced at PUBLISH time so no path (AI, template,
# or manual) can ship an off-brand post.
_BANNED_PHRASES = ("el campo",)


def _publish_guard(post: SocialPost) -> str | None:
    """Return a rejection reason if this post must not go out, else None."""
    body = (post.body or "").strip()
    if not body:
        return "rejected: empty body"
    for phrase in _BANNED_PHRASES:
        if phrase in body.lower():
            return f"rejected: off-brand content ('{phrase}' is excluded by brand rules)"
    return None


def _claim(db: Session, post: SocialPost, *, scheduled_for=None, targets=()) -> bool:
    """Atomically move queued -> publishing so two overlapping ticks (or a tick
    racing the post-now button) can never publish the same post twice."""
    if db.get_bind().dialect.name == "postgresql":
        from sqlalchemy import text
        db.execute(text("SELECT pg_advisory_xact_lock(932575, 2)"))
    if scheduled_for:
        # A separate auto-poster may have taken a *different* row for
        # this network while the provider client was being constructed.
        active = db.query(SocialPost.channels).filter(SocialPost.status == "publishing").all()
        due = set(_due_channels(db, get_config(db), scheduled_for))
        if not set(targets).issubset(due) or any(set(ch or ["linkedin"]) & set(targets)
                                                for (ch,) in active):
            db.rollback()
            return False
    n = (db.query(SocialPost)
         .filter(SocialPost.id == post.id, SocialPost.status == "queued",
                 SocialPost.body == post.body, SocialPost.scheduled_for == post.scheduled_for,
                 SocialPost.link == post.link, SocialPost.image_url == post.image_url,
                 SocialPost.created_by_user_id == post.created_by_user_id)
         .update({"status": "publishing"}, synchronize_session=False))
    db.commit()
    db.refresh(post)
    return bool(n)


def _notify_reauth(db: Session, channel: str, reason: str) -> None:
    """One clear notification the moment a channel's token dies — not a stream
    of retry errors. Sent once because the breaker prevents repeat detections."""
    try:
        from ..models import Notification
        pretty = {"linkedin": "LinkedIn", "google_business": "Google Business",
                  "google_business_personal": "Google Business (Personal)"}.get(channel, channel)
        db.add(Notification(client_id=None, target_user_id=None, kind="autopost",
                            severity="warning",
                            message=f"🔑 {pretty} paused - {reason}"[:1000]))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()


def _notify_failure(db: Session, post: SocialPost) -> None:
    try:
        from . import notifications
        from ..models import Notification
        msg = (f"Auto-post #{post.id} needs attention. "
               f"{(post.result or '')[:200]} — review it in Content Studio → Auto-poster.")
        db.add(Notification(client_id=None, target_user_id=None, kind="autopost",
                            severity="warning", message=msg[:1000]))
        db.commit()
        notifications.fanout(db, message=msg, severity="warning", client_id=None)
    except Exception:  # noqa: BLE001
        pass


def publish_one(db: Session, post: SocialPost, now: datetime | None = None, *,
                posters: dict | None = None, scheduled: bool = False) -> dict:
    """Publish a post to each of its channels. Marks posted if ANY channel
    succeeds. On an all-channel error the post goes BACK to queued for a later
    tick (up to MAX_ATTEMPTS), then is marked failed + staff are notified — a
    transient LinkedIn/GBP blip never silently kills a post. Posts with every
    channel skipped stay queued untouched (publish once creds are added). Commits.
    `posters` is a {channel: callable(text,url,image)} override for tests."""
    now = now or datetime.now(timezone.utc)

    guard = _publish_guard(post)
    if guard:
        post.status, post.result = "failed", guard[:400]
        db.commit()
        return {"ok": False, "ready": True, "post_id": post.id,
                "result": post.result, "channels": {}, "reason": guard}

    from . import google_week
    channels = [c for c in (post.channels or ["linkedin"]) if c in CHANNELS] or ["linkedin"]
    if scheduled and "linkedin" in channels:
        from . import linkedin_daily
        day = linkedin_daily.biz_now(now).date()
        if day >= linkedin_daily.SERIES_START and not linkedin_daily.matches(post, day, db):
            return {"ok": False, "skipped": True, "reason": "Outside the current LinkedIn series"}
    native = (google_week.CHANNEL in channels and
              google_week.native_hold(now, _channel_gap_hours(get_config(db), google_week.CHANNEL)))
    if native and set(channels) == {google_week.CHANNEL}:
        reason = str(google_week.Deferred("native"))
        return {"ok": False, "ready": True, "post_id": post.id, "skipped": True,
                "result": reason, "channels": {google_week.CHANNEL: reason}, "reason": reason}
    if not _claim(db, post, scheduled_for=now if scheduled else None,
                  targets=[ch for ch, poster in (posters or {}).items()
                           if poster is not None and not (native and ch == google_week.CHANNEL)]):
        return {"ok": False, "ready": False, "post_id": post.id, "skipped": True,
                "result": post.result, "channels": {},
                "reason": "already being published by another worker"}

    results, any_ok, any_err, any_ready = {}, False, False, False
    uncertain = False
    for ch in dict.fromkeys(channels):
        if native and ch == google_week.CHANNEL:
            results[ch] = str(google_week.Deferred("native"))
            continue
        # Circuit breaker: a channel with a known-dead token is PAUSED — the
        # post stays queued, no attempts burn, and the message says which
        # button to click. Reconnecting lifts the pause and the queue drains.
        ra = get_reauth(db, ch)
        if ra:
            results[ch] = f"paused - {ra.get('reason', 'needs re-connect')}"[:300]
            continue
        fn = (posters or {}).get(ch) if posters is not None else _poster_for(db, ch)
        if fn is None:
            results[ch] = "skipped (not configured)"
            continue
        any_ready = True
        try:
            google_client = getattr(fn, "__dict__", {}).get("google_client")
            if scheduled and google_client and channels == [google_week.CHANNEL]:
                ref = google_week.submit(db, now, google_client, post)
            else:
                if google_client and ch == google_week.CHANNEL:
                    google_week.preflight(db, now, google_client)
                ref = fn(post.body, post.link or "", post.image_url or None)
            if not ref:
                raise RuntimeError("missing provider acknowledgement")
            results[ch] = str(ref)[:160]
            any_ok = True
            _mark_channel_posted(db, ch, now)   # per-channel cadence clock
            clear_reauth(db, _REAUTH_PROVIDER.get(ch, ""))   # success proves auth is good
        except google_week.Deferred as wait:
            if len(channels) > 1:
                # Preserve the independent result of the other destinations.
                results[ch] = str(wait)
                continue
            pending = google_week._record(db).get("pending")
            post.status = ("publishing" if pending and pending["row"] == post.id else
                           "failed" if wait.state == "rejected" else "queued")
            post.result = str(wait)
            db.commit()
            return {"ok": False, "ready": True, "post_id": post.id, "skipped": True,
                    "result": str(wait), "channels": {ch: str(wait)}, "reason": str(wait)}
        except Exception as e:  # noqa: BLE001 — record + surface, never crash the tick
            msg = str(e)
            if getattr(e, "uncertain", False):
                results[ch] = "unconfirmed response, check the provider before retrying"
                uncertain = any_err = True
            elif _is_auth_error(msg) or _is_permission_error(msg):
                # First detection (breaker was clear at loop start): pause the
                # channel + tell the operator once. No any_err -> the post goes
                # back to 'queued' untouched instead of burning an attempt.
                human = _reauth_message(ch, msg)
                set_reauth(db, ch, human)
                _notify_reauth(db, ch, human)
                results[ch] = f"paused - {human}"[:300]
            else:
                if (isinstance(e, (TimeoutError, ConnectionError)) or
                        any(term in msg.lower() for term in ("request failed", "timed out",
                                                             "missing provider acknowledgement"))):
                    # A response may have been lost after the provider accepted
                    # the post. Automatic replays could publish it twice.
                    results[ch] = "unconfirmed response, check the provider before retrying"
                    uncertain = True
                else:
                    results[ch] = f"error: {e}"[:160]
                any_err = True
    post.result = ("; ".join(f"{k}={v}" for k, v in results.items()))[:400]
    if any_ok:
        post.status, post.posted_at = "posted", now
    elif any_err:
        post.attempts = (post.attempts or 0) + 1
        if uncertain or post.attempts >= MAX_ATTEMPTS:
            post.status = "failed"
        else:
            post.status = "queued"   # retry on a later tick
            post.result = (f"retry {post.attempts}/{MAX_ATTEMPTS} — " + (post.result or ""))[:400]
    else:
        post.status = "queued"   # nothing configured -> don't burn it
    db.commit()
    if post.status == "failed" or uncertain:
        _notify_failure(db, post)
    return {"ok": any_ok, "ready": any_ready, "post_id": post.id,
            "result": post.result, "channels": results,
            "reason": (None if any_ok else
                       ("No channel configured — connect LinkedIn / Google Business in Settings."
                        if not any_ready else post.result))}


def requeue(db: Session, post_id: int) -> SocialPost | None:
    """Give a failed post a fresh set of attempts (the UI 'Retry' button)."""
    post = db.get(SocialPost, post_id)
    if not post or post.status != "failed":
        return None
    post.status, post.attempts, post.result = "queued", 0, None
    db.commit()
    return post


def generate_and_queue(db: Session, count: int, *, city: str = "", keywords=None,
                       cta_url: str = "", image_url: str = "", channels=None,
                       biz: str = "BVTech", voice: str = "", use_ai: bool = False) -> list[dict]:
    """Generate `count` drafts and add them to the queue. `use_ai=True` writes them
    with Claude (falling back to templates). `city` may be comma-separated metros —
    the generator rotates across them. Rotation continues from the current post
    count so re-runs don't repeat."""
    from . import post_generator
    channels = [c for c in (channels or ["linkedin"]) if c in CHANNELS] or ["linkedin"]
    start = db.query(SocialPost).count()
    if use_ai:
        drafts = post_generator.generate_ai_drafts(count, city=city, keywords=keywords,
                    biz=biz, cta_url=cta_url, voice=voice, start=start)
    else:
        drafts = post_generator.generate_drafts(count, city=city, keywords=keywords,
                    biz=biz, cta_url=cta_url, start=start)
    created = []
    for d in drafts:
        p = SocialPost(body=d["body"], link=d.get("link"), image_url=(image_url or None),
                       channels=list(channels), status="queued")
        db.add(p)
        db.flush()
        created.append({"id": p.id})
    if created:
        db.commit()
    return created


def maybe_refill(db: Session, now: datetime | None = None) -> list[dict]:
    """If auto-generate is on and the queue is running low, top it back up so the
    feed never runs dry. Returns the drafts created."""
    cfg = get_config(db)
    if not cfg["auto_generate"]:
        return []
    channels = refill_channels(db, cfg)
    from . import publication_week
    from .jp_site import biz_now
    if publication_week.in_effect(biz_now(now).date()):
        channels = [channel for channel in channels if channel != "linkedin"]
    if not channels:
        return []
    queued = db.query(SocialPost).filter(SocialPost.status == "queued").count()
    if queued >= cfg["min_queue"]:
        return []
    need = cfg["min_queue"] - queued
    # Auto-refill writes with Claude when connected (matching tone/SEO), and
    # transparently falls back to the on-brand template engine when it isn't.
    return generate_and_queue(db, need, city=cfg["city"], keywords=cfg["keywords"],
                              cta_url=cfg["cta_url"], image_url=cfg["image_url"],
                              channels=channels, voice=cfg["voice"], use_ai=True)


def refill_channels(db: Session, cfg: dict | None = None) -> list[str]:
    """Channels the auto-refill may write for. v1.185: while the weekly story arc
    owns LinkedIn, generic refill drafts stay off LinkedIn so the feed is the plan
    and nothing else."""
    from .content_autopilot import story_arc_owns_linkedin
    chans = list((cfg or get_config(db))["gen_channels"])
    if story_arc_owns_linkedin(db):
        chans = [c for c in chans if c != "linkedin"]
    return chans


def deliver_due(db: Session, now: datetime | None = None, *, posters: dict | None = None,
                operator_queue: bool = False, profile_only: bool = False) -> list[dict]:
    """Deliver AT MOST ONE queued post, on the per-channel cadence (LinkedIn
    daily, Google weekly), with NO campaign-enabled gate and NO auto-generate.

    v1.146: this is the delivery half, split out from publish_due so the daily
    content drip (content_autopilot) can push its own queued LinkedIn/Google
    posts out WITHOUT the operator first flipping the separate 'auto-poster'
    campaign switch. That hidden second switch is why connected LinkedIn never
    actually posted — posts were generated + queued daily but delivery sat behind
    an OFF-by-default toggle. Per-channel cadence still prevents any double-post."""
    now = now or datetime.now(timezone.utc)
    cfg = get_config(db)
    due = _due_channels(db, cfg, now)
    if profile_only:
        due = [c for c in due if c == "linkedin"]
    if not due:
        return []
    from . import content_autopilot as content, publication_week as editorial
    day = content.biz_now(now).date()
    weekly = editorial.in_effect(day)
    release = content.get_config(db) if weekly else None
    if weekly and posters is None and "google_business" in due:
        from . import google_week
        if google_week.held(db, now):
            due.remove("google_business")
    if weekly and not operator_queue:
        if not release["enabled"]:
            return []
        due = [c for c in due if c in ("linkedin", "google_business") and
               release["channels"].get("gbp" if c == "google_business" else c)]
    # An old queued draft for an unconfigured destination cannot starve
    # another network. Every pass removes at least one target from consideration.
    while due:
        post = _next_due_for_channels(db, now, due, editorial_only=weekly, operator_queue=operator_queue)
        if not post:
            break
        target = [c for c in (post.channels or ["linkedin"]) if c in CHANNELS and c in due]
        if not target:
            break
        due = [c for c in due if c not in target]
        if "linkedin" in target and weekly and (day >= content.linkedin_daily.SERIES_START or
                                                  not (operator_queue and post.created_by_user_id)):
            from . import linkedin_daily
            slot = linkedin_daily.slot(day, release["hour_utc"])
            if not (release["enabled"] and release["channels"].get("linkedin")
                    and editorial.eligible("linkedin", day, {}) and now >= slot
                    and linkedin_daily.matches(post, day, db)):
                target.remove("linkedin")
        built = {ch: (posters.get(ch) if posters is not None else _poster_for(db, ch))
                 for ch in target if posters is not None or not get_reauth(db, ch)}
        if "linkedin" in built and day >= editorial.DAILY_PROFILE_START and not post.created_by_user_id:
            # A profile edition must never silently switch to a company page.
            if getattr(built["linkedin"], "organization_target", False) is True:
                built.pop("linkedin")
        if any(v is not None for v in built.values()):
            return [publish_one(db, post, now, posters=built, scheduled=True)]
    return []


def deliver_all_due(db: Session, now: datetime | None = None, *, posters: dict | None = None) -> list[dict]:
    """Flush EVERY channel that's due right now (one post each), not just one.
    Used by the daily drip so LinkedIn and (on its weekly day) Google both go out
    in the same tick. Cadence timestamps make repeat calls safe."""
    now = now or datetime.now(timezone.utc)
    out: list[dict] = []
    for _ in range(len(CHANNELS)):
        res = deliver_due(db, now, posters=posters)
        if not res:
            break
        out.extend(res)
        if not res[0].get("ok"):
            break  # A failed row retries on a later tick, never three times now.
    return out


def publish_due(db: Session, now: datetime | None = None, *, posters: dict | None = None) -> list[dict]:
    """Scheduler entrypoint for the OPT-IN auto-poster campaign: when enabled,
    keep the queue stocked (auto-generate) and deliver the next due post. Delivery
    itself (deliver_due) also runs from the always-on daily drip, so connecting a
    channel is enough to start posting even if this campaign toggle is off."""
    now = now or datetime.now(timezone.utc)
    cfg = get_config(db)
    if not cfg["enabled"]:
        return []
    # Keep the queue stocked (auto-generate) so it never runs dry.
    try:
        maybe_refill(db, now)
    except Exception:
        pass
    return deliver_due(db, now, posters=posters, operator_queue=True)
