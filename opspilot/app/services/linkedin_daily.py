"""Central-day profile calendar. Old queued posts are never catch-up material."""
from datetime import datetime, timedelta, timezone
import re

from . import publication_week as editorial
from .jp_site import biz_now

START = editorial.DAILY_PROFILE_START
OPENING = (
    "A familiar supplier emails new bank details just before the last payment run of the year. "
    "The invoice number matches a real order. Would your team still pick up the phone?\n\n"
    "Give the bookkeeper permission to pause the payment. Call the supplier using a number "
    "already on file, verify the change with an authorized contact and record who confirmed "
    "it before updating the account."
)


def slot(day, hour_utc, offset=60):
    """Retain the configured UTC stagger. The slot always belongs to 'day' in Texas."""
    when = datetime(day.year, day.month, day.day, hour_utc, tzinfo=timezone.utc)
    when += timedelta(minutes=offset)
    candidate = when + (day - biz_now(when).date())
    # There may be no UTC 05:00 in a short spring-forward Central day.
    # In that case use the final local hour instead of losing a full edition.
    if biz_now(candidate).date() > day:
        candidate -= timedelta(hours=1)
    return candidate


def edition(day):
    """The same public copy must be selected at preview, enqueue and dispatch."""
    if day < START:
        return editorial.lesson(day)
    if day == START:
        text, title = OPENING, "When a supplier changes banks"
    else:
        from .daily_lessons import BODIES
        index = (day - START).days - 1
        # Keep the previously reviewed standalone lessons, spaced out among
        # shorter field notes. Monday's first lesson has already shipped.
        if index < 68 and index % 4 == 3:
            return editorial.lesson(START + timedelta(weeks=1 + index // 4))
        number = index - min(17, (index + 1) // 4)
        if number < len(BODIES):
            text = BODIES[number]
        else:
            from .office_drills import exercise
            text = exercise(number - len(BODIES))
        title = text.splitlines()[0][:110]
    return {"text": text, "title": title, "link": "", "role": "lesson", "campaign": "daily"}


def retired_exercise(post, day):
    """The practice library can cycle only after a full year and a confirmed send."""
    return (day >= START + timedelta(days=459) and post.channels == ["linkedin"]
            and not post.created_by_user_id and post.status == "posted" and post.posted_at
            and (day - biz_now(post.posted_at).date()).days > 365
            and matches(post, biz_now(post.posted_at).date()))


def matches(post, day):
    if not post.scheduled_for or biz_now(post.scheduled_for).date() != day:
        return False
    item = edition(day)
    return bool(item and post.channels == ["linkedin"] and not post.created_by_user_id
                and not post.image_url and post.body == item["text"]
                and (post.link or "") == item["link"])


def summary(db, cfg, now):
    """Only report the public, automatic, single-target edition. No draft or account data."""
    from ..models import SocialPost
    from . import autopost
    day = biz_now(now).date()
    if not cfg["enabled"] or not cfg["channels"].get("linkedin"):
        return {"linkedin_state": "disabled"}
    when = slot(day, cfg["hour_utc"])
    result = {"linkedin_slot_utc": when.isoformat(), "linkedin_day": day.isoformat()}
    item = edition(day)
    rows = (db.query(SocialPost).filter(SocialPost.body == item["text"])
            .order_by(SocialPost.id.desc()).limit(10).all()) if item else []
    rows = [p for p in rows if matches(p, day)]
    for row in rows:
        if row.status != "posted" or not row.posted_at or biz_now(row.posted_at).date() != day:
            continue
        ref = re.fullmatch(r"linkedin=(urn:li:(?:share|ugcPost):[1-9][0-9]{0,19})", row.result or "")
        if ref:
            return dict(result, linkedin_state="accepted",
                        linkedin_public_post="https://www.linkedin.com/feed/update/" + ref[1] + "/")
    last = autopost._last_posted_channel(db, "linkedin")
    if last:
        gap = autopost._channel_gap_hours(autopost.get_config(db), "linkedin")
        result["linkedin_eligible_utc"] = max(when, last + timedelta(hours=gap)).isoformat()
    if last and biz_now(last).date() == day:
        state = "other_receipt"
    elif any(p.status in ("publishing", "failed") for p in rows):
        state = "review"
    elif autopost.get_reauth(db, "linkedin"):
        state = "reconnect"
    elif (cfg.get("last_error", {}).get("linkedin") or {}).get("date") == day.isoformat():
        state = "held"
    elif any(p.status == "queued" for p in rows):
        state = "queued"
    else:
        state = "scheduled" if now < when else "due"
    return dict(result, linkedin_state=state)
