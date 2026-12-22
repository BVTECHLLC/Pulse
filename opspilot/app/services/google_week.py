"""Weekly BVTech listing. A generated draft, Google acceptance and LIVE are distinct.

The local post row and a durable reservation stay in place until the same
resource or an exact recent body match is verified on the selected listing.
Only the automatic publication worker makes network calls here.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from urllib.parse import urlsplit

from ..models import SocialPost
from . import secure_config, gbp, google_native
from .jp_site import biz_now

PROVIDER = "google_weekly"
CHANNEL = "google_business"
MESSAGES = {
    "disabled": "Google Business posting is disabled.",
    "missing_credentials": "Connect Google Business Profile in Settings. Supply the publishing app ID and secret first.",
    "needs_reauth": "Use One-click Connect for the Google Business owner or manager account.",
    "select_location": "Select the BVTech location in Google Business Profile settings.",
    "permission": "Check Business Profile API approval, enabled APIs, business.manage access and listing manager rights.",
    "rate_limited": "Google reported a quota limit. Check the API quota. Pulse will check again later.",
    "unconfirmed": "Awaiting a matching Google receipt. Automatic reposts are on hold.",
    "processing": "Google is processing the update. Pulse will check its status without publishing again.",
    "accepted": "Google accepted a post but has not confirmed visibility. Waiting for status.",
    "rejected": "Google rejected the update. Inspect the post and Google content rules before retrying.",
    "unavailable": "Google could not be checked. Pulse will retry the read automatically.",
}


def _stamp(value):
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z","+00:00"))
        return parsed.replace(tzinfo=parsed.tzinfo or timezone.utc).astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None


def _record(db):
    conn = secure_config.get_platform(db, PROVIDER)
    return dict((conn.config if conn else None) or {})


def _revision(db):
    row = secure_config.get_platform(db,"gbp")
    if row:
        return sha256(json.dumps([row.enabled, row.config], sort_keys=True, default=str).encode()).hexdigest()
    return None


def _store(db, now, state, **fields):
    data = dict(google_state=state, checked_at=now.isoformat(), revision=_revision(db), **fields)
    secure_config.upsert_platform(db, PROVIDER, "Google weekly receipts", "Publishing", data)


def _link(url):
    try:
        part = urlsplit(url or "")
        if (part.scheme == "https" and (part.netloc in ("google.com","maps.app.goo.gl")
                or re.fullmatch(r"[a-z0-9.-]+\.google\.com",part.netloc))):
            return url
    except ValueError:
        pass
    return None


def settings_patch(db, vault, fields):
    """Blank fields are unchanged. A saved grant is bound to its original app."""
    from .env_credentials import clean_value
    update = {k: clean_value(v) for k, v in fields.items()
              if clean_value(v) and not str(v).strip().startswith("••••")}
    current = secure_config.get_platform(db, vault)
    cfg = (current.config if current else None) or {}
    if update.get("refresh_token"):
        update["reconnect_required"] = False
    elif "client_id" in update and clean_value(cfg.get("client_id")) != update["client_id"]:
        update["reconnect_required"] = True
    return update


def _values(db, vault):
    from . import autopost
    row = secure_config.get_platform(db, vault)
    cfg = (row.config if row else None) or {}
    def value(k):
        return autopost._usable(secure_config.get_secret(cfg,k))
    refresh = value("refresh_token") or autopost._oauth_refresh_for(db, vault)
    if cfg.get("reconnect_required"):
        refresh = None
    return (row, value("client_id"), value("client_secret"), refresh,
            value("account_name") or "", value("location_name") or "")


def connection(db, vault="gbp"):
    """Local diagnosis used consistently by the location picker and Settings."""
    from . import oauth
    row, cid, secret, refresh, account, location = _values(db, vault)
    cfg = (row.config if row else None) or {}
    absent = [label for label, value in (("client ID", cid), ("client secret", secret))
              if not oauth._is_real_cred(value)]
    app = not absent
    if row and not row.enabled:
        state, message = "disabled", MESSAGES["disabled"]
    elif absent:
        state = "missing_credentials"
        message = ("Restore the Google web app " + " and ".join(absent) +
                   " in Settings → Google Business Profile, then reconnect.")
        if secure_config.secret_state(cfg,"client_secret") == "unreadable":
            message += " The saved client secret cannot be decrypted."
    elif not refresh:
        state, message = "needs_reauth", MESSAGES["needs_reauth"]
    else:
        try:
            gbp.GBPClient(cid, secret, refresh, account, location)._parent()
            state, message = "ready", ""
        except gbp.GBPError:
            state, message = "select_location", MESSAGES["select_location"]
    return {"state": state, "message": message, "app_configured": app,
            "authorized": bool(app and refresh and state != "disabled")}


def client(db, vault="gbp", *, need_location=True):
    row, cid, secret, refresh, account, location = _values(db, vault)
    if row and not row.enabled:
        raise gbp.GBPError(MESSAGES["disabled"], state="disabled")
    if not (cid and secret and refresh):
        diagnosis = connection(db, vault)
        raise gbp.GBPError(diagnosis["message"], state=diagnosis["state"])
    c = gbp.GBPClient(cid, secret, refresh, account, location)
    if need_location:
        c._parent()
    return c


def choose(c, locations):
    """Never use the first location as a fallback, or replace an existing selection."""
    def digits(value):
        return str(value or "").strip("/").rsplit("/",1)[-1]
    matching = {(x.get("account"), x.get("location")) for x in locations
                if re.sub("[^a-z0-9]", "", str(x.get("title") or "").lower()) in {"bvtech","bvtechllc"}
                and x.get("account") and x.get("location")
                and (not c.account_name or digits(c.account_name) == digits(x["account"]))
                and (not c.location_name or digits(c.location_name) == digits(x["location"]))}
    if len(matching) != 1:
        raise gbp.GBPError(MESSAGES["select_location"], state="select_location")
    c.account_name, c.location_name = matching.pop()
    c._parent()
    return c.account_name, c.location_name


def status(db):
    """Credential-free read model. Never expose IDs, response bodies or error strings."""
    from . import autopost, content_autopilot
    cfg = content_autopilot.get_config(db)
    record = _record(db)
    state = record.get("google_state","ready")
    if _revision(db) != record.get("revision") and not record.get("pending"):
        state = "ready"
    if not cfg["enabled"] or not cfg["channels"].get("gbp"):
        state = "disabled"
    else:
        try:
            c = client(db)
            if record.get("parent") and c._parent() != record["parent"]:
                state = "unconfirmed" if record.get("pending") else "ready"
            if autopost.get_reauth(db,CHANNEL) and state not in ("permission","rate_limited"):
                state = "needs_reauth"
        except gbp.GBPError as e:
            if e.state != "select_location" or state not in ("permission","rate_limited","needs_reauth","unavailable"):
                state = e.state
    if state not in MESSAGES and state not in ("live","queued","ready"):
        state = "unavailable"
    return {"google_state":state, "checked_at":record.get("checked_at"),
            "public_url":_link(record.get("public_url")) if state=="live" else None,
            "blocker": connection(db)["message"] if state == "missing_credentials" else MESSAGES.get(state,"")}


def _digest(body):
    return sha256(" ".join(str(body or "").split()).encode()).hexdigest()


def _same(post, pending):
    # Pulse submits immediately. A native scheduled post with the same body
    # cannot settle an uncertain API submission by text alone.
    if post.get("state") == "SCHEDULED" or post.get("scheduledTime"):
        return False
    sent = _stamp(post.get("createTime"))
    return (sent and sent >= _stamp(pending["started"]) - timedelta(minutes=5)
            and _digest(post.get("summary")) == pending["body_hash"])


def _settle(db, now, c, receipt, pending):
    from . import autopost
    ref = c.ref(receipt)
    state = {"LIVE":"live", "PROCESSING":"processing", "REJECTED":"rejected"}.get(
        receipt.get("state"),"accepted")
    pending["ref"] = ref
    if state in ("processing","accepted"):
        _store(db,now,state,pending=pending,parent=c._parent(),public_url=None)
        return state
    record = db.get(SocialPost,pending["row"])
    if record and record.channels == [CHANNEL] and _digest(record.body[:1500]) == pending["body_hash"]:
        record.status = "posted" if state=="live" else "failed"
        record.posted_at = now if state=="live" else None
        record.result = (CHANNEL + "=" + ref) if state=="live" else MESSAGES["rejected"]
    _store(db,now,state,pending=None,parent=c._parent(),public_url=_link(receipt.get("searchUrl")),
           reviewed_week=week(now), live_at=now.isoformat() if state=="live" else None)
    if state=="live":
        autopost._mark_channel_posted(db, CHANNEL, now)
        autopost.clear_reauth(db,"gbp")
    return state


def week(now):
    day = biz_now(now).date()
    return (day - timedelta(days=day.weekday())).isoformat()


def _scheduled(value):
    """Google scheduledTime must be an absolute instant, never just a local date."""
    if not isinstance(value, str) or not re.fullmatch(
            r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)", value):
        return None
    return _stamp(value)


def native_slots(now):
    rows = []
    for value, state, title in google_native.NATIVE_SLOTS:
        at = _scheduled(value)
        if state not in {"live", "scheduled", "processing", "submitted"} or not at:
            state = "unconfirmed"
        if state == "scheduled" and at <= now:
            state = "unconfirmed"  # Reaching the scheduled time is not evidence of publication.
        rows.append({"week": week(at) if at else None, "at": at.isoformat() if at else None,
                     "state": state, "title": " ".join(title.split())[:140]})
    return sorted(rows, key=lambda item: item["at"] or "")


def _conflict(at, now, gap):
    # Central calendar weeks remain distinct from elapsed hours at DST changes.
    return not at or week(at) == week(now) or abs(at - now) < gap


def native_hold(now, gap_hours=168):
    gap = timedelta(hours=max(168, gap_hours))
    return any(_conflict(_scheduled(at), _stamp(now), gap) for at, _, _ in google_native.NATIVE_SLOTS)


def _hold(db, now, c, reason, pending=None):
    _store(db, now, reason, pending=pending, parent=c._parent(),
           reviewed_week=week(now) if reason=="rejected" else None, public_url=None)
    raise Deferred(reason)


class Deferred(Exception):
    """The network request is already accounted for. Do not retry a blind write."""

    def __init__(self,state):
        super().__init__(MESSAGES.get(state, "Google has a post in this week or the minimum spacing window."))
        self.state = state


def preflight(db, now, c):
    """One pre-write check for editorial, mixed queue, and immediate business posts."""
    from . import autopost
    hours = autopost._channel_gap_hours(autopost.get_config(db), CHANNEL)
    if native_hold(now, hours):
        raise Deferred("native")
    record = _record(db)
    if record.get("pending"):
        raise Deferred("unconfirmed")
    if record.get("parent") == c._parent() and (_stamp(record.get("external_until")) or now) > now:
        raise Deferred("external")
    if record.get("google_state") == "rejected" and record.get("reviewed_week")==week(now):
        raise Deferred("rejected")
    try:
        items = c.recent_posts()
    except gbp.GBPError as e:
        _hold(db,now,c,e.state)
    gap = timedelta(hours=hours)
    until = None
    for item in items:
        if item.get("state") == "REJECTED":
            continue
        # A native post may have been created months before its publication.
        # Missing or malformed schedule metadata cannot prove a free slot.
        scheduled = "scheduledTime" in item or item.get("state") == "SCHEDULED"
        at = _scheduled(item.get("scheduledTime")) if scheduled else _stamp(item.get("createTime"))
        if not at or not item.get("state"):
            _hold(db,now,c,"unavailable")
        if _conflict(at, now, gap):
            until = max(until or at, at + gap)
    if until:
        _store(db, now, "ready", external_until=until.isoformat(), parent=c._parent(), public_url=None)
        raise Deferred("external")


def submit(db, now, c, row):
    """After claiming a scheduled row, check the listing immediately before issuing a single POST."""
    preflight(db, now, c)
    pending = dict(row=row.id, started=now.isoformat(), body_hash=_digest(row.body[:1500]))
    _store(db,now,"unconfirmed",pending=pending,parent=c._parent(),public_url=None,external_until=None)
    try:
        result = c.create_post(row.body, row.link or None, image_url=row.image_url or None)
        ref = c.ref(result)
    except gbp.GBPError as e:
        _hold(db,now,c,"unconfirmed" if e.uncertain else e.state,pending if e.uncertain else None)
    except Exception:
        _hold(db,now,c,"unconfirmed",pending)
    state = _settle(db,now,c,result,pending)
    if state != "live":
        raise Deferred(state)
    return ref


def can_draft(db, now, cfg):
    from . import autopost
    if biz_now(now).weekday() >= 5 or held(db, now):
        return False
    # Never replace this week's queued draft, even after a restart or force run.
    if (cfg["last"].get("gbp") or "") >= week(now):
        return False
    last = autopost._last_posted_channel(db, CHANNEL)
    return not last or (week(last) < week(now) and now >= last + timedelta(
        hours=autopost._channel_gap_hours(autopost.get_config(db), CHANNEL)))


def held(db, now):
    from . import autopost
    if native_hold(now, autopost._channel_gap_hours(autopost.get_config(db), CHANNEL)):
        return True
    state = _record(db)
    if state.get("pending") or (_stamp(state.get("external_until")) or now) > now:
        return True
    s = state.get("google_state")
    if s == "rejected" and state.get("reviewed_week")==week(now):
        return True
    return s in MESSAGES and s != "rejected"


def maintain(db, now):
    """Retry safe reads only. Recover a missed slot after a completed connection."""
    from . import autopost
    record = _record(db)
    pending = record.get("pending")
    last = _stamp(record.get("checked_at"))
    wait = 15 if pending or record.get("google_state")=="unavailable" else 60
    changed = _revision(db) != record.get("revision")
    if last and now < last + timedelta(minutes=wait) and not changed:
        return
    try:
        diagnosis = connection(db)
        if not diagnosis["authorized"]:
            _store(db, now, diagnosis["state"])
            return
        c = client(db,need_location=False)
        if not c.account_name or not c.location_name:
            account, location = choose(c,c.list_locations())
            secure_config.upsert_platform(db,"gbp","Google Business Profile","Publishing",
                                          {"account_name":account,"location_name":location})
        parent = c._parent()
        if pending:
            if record.get("parent") != parent:
                _store(db,now,"unconfirmed")
                return
            if pending.get("ref"):
                receipt = c.get_post(pending["ref"])
            else:
                matches = [p for p in c.recent_posts() if _same(p,pending)]
                if len(matches)!=1:
                    _store(db,now,"unconfirmed")
                    return
                receipt = matches[0]
            _settle(db,now,c,receipt,pending)
            return
        if record.get("google_state")=="rejected" and record.get("reviewed_week")==week(now):
            return
        if (record.get("google_state") in ("live", "ready") and record.get("parent") == parent
                and not changed and not autopost.get_reauth(db, CHANNEL)):
            return  # The mandatory pre-write read still runs when a post is due.
        c.recent_posts()
        _store(db,now,"ready",parent=parent,public_url=None)
        if autopost.get_reauth(db,CHANNEL):
            autopost.clear_reauth(db,"gbp")
    except gbp.GBPError as e:
        _store(db,now,e.state)
    except Exception:
        db.rollback()
        _store(db,now,"unavailable")
