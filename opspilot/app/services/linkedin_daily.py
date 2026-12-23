"""Central-day profile calendar. Old queued posts are never catch-up material."""
from datetime import datetime, timedelta, timezone
import re

from . import publication_week as editorial
from .jp_site import biz_now
from . import linkedin_series as series

SERIES_START = series.FIRST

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


def edition(day, db=None, *, prepare=False):
    """The same public copy must be selected at preview, enqueue and dispatch."""
    if day >= SERIES_START:
        if day.weekday() >= 5:
            return None
        picks, source = series.selection(db, day, prepare=prepare)
        return dict(series.edition(day, picks), editor=source)
    if day < START:
        return editorial.lesson(day)
    return {"text": OPENING, "title": "When a supplier changes banks", "link": "",
            "role": "lesson", "campaign": "daily"}


def retired_exercise(post, day):
    """The practice library can cycle only after a full year and a confirmed send."""
    return (day >= SERIES_START + timedelta(days=366) and post.channels == ["linkedin"]
            and not post.created_by_user_id and post.status == "posted" and post.posted_at
            and (day - biz_now(post.posted_at).date()).days > 365
            and post.scheduled_for and biz_now(post.scheduled_for).date() == biz_now(post.posted_at).date()
            and post.link == (edition(day) or {}).get("link") and post.image_url == (edition(day) or {}).get("image_url"))


def matches(post, day, db=None):
    if not post.scheduled_for or biz_now(post.scheduled_for).date() != day:
        return False
    item = edition(day, db)
    return bool(item and post.channels == ["linkedin"] and not post.created_by_user_id
                and (post.image_url or "") == item.get("image_url", "") and post.body == item["text"]
                and (post.link or "") == item["link"])


def summary(db, cfg, now):
    """Only report the public, automatic, single-target edition. No draft or account data."""
    from ..models import SocialPost
    from . import autopost
    day = biz_now(now).date()
    if not cfg["enabled"] or not cfg["channels"].get("linkedin"):
        return {"linkedin_state": "disabled"}
    if day >= SERIES_START and day.weekday() >= 5:
        last = autopost._last_posted_channel(db, "linkedin")
        return {"linkedin_day": day.isoformat(), "linkedin_state": (
            "unexpected" if last and biz_now(last).date() == day else "rest")}
    when = slot(day, cfg["hour_utc"])
    result = {"linkedin_slot_utc": when.isoformat(), "linkedin_day": day.isoformat()}
    item = edition(day, db)
    if item and day >= SERIES_START:
        result.update(linkedin_format="image_and_guide", linkedin_part=item["part"],
                      linkedin_editor=item["editor"])
    rows = (db.query(SocialPost).filter(SocialPost.body == item["text"])
            .order_by(SocialPost.id.desc()).limit(10).all()) if item else []
    rows = [p for p in rows if matches(p, day, db)]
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
