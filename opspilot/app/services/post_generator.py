"""v0.73 Post generator — on-brand, SEO-tuned social post drafts, no API needed.

A curated library of high-performing MSP / IT-security post angles (tips,
advisories, seasonal, social proof, CTAs). Each is woven with the business's
**city** and a rotating **keyword** so posts are locally relevant and varied —
exactly what LinkedIn and Google Business reward. Deterministic (rotates by
index), so the same inputs always produce the same varied set and it's testable.

This is intentionally dependency-free: it keeps the auto-poster running even when
an AI API key is missing or out of credit. (An AI writer can be layered on later.)
"""
from __future__ import annotations

import re

# One concrete question, a small task and a useful test for a Texas office.
_TEMPLATES = [
    "Can your {city} office restore a file before payroll closes? Ask your {kw} contact to restore a sample into a separate folder. Open it, check the date and record how long it took. {biz} can help plan that test.",
    "A vendor changes bank details just before a payment. Who calls the number already on file? Give your {city} team a written callback rule and practice it with a sample invoice. Ask {biz} about adding that check to your {kw} review.",
    "New hire starting Monday in {city}? Check the shared folders they need and list the ones they should never see. A quick access review with {biz} can make that part of your {kw} routine.",
    "Which service stops first if the internet drops at your {city} office? Write down who can reach the carrier and where to find the account number offline. {biz} can help map that handoff during a {kw} review.",
    "A colleague leaves on Friday. Who inherits the calendar, shared files and scheduled reports? Put a name beside each item before the last day. {biz} helps {city} teams include account handoffs in their {kw} plans.",
    "Where do missed updates show up? Ask for a list of machines that haven’t checked in lately. Match it against the laptops used away from your {city} office. {biz} can help review those exceptions with your {kw} team.",
    "What happens if a manager loses a phone while traveling? Ask your {city} team how they would report it without access to company email. Save a verified support number offline. {biz} can help review your {kw} plan.",
    "Before renewing a software contract in {city}, compare the paid seats with the people who still use them. Flag service accounts for review before changing anything. Bring that list to your next {kw} meeting with {biz}.",
    "Two providers offer {kw} in {city}. Ask each to price the same after-hours outage, including travel and recovery time. {biz} can walk through the assumptions behind a proposal.",
    "Visitors need Wi-Fi in {city}. Ask your IT team to confirm guests can reach the internet while internal printers and shared drives stay private. {biz} can include that check in a {kw} review.",
    "A recurring support issue deserves a closer look. Ask your {city} team for the last three examples and identify the step they share. {biz} can help turn that pattern into a {kw} action item.",
    "Can a second person reach the software vendor if the usual contact is out? Review the account owner, backup contact and supplier number at your {city} office. {biz} can help add that review to your {kw} checklist.",
]


def usable_draft(value):
    """A conservative screen for generated social copy. Never trust embedded links."""
    return (isinstance(value, str) and 70 <= len(value.strip()) <= 500
            and not re.search(r"(?i)https?://|www\.|[<>]|\d+\s*%|as an ai|guarantee|"
                              r"\[insert|lorem ipsum|game.changer|(?:we|i) (?:saved|helped|fixed)|"
                              r"\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}\b", value))


_DEFAULT_KEYWORDS = ["managed IT", "cybersecurity", "data backup", "IT support",
                     "network security", "endpoint protection"]


# The metros worth targeting (real market/spend) — deliberately NOT small towns.
_DEFAULT_CITIES = ["Sugar Land", "Houston", "Austin", "San Antonio"]


def _cities_list(cities, city) -> list[str]:
    """Accept a list OR a comma-separated string; fall back to the default metros.
    One post targets one metro (rotated), so the feed spreads across all of them."""
    if cities:
        lst = [str(c).strip() for c in cities if str(c).strip()]
    else:
        lst = [c.strip() for c in str(city or "").split(",") if c.strip()]
    # Drop bare state abbreviations (e.g. someone typing "Sugar Land, TX") so a
    # 2-letter token never rotates in as a "city".
    lst = [c for c in lst if len(c) > 2]
    return lst or list(_DEFAULT_CITIES)


def generate_ai_drafts(count: int, *, city: str = "", cities: list[str] | None = None,
                       keywords: list[str] | None = None, biz: str = "BVTech",
                       cta_url: str = "", voice: str = "", start: int = 0) -> list[dict]:
    """Claude-written posts when AI is connected; otherwise the template engine.
    Always returns exactly `count` drafts (tops up from templates if AI returns
    fewer), so the caller never has to handle a short/failed batch."""
    from . import ai
    count = max(1, min(count, 52))
    kws = [k.strip() for k in (keywords or []) if k.strip()] or _DEFAULT_KEYWORDS
    metros = _cities_list(cities, city)
    biz = (biz or "BVTech").strip()
    if not ai.enabled():
        return generate_drafts(count, cities=metros, keywords=kws, biz=biz, cta_url=cta_url, start=start)
    voice_line = (f"Match this brand voice exactly: {voice.strip()}. " if voice.strip() else
                  "Voice: a seasoned, confident Texas MSP owner — plain-spoken, helpful, "
                  "credible, zero hype. ")
    system = ("You are the senior marketing copywriter for a managed IT & security "
              "provider (MSP). Write posts that are specific, credible, and locally "
              "relevant for local SEO — no fluff, no hashtag spam, no emoji spam. "
              + voice_line)
    prompt = (
        f"Write {count} DISTINCT social posts for {biz}, an MSP serving these Texas "
        f"metros: {', '.join(metros)}. Rotate which ONE metro each post names so the set "
        f"spreads evenly across them. Do NOT mention small towns or rural areas — only "
        f"these metros. Weave these services/keywords in naturally across the set for SEO: "
        f"{', '.join(kws)}. Each post: under 500 characters, a strong specific first line, "
        f"one practical check and a low-pressure next step. No links, unsupported statistics, "
        f"client anecdotes, invented proof, guarantees or rankings. Keep the tone "
        f"consistent across all posts so they read like one brand. Separate every post with "
        f"a line containing only %%% and output nothing else.")
    try:
        text = ai.complete(system, prompt, smart=False, max_tokens=1800)
    except ai.AIError:
        return generate_drafts(count, cities=metros, keywords=kws, biz=biz, cta_url=cta_url, start=start)
    parts = list(dict.fromkeys(p.strip() for p in (text or "").split("%%%") if usable_draft(p)))[:count]
    drafts = [{"body": (p + (f"\n\n👉 {cta_url}" if cta_url else "")),
               "link": (cta_url or None)} for p in parts]
    if len(drafts) < count:   # top up if Claude returned fewer than asked
        drafts += generate_drafts(count - len(drafts), cities=metros, keywords=kws, biz=biz,
                                  cta_url=cta_url, start=start + len(drafts))
    return drafts


def generate_drafts(count: int, *, city: str = "", cities: list[str] | None = None,
                    keywords: list[str] | None = None, biz: str = "BVTech",
                    cta_url: str = "", start: int = 0) -> list[dict]:
    """Return `count` varied, SEO-woven post drafts as {body, link}. Deterministic:
    rotates templates + keywords + target metros by index (offset by `start`)."""
    count = max(1, min(count, 52))
    metros = _cities_list(cities, city)
    kws = [k.strip() for k in (keywords or []) if k.strip()] or _DEFAULT_KEYWORDS
    biz = (biz or "BVTech").strip()
    out = []
    for i in range(start, start + count):
        tmpl = _TEMPLATES[i % len(_TEMPLATES)]
        kw = kws[i % len(kws)]
        metro = metros[i % len(metros)]
        body = tmpl.format(city=metro, kw=kw, biz=biz)
        if cta_url:
            body = f"{body}\n\n👉 {cta_url}"
        out.append({"body": body, "link": (cta_url or None)})
    return out
