"""Offline inbound policy. Never grants a transport bypass or sends a message."""
from __future__ import annotations

import re
from collections import Counter

_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
_LOCAL = re.compile(r"[a-z0-9.!#$%&'*+=?^_`{|}~-]{1,64}")
_PITCH = re.compile(
    r"\b(?:guest post|back ?links?|link building|rank your (?:web)?site|"
    r"first page of google|seo (?:audit|services|proposal|expert)|"
    r"web design (?:proposal|services)|(?:verified|targeted|qualified) (?:leads|list)|"
    r"buy (?:our )?(?:data|list)|increase your (?:traffic|sales|leads)|"
    r"pre[- ]?approved (?:loan|funding)|double your (?:money|investment)|"
    r"(?:we|our team) (?:sell|install)(?: and monitor)? security cameras|business (?:cash advance|funding offer)|"
    r"guaranteed returns|unclaimed (?:money|funds))\b", re.I)
_BULK = {"newsletter", "newsletters", "marketing", "campaigns", "promotions",
         "promo", "offers", "mailings", "salesblast"}
_RISK = re.compile(r"\b(?:dmarc|compauth)\s*=\s*(?:fail|permerror)\b", re.I)
_SCL = re.compile(r"(?:^|;)\s*SCL:([5-9])(?:;|$)", re.I)


def domain(value):
    name = value.strip().lower().removesuffix(".")
    labels = name.split(".")
    if len(name) > 253 or len(labels) < 2 or not all(_LABEL.fullmatch(x) for x in labels) or labels[-1].isdigit():
        raise ValueError("Use a complete ASCII DNS domain, without wildcards.")
    return name


def address(value):
    local, sep, dom = value.strip().lower().partition("@")
    if (not sep or not _LOCAL.fullmatch(local) or local.startswith(".") or local.endswith(".")
            or ".." in local or len(value) > 254 or dom != dom.strip()):
        raise ValueError("Enter a single complete email address.")
    return local + "@" + domain(dom)


def target(value):
    return address(value) if "@" in value else domain(value)


def identity(m):
    return ((m.get("from") or {}).get("emailAddress") or {}).get("address") or ""


def headers(m):
    result = {}
    for h in m.get("internetMessageHeaders") or ():
        result.setdefault(str(h.get("name", "")).lower(), []).append(str(h.get("value", ""))[:4096])
    return result


def auth(m, dom):
    """Positive classification requires an aligned stamp. Negative signals win.
    Secondary sorting only. Exchange remains the security boundary.
    """
    h = headers(m)
    results = h.get("authentication-results", [])
    if any(_RISK.search(s) for s in results) or any(
            _SCL.search(s) for s in h.get("x-forefront-antispam-report", [])):
        return "risk"
    if len(results) == 1 and re.search(
            r"\bdmarc\s*=\s*pass\b[^;]*?\bheader\.from\s*=\s*" +
            re.escape(dom) + r"\.?(?=[;\s]|$)", results[0], re.I):
        return "aligned"
    return "unknown"


def decide(m, config):
    """Return disposition and explanation. Addresses outrank domains only for holds."""
    try:
        sender = address(identity(m))
    except ValueError:
        return "hold", "Missing or malformed From"
    local, dom = sender.split("@")
    rules = config["rules"]
    matches = [rules.get(sender)]
    parts = dom.split(".")
    matches.extend(rules.get(".".join(parts[i:])) for i in range(len(parts)-1))
    if "block" in matches:
        return "block", "Explicit block"
    stamp = auth(m, dom)
    if stamp == "risk":
        return "hold", "Authentication failure or high spam score"
    if matches[0] == "hold":
        return "hold", "Address held"
    if config.get("gov", True) and dom.endswith(".gov") and matches[0] != "allow":
        return "hold", "Government review"
    if "hold" in matches and matches[0] != "allow":
        return "hold", "Domain held"
    # Domain allows are exact-domain only, never an implicit wildcard.
    allowed = "allow" in matches[:2] or sender in config.get("replies", [])
    text = (m.get("subject") or "")[:300] + " " + (m.get("bodyPreview") or "")[:800]
    if _PITCH.search(text) or local.split("+")[0] in _BULK:
        return ("hold", "Pitch from a contact") if allowed else ("block", "Likely solicitation")
    if sender in config.get("relays", []):
        return "hold", "Public website submission"
    if allowed:
        internal = headers(m).get("x-ms-exchange-organization-authas", [])
        if (sender == config.get("self") and len(internal) == 1
                and internal[0].strip().lower() == "internal"):
            return "keep", "Authenticated mailbox notification"
        if stamp != "aligned":
            return "hold", "Contact lacks clear DMARC alignment"
        return "keep", "Approved contact" if "allow" in matches[:2] else "Prior direct reply"
    if config.get("strict", True):
        return "hold", "Sender not yet approved"
    return "keep", "Standard policy"


def replies(messages, mailbox):
    """Only an actual single-recipient human-looking reply can seed trust.
    No Bcc, Cc, campaigns, newsletters, auto-replies, bulk or government.
    """
    candidates = Counter()
    for m in messages:
        h = headers(m)
        if not h.get("in-reply-to") or not re.match(r"^\s*re\s*:", m.get("subject") or "", re.I):
            continue
        if any(k in h for k in ("auto-submitted", "precedence", "list-id", "list-unsubscribe",
                                "x-auto-response-suppress", "x-campaign-id")):
            continue
        if m.get("isDraft") or m.get("ccRecipients") or m.get("bccRecipients"):
            continue
        to = m.get("toRecipients") or []
        if len(to) != 1 or identity(m).lower() != mailbox:
            continue
        try:
            recipient = address(to[0]["emailAddress"]["address"])
        except (KeyError, ValueError, TypeError):
            continue
        if recipient.endswith(".gov") or recipient == mailbox:
            continue
        candidates[recipient] += 1
    return candidates
