"""Business campaigns, a one-time partner program and one non-deliverable civic preview.

Keep the historical court_support key for old activity records and suppression.
The owner reviews a separate organization directory in civic_observers.py.
Houston partners never enter the general client acquisition sequences.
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
            "subject": "A backup recovery check for {company}",
            "body": (
                "Hi {first},\n\n"
                "{opener}"
                "I’m Jordan, owner of BVTech LLC in Texas. We help small teams with "
                "IT support, Microsoft 365 and backups.\n\n"
                "When did someone last open a file restored from backup and time the recovery? "
                "That quick check can tell you more than a green status report.\n\n"
                "Would a 15-minute walkthrough be useful for {company}? "
                "Reply here and I’ll send a short checklist first.\n\n"
                "— Jordan Polasek, BVTech LLC"
            ),
        },
        {
            "subject": "{company}'s IT — one quick idea",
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
            "subject": "How to add a signature to a PDF",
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
                "Here’s a short exercise for your next staff meeting. If a familiar vendor "
                "emails new bank details, which number would your team use to check the change? "
                "Use a trusted number already on file and confirm it before sending a payment.\n\n"
                "I built BVTech Academy to help teams practice decisions like this. "
                "You can explore the free lessons at https://academy.bvtech.org/.\n\n"
                "— Jordan Polasek, BVTech LLC"
            ),
        },
    ],
)


_PARTNER = Campaign(
    key="houston_partner", label="Houston IT partners", audience="business",
    sequence=[{"subject":"An extra pair of hands in Houston","body":"One local overflow introduction."}],
    opener_system="", opener_facts="", weight=3,
)
CAMPAIGNS: dict[str, Campaign] = {c.key: c for c in (_COURT, _ACQ, _TOOLS, _ACADEMY, _PARTNER)}

# Business campaigns share the Texas-business pool (assigned round-robin so a
# business gets exactly one of them).
BUSINESS_CAMPAIGN_KEYS = [c.key for c in (_ACQ, _TOOLS, _ACADEMY)]

# Legacy tags are for excluding previously collected contacts from sales.
# These compatibility names must never supply new search queries.
FAITH_TAG_SET = frozenset({"church", "charity or nonprofit", "community center"})
FAITH_QUERIES: list[str] = []
FAITH_SELECTORS: dict[str, list[str]] = {}
