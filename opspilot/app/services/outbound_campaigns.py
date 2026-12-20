"""Three business campaigns and one non-deliverable civic preview.

Keep the historical court_support key for old activity records and suppression.
The owner reviews a separate organization directory in civic_observers.py.
Only the three business campaigns receive a share of the outbound budget.
"""
from __future__ import annotations

from dataclasses import dataclass

from .civic_observers import SUBJECT, BODY


@dataclass(frozen=True)
class Campaign:
    key: str
    label: str
    audience: str                 # "business" | "review_only"
    sequence: list               # [{subject, body}, ...] — {first}/{company}/{opener} filled
    opener_system: str            # Groq system prompt for the ONE researched opener ("" = none)
    opener_facts: str             # how to describe the lead to the model
    weight: int = 2               # share of the daily global cap
    enabled_default: bool = True
    tag: str = ""                 # lead tag marking membership (default campaign:<key>)

    @property
    def lead_tag(self) -> str:
        return self.tag or f"campaign:{self.key}"


# --------------------------------------------------------------------------- #
# Keep this preview out of automated budgets, personalization and follow-ups.
# --------------------------------------------------------------------------- #
_COURT = Campaign(
    key="court_support",
    label="Public trial observation (review only)",
    audience="review_only",
    weight=0,
    enabled_default=False,
    opener_system="",
    opener_facts="",
    sequence=[{"subject": SUBJECT, "body": BODY}],
)

# --------------------------------------------------------------------------- #
# 2) BVTECH ACQUISITION — the core client pitch (researched, benefit-led).
# --------------------------------------------------------------------------- #
_ACQ = Campaign(
    key="bvtech_acq",
    label="BVTech — Client Acquisition",
    audience="business",
    weight=3,
    opener_system=(
        "You write exactly ONE short opening sentence for a polite cold email "
        "from Jordan, founder of BVTech (a Texas IT/MSP company that does managed "
        "IT, cybersecurity, security cameras, VoIP phones, structured cabling and "
        "data backup), to a local business. Use the facts given — be specific, "
        "warm, professional. No flattery overload, no exclamation marks, no "
        "links, no emoji, 25 words max, plain text, no quotes. Never mention El "
        "Campo."),
    opener_facts=(
        "Business: {company}{market_clause}{industry_clause}. One specific, warm "
        "sentence a founder would open with."),
    sequence=[
        {
            "subject": "{company} — happy with your IT provider?",
            "body": (
                "Hi {first},\n\n"
                "{opener}"
                "I run BVTech, a Texas IT support company. One question that helps "
                "when reviewing a provider is when they last restored a file from backup. "
                "Ask them to show you the restored copy and how long recovery took. "
                "A successful backup report alone can't tell you that.\n\n"
                "If a second opinion would help {company}, I can walk through a "
                "15-minute backup review. Reply here or visit https://bvtech.org/book.\n\n"
                "— Jordan Polasek, BVTech LLC"
            ),
        },
        {
            "subject": "re: {company}'s IT — one quick idea",
            "body": (
                "Hi {first},\n\n"
                "{value_para}\n\n"
                "That's the kind of thing we handle for Texas businesses every "
                "day — flat monthly pricing, faster response, real backup and "
                "security. Often for less than you're paying now.\n\n"
                "Free 15-minute review of {company}, no strings: bvtech.org/book\n\n"
                "— Jordan, BVTech LLC"
            ),
        },
        {
            "subject": "last note, {first}",
            "body": (
                "Hi {first},\n\n"
                "Last note — I won't crowd your inbox.\n\n"
                "If {company}'s tech is handled, glad to hear it. If it ever "
                "isn't — an outage, a breach scare, a provider who stopped "
                "answering — we're local, we pick up the phone, and we've done "
                "this since 2013.\n\n"
                "Any 15-minute slot, whenever it helps: bvtech.org/book\n\n"
                "— Jordan Polasek, BVTech LLC"
            ),
        },
    ],
)

# --------------------------------------------------------------------------- #
# 3) FREE TOOLS — pure value, led by the free PDF e-signer.
# --------------------------------------------------------------------------- #
_TOOLS = Campaign(
    key="bvtech_tools",
    label="BVTech — Free Tools",
    audience="business",
    weight=2,
    opener_system=(
        "You write exactly ONE short, friendly opening sentence for a no-pitch "
        "email from Jordan at BVTech to a local business, letting them know about "
        "free online tools. Use the facts given, be warm and specific. No "
        "exclamation marks, no links, no emoji, 22 words max, plain text, no "
        "quotes. Never mention El Campo."),
    opener_facts=(
        "Business: {company}{market_clause}{industry_clause}. One warm sentence "
        "that leads into 'we built some free tools you might find handy.'"),
    sequence=[
        {
            "subject": "Free tools for {company} (no signup, no catch)",
            "body": (
                "Hi {first},\n\n"
                "{opener}"
                "We build free, no-signup tools at BVTech and thought {company} "
                "might get use out of them. The one people love most: a free PDF "
                "e-signer — sign and send documents in your browser, nothing to "
                "install, nothing uploaded to us.\n\n"
                "There's also an invoice generator, a password checker, a QR "
                "maker and more — all free: bvtech.org/tools\n\n"
                "No pitch. If they save you ten minutes, that's the whole point.\n\n"
                "— Jordan Polasek, BVTech LLC"
            ),
        },
        {
            "subject": "re: the free PDF signer",
            "body": (
                "Hi {first},\n\n"
                "Quick follow-up in case it's useful: the free PDF e-signer at "
                "bvtech.org/tools/sign-pdf handles signatures, dates and initials "
                "right in your browser — great for contracts, W-9s and approvals "
                "without paying for a subscription.\n\n"
                "Free, no account. And if you ever want a hand with IT or "
                "security, we're local and happy to help.\n\n"
                "— Jordan, BVTech LLC"
            ),
        },
    ],
)

# --------------------------------------------------------------------------- #
# 4) ACADEMY — free, self-paced cybersecurity training for a business's team.
# --------------------------------------------------------------------------- #
_ACADEMY = Campaign(
    key="bvtech_academy",
    label="BVTech — Free Academy",
    audience="business",
    weight=2,
    opener_system=(
        "You write exactly ONE short, friendly opening sentence for an email from "
        "Jordan at BVTech to a local business about free cybersecurity training "
        "for their team. Use the facts given, be warm and specific. No "
        "exclamation marks, no links, no emoji, 22 words max, plain text, no "
        "quotes. Never mention El Campo."),
    opener_facts=(
        "Business: {company}{market_clause}{industry_clause}. One warm sentence "
        "leading into 'free security training your team can actually use.'"),
    sequence=[
        {
            "subject": "Free cyber training for the {company} team",
            "body": (
                "Hi {first},\n\n"
                "{opener}"
                "Most breaches at small businesses start with one employee "
                "clicking the wrong thing. We built a free, self-paced "
                "cybersecurity academy — real lessons, hands-on labs, no signup "
                "wall — so your team can spot phishing and bad links before they "
                "cost you.\n\n"
                "Free for anyone at {company}: bvtech.org/academy\n\n"
                "No pitch — just a safer team. If you ever want managed security "
                "on top of it, we're local and happy to talk.\n\n"
                "— Jordan Polasek, BVTech LLC"
            ),
        },
    ],
)


CAMPAIGNS: dict[str, Campaign] = {c.key: c for c in (_COURT, _ACQ, _TOOLS, _ACADEMY)}

# Business campaigns share the Texas-business pool (assigned round-robin so a
# business gets exactly one of them).
BUSINESS_CAMPAIGN_KEYS = [c.key for c in (_ACQ, _TOOLS, _ACADEMY)]

# Legacy tags are for excluding previously collected contacts from sales.
# These compatibility names must never supply new search queries.
FAITH_TAG_SET = frozenset({"church", "charity or nonprofit", "community center"})
FAITH_QUERIES: list[str] = []
FAITH_SELECTORS: dict[str, list[str]] = {}
