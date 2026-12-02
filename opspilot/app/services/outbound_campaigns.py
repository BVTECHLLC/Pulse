"""v1.174 — Multi-campaign outbound.

The engine (outbound.py) used to run ONE campaign (BVTech client acquisition).
This registry turns it into four parallel campaigns that share one M365 mailbox
and ONE global warm-up cap (so the mailbox is never over-driven and banned),
each with its own audience, its own tight message sequence, its own researched
opener, and its own de-dup. A global cross-campaign cooldown means one person is
never hit by two campaigns at once.

Campaigns
---------
* court_support — community/character support ahead of a legal matter. Audience:
  faith & community organizations. HARD RULE: these emails NEVER contain any
  detail of the case — only an honest, dignified ask for support. One-click opt
  out on every message, same as all the others.
* bvtech_acq    — the core client pitch (managed IT, cybersecurity, cameras,
  VoIP, cabling, backup) to Texas business owners, benefit-led and researched.
* bvtech_tools  — "these free tools exist, no signup" to Texas businesses — led
  by the free PDF e-signer. Pure value, soft intro to BVTech.
* bvtech_academy— the free, self-paced cybersecurity training for a business's
  team. Pure value, soft intro to BVTech.

Design notes
------------
* Copy is short on purpose. Cold email that reads like one human wrote it to one
  person gets replies; a wall of features gets deleted. {opener} is one
  researched sentence; the rest is skimmable and benefit-led with ONE CTA.
* The three business campaigns share the Texas-business pool and are assigned
  round-robin at lead creation, so a given business gets exactly ONE of them —
  not three pitches. The court campaign has its own faith/community pool.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Campaign:
    key: str
    label: str
    audience: str                 # "business" | "faith_community"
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
# 1) COURT SUPPORT — faith & community organizations.
#    HARD RULE: no case details, ever. Honest, brief, dignified. One ask.
# --------------------------------------------------------------------------- #
_COURT = Campaign(
    key="court_support",
    label="Community Support",
    audience="faith_community",
    weight=3,
    opener_system=(
        "You write ONE short, warm, respectful opening sentence for a sincere "
        "personal email from Jordan Polasek, a Texas small-business owner, to a "
        "church or community organization he is asking for support. Acknowledge "
        "the organization and the community it serves, using the facts given. "
        "No flattery overload, no exclamation marks, no links, no emoji, 25 words "
        "max, plain text, no quotes. Do NOT mention lawsuits, charges, courts or "
        "any legal detail — only that he values this community."),
    opener_facts=(
        "Organization: {company}{market_clause}. Write one genuine sentence that "
        "honors the community they serve. No legal references of any kind."),
    sequence=[
        {
            "subject": "A respectful request from a local business owner",
            "body": (
                "Hello,\n\n"
                "{opener}"
                "My name is Jordan Polasek. I'm a Texas small-business owner, and "
                "I'm facing a serious and difficult season in my life. I'm "
                "reaching out — humbly — to people and communities of good faith "
                "who believe in second chances and in standing by their neighbors.\n\n"
                "I'm not asking for money. I'm looking for people willing to know "
                "my character and, if they're comfortable, to offer a word of "
                "support. If that's something you or someone in your community "
                "would be open to, I would be grateful for a brief conversation.\n\n"
                "Thank you for the work you do for others. It matters.\n\n"
                "— Jordan Polasek"
            ),
        },
        {
            "subject": "Following up — with gratitude",
            "body": (
                "Hello,\n\n"
                "I wrote a short while ago and know inboxes are full, so this is "
                "my last note — I won't crowd yours.\n\n"
                "If anyone in your community would be open to learning about my "
                "situation and offering support or guidance, I'd welcome a short "
                "call or reply whenever it's convenient. If not, I completely "
                "understand, and I'm thankful for your time either way.\n\n"
                "With respect,\n"
                "— Jordan Polasek"
            ),
        },
    ],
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
                "Quick question — are you happy with your current IT provider? "
                "Fast support, real security, a fair bill?\n\n"
                "We're BVTech — local since 2013. Managed IT, cybersecurity, "
                "cameras, phones, cabling and backup, under one roof. Most Texas "
                "businesses we take on were paying more for slower service than "
                "they realized.\n\n"
                "Worth a free 15-minute look at {company}? bvtech.org/book\n\n"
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
# business gets exactly one of them). The court campaign has its own audience.
BUSINESS_CAMPAIGN_KEYS = [c.key for c in (_ACQ, _TOOLS, _ACADEMY)]

# The faith/community audience (court_support). These OSM query keys are added to
# prospecting.OSM_SELECTORS; prospecting.run tags each scraped lead with the query
# string, which is how _assigned_campaign routes it to court_support. Kept OUT of
# the business INDUSTRIES so the business scraper never pulls churches.
FAITH_QUERIES: list[str] = ["church", "charity or nonprofit", "community center"]
FAITH_SELECTORS: dict[str, list[str]] = {
    "church": ['["amenity"="place_of_worship"]'],
    "charity or nonprofit": ['["office"="charity"]', '["office"="association"]',
                             '["office"="ngo"]'],
    "community center": ['["amenity"="community_centre"]', '["amenity"="social_facility"]'],
}
FAITH_TAG_SET: set = {q.lower() for q in FAITH_QUERIES}
