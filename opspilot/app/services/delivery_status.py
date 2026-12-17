"""Aggregate local evidence only. No provider calls, draft text or identifiers."""
import re
from datetime import timezone

from ..models import SocialPost
from .jp_site import biz_now

_RECEIPT = re.compile(r"linkedin=(?:urn:li:(?:share|ugcPost|activity):[0-9]+|[0-9]+)")


def _plan(day, cfg):
    if not cfg["enabled"] or not cfg["channels"].get("linkedin"):
        return "disabled"
    if cfg["linkedin_mode"] == "story_arc":
        from .story_arc import HOLIDAYS, PLAN_START
        if day < PLAN_START:
            return "before_start"
        if day.weekday() >= 5 or day in HOLIDAYS:
            return "rest"
    elif cfg["linkedin_mode"] != "daily_themes":
        return "unknown"
    return "scheduled"


def linkedin_summary(db, now, cfg):
    local = biz_now(now)
    midnight = local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
    plan = _plan(local.date(), cfg)
    receipts = set()
    accepted = 0
    # Only trust a LinkedIn entry in its own channel position, never error text
    # containing extra delimiters or a different network's successful delivery.
    posted = db.query(SocialPost.channels, SocialPost.result).filter(
            SocialPost.status == "posted", SocialPost.posted_at >= midnight,
            SocialPost.posted_at <= now).limit(501).all()
    for channels, result in posted:
        fields = (result or "").split("; ")
        if not channels or len(fields) != len(channels) or "linkedin" not in channels:
            continue
        entry = fields[channels.index("linkedin")]
        if _RECEIPT.fullmatch(entry):
            receipts.add(entry)
        elif entry == "linkedin=(posted)":
            accepted += 1
    waiting = db.query(SocialPost.channels).filter(
        SocialPost.status == "queued",
        (SocialPost.scheduled_for.is_(None) | (SocialPost.scheduled_for <= now))).limit(501).all()
    due = sum("linkedin" in (row[0] or []) for row in waiting)
    status = ("multiple_receipts" if len(receipts) > 1 else
              "receipt_and_unverified" if receipts and accepted else
              "provider_receipt" if receipts else "accepted_without_id" if accepted else
              "queued" if due else "unverified")
    return {"day": local.date().isoformat(), "plan": plan, "status": status,
            "runner_processed_utc": cfg["last"].get("linkedin") == now.date().isoformat(),
            "distinct_receipts": len(receipts), "accepted_without_id": accepted,
            "due_queued": due, "counts_may_be_partial": 501 in (len(waiting), len(posted))}
