"""Owner-only publishing read model. No network calls, writes or token refreshes."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from ..models import BlogPost, SocialPost
from . import (autopost, content_autopilot as content, google_week, jp_site,
               publication_week as editorial, linkedin_daily, secure_config, seo_boost, site_daily)

_NAMES = {"bvtech": "bvtech.org", "news": "BVTech · Daily KEV", "jp": "jordanpolasek.com", "txplants": "tx-plants.com",
          "autumn": "autumnpolasek.com", "linkedin": "LinkedIn",
          "gbp": "Google Business Profile", "bing": "Bing · IndexNow"}
_SOCIAL = {"linkedin": "linkedin", "gbp": "google_business"}


def _raw(db, provider):
    row = secure_config.get_platform(db, provider)
    return (row.config if row else None) or {}


def _date(value):
    try:
        dt = value if isinstance(value, datetime) else datetime.fromisoformat(str(value))
        return autopost._aware(dt).astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None


def _title(value):
    # Never return an entire draft or the provider error payload.
    return " ".join(str(value or "").strip().partition("\n")[0].split())[:140]


def _receipt(rows, key, at, title, evidence):
    date = _date(at)
    if date:
        rows.append(dict(key=key, name=_NAMES[key], at=date.isoformat(),
                         title=_title(title), evidence=evidence))


def _channel(key, cadence, *, enabled, connected, blocker="", queued=0,
             next_at=None, next_title="", manual=False):
    state = ("manual" if manual else "paused" if not enabled else "blocked"
             if blocker else "queued" if queued else "scheduled" if next_at else "unknown")
    return dict(key=key, name=_NAMES[key], cadence=cadence, enabled=enabled, connected=connected,
                state=state, blocker=blocker, queued=queued, last_at=None, last_title="",
                evidence="none", next_at=next_at.isoformat() if next_at and enabled else None,
                next_title=_title(next_title) if enabled else "")


def _window(key, cfg, now, earliest=None, *, google_gap=168):
    """First eligible editorial slot, including make-up weekdays and Central holidays."""
    if key == "linkedin":
        if not cfg["channels"].get(key):
            return key, None
        first = max(now, earliest or now)
        for offset in range(16):
            day = jp_site.biz_now(first).date() + timedelta(days=offset)
            if not editorial.eligible(key, day, cfg["last"]):
                continue
            if (cfg["last_error"].get(key) or {}).get("date") == day.isoformat():
                continue
            return key, max(first, linkedin_daily.slot(day, cfg["hour_utc"]))
        return key, None
    if key in site_daily.CHANNELS and jp_site.biz_now(now).date() >= site_daily.START:
        for offset in range(9):
            day = jp_site.biz_now(now).date() + timedelta(days=offset)
            ch = site_daily.channel(key, day, cfg)
            if not ch or cfg["last"].get(ch) == day.isoformat():
                continue
            return ch, max(now, site_daily.scheduled_at(ch, day, cfg))
        return key, None
    slots = ("bvtech", "news") if key == "bvtech" else (key,)
    for offset in range(64 if key == "gbp" else 16):
        base = (now + timedelta(days=offset)).replace(hour=cfg["hour_utc"], minute=0,
                                                     second=0, microsecond=0)
        for ch in slots:
            if not cfg["channels"].get(ch):
                continue
            when = base + timedelta(minutes=content.CHANNEL_MINUTE_OFFSET[ch])
            day = jp_site.biz_now(when).date()
            if ch == "gbp":
                if day.weekday() >= 5 or (cfg["last"].get("gbp") or "") >= editorial.monday(day).isoformat():
                    continue
            if editorial.in_effect(day) and ch in editorial.WEEKLY:
                if not editorial.eligible(ch, day, cfg["last"]):
                    continue
                preferred = content.preferred_edition(cfg, day)
                if ch in ("bvtech", "news") and preferred != ch and cfg["channels"].get(preferred):
                    continue
            if (cfg["last"].get(ch) == base.date().isoformat() or
                    (cfg["last_error"].get(ch) or {}).get("date") == base.date().isoformat()):
                continue
            if earliest and when.date() < earliest.date():
                continue
            candidate = max(when, earliest or now, now)
            if ch == "gbp" and google_week.native_hold(candidate, google_gap):
                # A reservation can expire in the afternoon of an eligible Monday.
                openings = sorted(at + timedelta(hours=max(168, google_gap))
                                  for row in google_week.native_slots(now) if (at := _date(row["at"])))
                candidate = next((at for at in openings if at >= candidate and
                                  jp_site.biz_now(at).date() == day and
                                  not google_week.native_hold(at, google_gap)), None)
                if candidate is None:
                    continue
            return ch, candidate
    return key, None


def _topic(ch, when):
    if when is None:
        return ""
    if ch == "linkedin":
        lesson = linkedin_daily.edition(jp_site.biz_now(when).date())
        return (lesson or {}).get("title") or "Awaiting an approved LinkedIn lesson"
    if ch == "autumn":
        return "A reading of two photos from Autumn’s album"
    if ch in site_daily.SITES and jp_site.biz_now(when).date() >= site_daily.START:
        return site_daily.daily_editor.topic(ch, jp_site.biz_now(when).date()).capitalize()
    if ch == "txplants":
        return "Field notes · " + content._TXP_TOPICS[when.toordinal() % len(content._TXP_TOPICS)]
    if ch == "news":
        return "Known Exploited Vulnerabilities · daily catalog review"
    if ch == "jp":
        return "Founder’s column · " + content.linkedin_series.brief(jp_site.biz_now(when).date()).split(". ")[0]
    if ch == "gbp":
        return "Local IT tip · " + content.google_metro(when)
    return "Small-business IT guide · topic selected at drafting"


def _sites(db, now, cfg, rows, channels):
    guard = _raw(db, jp_site.DAILY_GUARD_PROVIDER)
    linked = {}
    daily = jp_site.biz_now(now).date() >= site_daily.START
    for key in ((*seo_boost.SITES, "news") if daily else seo_boost.SITES):
        editions = ("bvtech", "news") if key == "bvtech" and not daily else (key,)
        enabled = cfg["enabled"] and any(site_daily.channel(c, None, cfg) for c in editions)
        ch, slot = _window(key, cfg, now)
        site = jp_site.get_config(db, content._SITE_OF[key])
        if key != "news":
            linked[key] = bool(site.get("configured"))
        connected = bool(site.get("configured")) if ch != "news" else jp_site.configured(db, "bvtech_news")
        blocker = "" if connected else "Connect the site repository in Content Autopilot."
        if not blocker and (cfg["last_error"].get(ch) or {}).get("date") == content._stamp_day(ch, now):
            blocker = "Draft or publish attempt held. Review Content Autopilot."
        for edition in editions:
            record = guard.get(jp_site._guard_key(content._SITE_OF[edition])) or {}
            _receipt(rows, key, record.get("at"), record.get("title"), "repository_commit")
        channels.append(_channel(key, "Daily" if key == "txplants" or daily else "Weekly",
                                 enabled=enabled, connected=connected, blocker=blocker,
                                 next_at=slot, next_title=_topic(ch, slot)))
        channels[-1]["builds_pending"] = len(site.get("pending") or [])
    for title, at in (db.query(BlogPost.title, BlogPost.created_at)
                      .filter(BlogPost.status == "posted")
                      .order_by(BlogPost.created_at.desc()).limit(12)):
        if not any(r["key"] == "bvtech" and r["title"] == _title(title) for r in rows):
            _receipt(rows, "bvtech", at, title, "recorded")
    return linked


def _social(db, now, cfg, rows, channels):
    settings = autopost.get_config(db)
    queue = (db.query(SocialPost).filter(SocialPost.status.in_(("queued", "publishing")))
             .order_by(SocialPost.created_at).all())
    posts = (db.query(SocialPost).filter(SocialPost.status.in_(("posted", "failed")))
             .order_by(SocialPost.id.desc()).limit(80).all())
    for key, network in _SOCIAL.items():
        enabled = cfg["enabled"] and cfg["channels"].get(key, False)
        last = autopost._last_posted_channel(db, network)
        for p in posts:
            # An old mixed-target row with status 'posted' proves only that
            # some destination accepted it. Never infer which one from the list.
            if p.status == "posted" and p.channels == [network]:
                _receipt(rows, key, p.posted_at, p.body, "provider_accepted")
        if last and not any(r["key"] == key and r["at"] == last.isoformat() for r in rows):
            _receipt(rows, key, last, "Provider acknowledgement", "provider_accepted")
        renew = None
        if key == "linkedin":
            auth = autopost.linkedin_connection_status(db, now)
            renew = auth.get("expires_at")
            profile = _raw(db, "pub_linkedin")
            author = any(autopost._clean_urn(profile.get(field)) for field in ("person_urn", "org_urn"))
            connected = bool(auth["connected"] and not auth["expired"] and
                             (author or auth.get("source") == "connect") and
                             not autopost._clean_urn(profile.get("org_urn")))
        else:
            # Building the GBP client reads local configuration only.
            connected = autopost._gbp_poster_from(db, "gbp") is not None
        pending = [p for p in queue if network in (p.channels or ["linkedin"])]
        if autopost.get_reauth(db, network):
            blocker = "Reconnect the account and check posting permissions."
        elif not connected:
            blocker = "Check credentials and the selected profile in Connections."
        elif any(p.status == "publishing" for p in pending):
            blocker = "Awaiting provider confirmation. Check before retrying."
        elif any(p.status == "failed" and network in (p.channels or []) and
                 (not last or (_date(p.scheduled_for or p.created_at) or now) > last) for p in posts):
            blocker = "Review the failed post in Auto-poster."
        elif (cfg["last_error"].get(key) or {}).get("date") == content._stamp_day(key, now) and not (
                last and jp_site.biz_now(last).date() == jp_site.biz_now(now).date()):
            blocker = "Draft held. Review Content Autopilot."
        else:
            blocker = ""
        gap = autopost._channel_gap_hours(settings, network)
        earliest = last + timedelta(hours=gap) if last else now
        if key == "gbp":
            diagnostics = google_week.status(db)
            blocker = diagnostics["blocker"] or blocker
            earliest = max(earliest, _date(google_week._record(db).get("external_until")) or now)
        forecast = {**cfg, "last": dict(cfg["last"])}
        if key == "linkedin":
            # A generated date does not consume a delivery slot.
            forecast["last"].pop(key, None)
            if last:
                forecast["last"][key] = jp_site.biz_now(last).date().isoformat()
        _, slot = _window(key, forecast, now, earliest, google_gap=gap)
        title = _topic(key, slot)
        if key == "linkedin" and slot and not blocker:
            lesson = linkedin_daily.edition(jp_site.biz_now(slot).date(), db)
            if not lesson or any(
                    "linkedin" in (p.channels or ["linkedin"]) and
                    not linkedin_daily.retired_exercise(p, jp_site.biz_now(slot).date())
                    for p in db.query(SocialPost).filter(SocialPost.body == lesson["text"],
                        SocialPost.status.in_(("posted", "failed"))).all()):
                blocker = "The next lesson needs new copy or delivery review."
        for p in pending:
            if p.status != "queued" or (p.created_by_user_id and not settings["enabled"]):
                continue
            when = max(now, earliest, _date(p.scheduled_for) or now)
            if key == "gbp" and google_week.native_hold(when, gap):
                continue
            if key == "gbp" and not p.created_by_user_id and (
                    not p.scheduled_for or google_week.week(_date(p.scheduled_for)) != google_week.week(when)):
                continue
            if key == "linkedin":
                day = jp_site.biz_now(when).date()
                sent = {key: jp_site.biz_now(last).date().isoformat()} if last else {}
                operator = (day < linkedin_daily.SERIES_START and settings["enabled"] and p.created_by_user_id)
                if not operator and not linkedin_daily.matches(p, day, db):
                    continue
                if not editorial.eligible(key, day, sent, force=bool(operator)):
                    continue
                if not operator:
                    when = max(when, linkedin_daily.slot(day, cfg["hour_utc"]))
            if slot is None or when <= slot:
                title, slot = p.body, when
                enabled = enabled or bool(settings["enabled"])
                break
        channels.append(_channel(key, "Monday–Friday · Central" if key == "linkedin" else "Weekly · Monday + catch-up",
                                 enabled=enabled, connected=connected, blocker=blocker,
                                 queued=len(pending), next_at=slot, next_title=title))
        channels[-1]["renew_at"] = renew
        if key == "gbp":
            channels[-1].update({k: diagnostics[k] for k in ("google_state", "checked_at", "public_url")})
            channels[-1].update(native_slots=google_week.native_slots(now),
                                native_hold=google_week.native_hold(now, gap))


def _indexnow(db, now, linked, rows, channels):
    seo = seo_boost.get_config(db)
    latest = {}
    for entry in seo["_raw"].get("submissions") or []:
        site = entry.get("site")
        if site not in seo_boost.SITES:
            continue
        latest[site] = entry
        if entry.get("code") in (200, 202):
            _receipt(rows, "bing", entry.get("at"),
                     f'{_NAMES[site]} · {entry.get("count", 0)} URLs · HTTP {entry["code"]}', "submitted")
    failures = [_NAMES[s] for s, e in latest.items() if e.get("code") not in (200, 202) and linked[s]]
    blocker = ("Check the last submission for " + ", ".join(failures) if failures else
               "" if any(linked.values()) else "Connect a supported site for IndexNow.")
    due = any(active and seo["last"].get(key) != now.date().isoformat() for key, active in linked.items())
    slot = now if due else (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    channels.append(_channel("bing", "Daily + new URLs", enabled=seo["enabled"],
                             connected=any(linked.values()), blocker=blocker, next_at=slot,
                             next_title="Submit URLs for crawling · indexing unconfirmed"))


def _memorial(db, rows, channels, cfg, now):
    data = _raw(db, "autumn_memorial")
    memories = data.get("memories") or []
    approved = [m for m in memories if m.get("status") == "approved"]
    waiting = sum(m.get("status") == "pending" for m in memories)
    for entry in approved[:20]:
        _receipt(rows, "autumn", entry.get("approved_at"), "Memory approved for the wall", "recorded")
    if jp_site.biz_now(now).date() >= site_daily.START:
        key, when = _window("autumn", cfg, now)
        ok = jp_site.configured(db, "autumn")
        receipt = _raw(db, jp_site.DAILY_GUARD_PROVIDER).get("autumnpolasek.com", {})
        _receipt(rows, "autumn", receipt.get("at"), receipt.get("title"), "repository_commit")
        channels.append(_channel(key, "Daily journal · wall moderated separately",
                                 enabled=cfg["enabled"] and cfg["channels"].get(key), connected=ok,
                                 next_at=when, next_title=_topic(key, when),
                                 blocker="" if ok else "Check memorial repository access."))
        channels[-1]["wall_pending"] = waiting
    else:
        channels.append(_channel("autumn", "After review", manual=True, enabled=True, connected=None,
                                 queued=waiting, next_title=f"{len(approved)} approved · {waiting} awaiting review"))
    channels[-1]["approved"] = len(approved)


def snapshot(db: Session, now: datetime | None = None) -> dict:
    """Return only the fields needed for the private operator view."""
    now = _date(now) or datetime.now(timezone.utc)
    cfg = content.get_config(db)
    rows, channels = [], []
    linked = _sites(db, now, cfg, rows, channels)
    _social(db, now, cfg, rows, channels)
    _indexnow(db, now, linked, rows, channels)
    _memorial(db, rows, channels, cfg, now)
    editions = site_daily.summary(db)
    rows.sort(key=lambda r: r["at"], reverse=True)
    for channel in channels:
        current = editions.get(channel["key"], {})
        if current.get("day") == jp_site.biz_now(now).date().isoformat():
            channel["edition"] = current
            if current["state"] in ("held", "retry"):
                channel["state"] = "blocked"
                channel["blocker"] = "Editorial check or commit pending. Review Content Autopilot."
        recent = next((r for r in rows if r["key"] == channel["key"]), None)
        if recent:
            channel.update(last_at=recent["at"], last_title=recent["title"], evidence=recent["evidence"])
    return {"channels": channels, "receipts": rows[:40]}
