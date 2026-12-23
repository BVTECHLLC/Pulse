"""Editorial calendar and offline checks for the scheduled publishing path."""
from __future__ import annotations

import html
import re
from hashlib import sha256
from datetime import date, timedelta

from . import story_arc

WEEKLY = {"bvtech", "news", "jp"}
DAILY_PROFILE_START = date(2026, 12, 22)
ADVICE = (
    " Explain a specific decision. Use a worked example clearly labelled hypothetical, "
    "steps a reader can follow, and a way to verify the result. Never invent an incident, "
    "client story, testimonial, price, statistic, study, quotation, CVE, or personal experience. "
    "Avoid superlatives, filler, and promotional conclusions. Use at least two descriptive "
    "headings. Include only the article body, with no scripts or embedded media."
)


def monday(day):
    return day - timedelta(days=day.weekday())


def in_effect(day):
    # Cut over on the quiet Sunday immediately before the approved plan starts.
    return day >= story_arc.PLAN_START - timedelta(days=1)


def eligible(channel, today, last, *, force=False):
    """One Central calendar week. Missed Monday slots can recover on a weekday."""
    if channel == "linkedin" and today >= DAILY_PROFILE_START:
        if today.weekday() >= 5:
            return False  # Also applies to force and independent campaign ticks.
        recorded = last.get(channel)
        try:
            return not recorded or date.fromisoformat(recorded) < today
        except (ValueError, TypeError):
            return False
    if channel not in WEEKLY and channel != "linkedin":
        return True
    if not force and (today.weekday() >= 5 or today in story_arc.HOLIDAYS):
        return False
    peers = ("bvtech", "news") if channel in ("bvtech", "news") else (channel,)
    for key in peers:
        recorded = last.get(key)
        if recorded:
            try:
                if date.fromisoformat(recorded) >= monday(today):
                    return False
            except (ValueError, TypeError):
                return False
    return True


def field_note_problem(post):
    """AI garden articles may use simple editorial markup only."""
    title = str(post.get("title") or "").strip()
    body = str(post.get("html") or "")
    text = html.unescape(re.sub(r"<[^>]+>", " ", body))
    if (len(title) < 12 or len(text.split()) < 100 or len(set(text.lower().split())) < 55
            or not re.search(r"<h[23]>", body, re.I)):
        return "garden article needs a developed example and useful sections"
    if (re.search(r"[<>]", title + str(post.get("excerpt") or "")) or
            re.search(r"<(?!/?(?:p|h2|h3|ul|ol|li|strong|em|b|i)\s*>)|https?://", body, re.I)):
        return "unexpected field note markup"
    if re.search(r"as an ai|guarantee|lorem ipsum|\[insert|\d+\s*%|study shows", text, re.I):
        return "unsupported claim or placeholder"
    return None


def article_problem(post):
    """Reject clear red flags. These checks do not certify factual accuracy."""
    title = str(post.get("title") or "").strip()
    body = str(post.get("html") or "")
    text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", body)).split())
    words = re.findall(r"\b[\w'-]+\b", text.lower())
    if len(title) < 12 or len(words) < 160 or len(set(words)) < 80:
        return "too little original detail"
    if re.search(r"<(?:script|style|form|iframe|object|embed|svg|img)\b|\bon\w+\s*=|javascript:", body, re.I):
        return "unexpected markup"
    if re.search(r"as an ai|in today's (?:digital|fast)|game.chang|unlock the power|"
                 r"seamless(?:ly)?|revolutioniz|guarantee[ds]?|lorem ipsum|\[insert|"
                 r"\b(?:I|we) (?:recently |once )?(?:helped|saw|saved|fixed|worked with|watched)|"
                 r"\b(?:our|one of our) (?:client|customer)s?\b|\d+\s*%|\bCVE-\d+|"
                 r"according to|studies show|last (?:week|month|year)|award-winning",
                 title + " " + text, re.I):
        return "unsupported claim, anecdote or filler"
    for sentence in re.split(r"(?<=[.!?])\s+", text):
        if (re.search(r"\b(?:a|one|the) (?:client|customer|company|business) "
                      r"(?:lost|saved|paid|asked|called|told|hired|recovered|cut|spent)\b", sentence, re.I)
                and not re.search(r"\b(?:example|suppose|imagine|hypothetical|say)\b", sentence, re.I)):
            return "unverified customer anecdote"
    if len(re.findall(r"<h[23]\b", body, re.I)) < 2:
        return "missing useful sections"
    actions = re.findall(r"\b(?:choose|check|compare|test|ask|record|write|measure|open|list|"
                         r"review|call|save|create|set|verify|confirm|try|find|mark|run)\b", text.lower())
    if len(set(actions)) < 3 or not re.search(r"\b(?:verify|confirm|test|compare|measure|check)\b", text, re.I):
        return "missing practical steps and a check"
    if not re.search(r"\b(?:for example|suppose|imagine|example|hypothetical|say you)\b", text, re.I):
        return "missing worked example"
    groups = [tuple(words[i:i + 8]) for i in range(len(words) - 7)]
    if len(set(groups)) < 0.9 * len(groups):
        return "repeated copy"
    return None


def article_key(post):
    """Remember content across renamed articles without storing drafts or prompts."""
    text = html.unescape(re.sub(r"<[^>]+>", " ", post["html"])).casefold()
    words = re.findall(r"[a-z]+", text)
    return sha256(" ".join(words).encode()).hexdigest()


def lesson(day):
    """Use the reviewed campaign's practical lesson without the daily cliffhanger."""
    idx = story_arc.week_index(day)
    key = story_arc.campaign_key_for_week(idx)
    if key is None:
        return None
    campaign = story_arc.CAMPAIGNS[key]
    # Rotate distinct reviewed pieces. Keep unverified anecdotes and the
    # time-sensitive sales finale out of the automatic queue.
    cycle = story_arc.campaign_cycle(idx)
    role = ("lesson", "tool", "proof")[cycle % 3]
    lesson = campaign["days"][role]
    body = lesson["body"].strip()
    if role != "proof":
        body = body.partition("\n\n")[2].strip()
    if role == "tool" and key in ("fake_favor", "forgotten_doors"):
        body = body.partition('." ')[2].strip()
    if len(body.split()) < 65 or re.search(r"\b(?:tomorrow|yesterday:|yesterday was)\b", body, re.I):
        return None
    link = lesson["link"].removesuffix(".html")
    return {"campaign": key, "title": campaign["title"], "link": link, "role": role,
            "text": campaign["title"] + "\n\n" + body + "\n\n" + campaign["tags"]}
