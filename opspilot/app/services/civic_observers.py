"""Read-only civic invitation preview. No outbound, CRM or research hooks.

Use an enabled platform IntegrationConnection with provider civic_observers.
Use secure_config's private_directory field for an encrypted JSON list. A
reviewer must check the organization's own contact page, its independence
from the proceeding, and a current invitation opt-in. Public listing alone
is insufficient. Store only the receipt ID, never correspondence or a case
record. Removing a row or setting opted_in to false withdraws it. The list
starts empty. No entry authorizes delivery.
"""
from __future__ import annotations

from datetime import date
import json
import re
from urllib.parse import urlsplit


SUBJECT = "Invitation to observe a public trial"
BODY = (
    "Hello,\n\n"
    "Would your organization be interested in observing a public trial? "
    "Attendance is voluntary. We invite you to observe quietly and independently, "
    "follow posted courtroom rules and take no part in the proceedings. "
    "Please do not contact jurors, parties, witnesses, the court or its staff.\n\n"
    "If you would like a link to the public schedule, please reply. "
    "No response is needed to decline. To opt out of future invitations, reply STOP.\n\n"
    "Thank you for considering this invitation."
)

PROVIDER = "civic_observers"
FIELD = "private_directory"
# Strict organizational aliases only. Personal names, lists of members and
# individual records have no place in this review queue.
_ROLES = {"contact", "office", "info", "hello", "outreach", "inquiries", "enquiries",
          "observers", "programs", "community", "volunteer", "volunteers", "courtwatch"}
_FIELDS = {"organization", "email", "source_url", "consent_ref", "consent_date",
           "opted_in", "independent_organization", "public_channel_verified", "scope"}
_DOMAIN = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}")
_EXCLUDED = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com",
             "proton.me", "protonmail.com", "aol.com", "live.com", "mail.com"}


_ORG = re.compile(
    r"\b(association|coalition|project|watch|monitor|initiative|network|league|society|"
    r"alliance|observers?|advocates|civic|council|public|justice|university|foundation|"
    r"cent(?:er|re)|institute|community|volunteers|committee|club|group|nonprofit|"
    r"journal|press|news|courtwatch)\b", re.I)
_RESTRICTED = re.compile(
    r"\b(case|docket|district court|county court|attorneys?|law firm|jurors?|jury|"
    r"witness(?:es)?|plaintiff|defendant|prosecutor|verdict|guilt|charges?|trial)\b", re.I)


def _review_row(row, today):
    if not isinstance(row, dict) or row.keys() != _FIELDS:
        return None
    if row["scope"] != "public_trial_observation" or not all(
        row[k] is True for k in ("opted_in", "independent_organization", "public_channel_verified")
    ):
        return None
    names = ("organization", "email", "source_url", "consent_ref", "consent_date")
    if not all(isinstance(row[k], str) and row[k] == row[k].strip() and
               row[k].isprintable() for k in names):
        return None
    org, email, url, ref, when = (row[k] for k in names)
    if not (2 <= len(org) <= 120) or any(c in org for c in "<>@{}"):
        return None
    if not _ORG.search(org) or _RESTRICTED.search(org) or re.search(r"[#:/]|\d{4,}", org):
        return None
    if (not re.fullmatch(r"[A-Za-z0-9_-]{4,64}", ref)
            or re.match(r"(case|docket|trial|charge|witness|juror)", ref, re.I)):
        return None
    try:
        consent = date.fromisoformat(when)
        source = urlsplit(url)
    except ValueError:
        return None
    if consent.isoformat() != when or consent > today:
        return None
    local, _, domain = email.lower().partition("@")
    if (local not in _ROLES or len(domain) > 253 or not _DOMAIN.fullmatch(domain)
            or domain in _EXCLUDED or domain.endswith((".gov", ".mil", ".int", ".state.us"))
            or any(label in {"court", "courts", "judiciary"} for label in domain.split("."))):
        return None
    # An explicit, verified contact page at the organization's own domain.
    # Never follow links. Reject credentials, queries, fragments and other hosts.
    if (source.scheme != "https" or source.netloc.lower() not in {domain, "www." + domain}
            or not re.fullmatch(r"/[A-Za-z0-9_/.-]{0,190}", source.path)
            or ".." in source.path or "?" in url or "#" in url
            or _RESTRICTED.search(source.path) or re.search(r"\d{4,}", source.path)):
        return None
    return {"organization": org, "email": email.lower(), "source_url": url,
            "consent_date": when, "consent_ref": ref,
            "reason": "Public organization mailbox with a recorded opt-in for observation invitations."}


class DirectoryError(ValueError):
    """Operator-safe validation message, never containing submitted values."""


def _records(conn):
    from . import secure_config

    if not conn:
        return []
    stored = (conn.config or {}).get(FIELD)
    if not stored:
        return []
    if not isinstance(stored, str) or not stored.startswith("enc::"):
        raise DirectoryError("Directory storage needs review.")
    rows = json.loads(secure_config.get_secret(conn.config, FIELD))
    if not isinstance(rows, list) or len(rows) > 250:
        raise DirectoryError("Directory storage needs review.")
    return rows


def _address(row):
    value = row.get("email") if isinstance(row, dict) else None
    return value.strip().lower() if isinstance(value, str) else ""


def _change(db, *, entry=None, revoke=None):
    from . import secure_config, suppression
    from ..models import IntegrationConnection

    # Serialize concurrent edits to an existing encrypted directory.
    conn = (db.query(IntegrationConnection)
            .filter(IntegrationConnection.provider == PROVIDER,
                    IntegrationConnection.client_id.is_(None))
            .order_by(IntegrationConnection.id.asc()).with_for_update().first())
    rows = _records(conn)
    if revoke is not None:
        key = revoke.strip().lower()
        kept = [row for row in rows if _address(row) != key]
        if not key or len(kept) == len(rows):
            raise DirectoryError("No matching permission was found.")
        rows = kept
    else:
        if conn and not conn.enabled:
            raise DirectoryError("The observer directory is disabled.")
        item = _review_row(entry, date.today())
        if not item:
            raise DirectoryError("Check the organization, public role inbox, contact page and opt-in evidence.")
        key = item["email"]
        if suppression.is_suppressed(db, key):
            raise DirectoryError("This address has opted out.")
        if len(rows) >= 250:
            raise DirectoryError("The directory has reached its review limit.")
        if any(_address(row) == key or (isinstance(row, dict) and
               row.get("consent_ref") == entry["consent_ref"]) for row in rows):
            raise DirectoryError("That mailbox or receipt is already recorded.")
        rows.append(dict(entry, email=key))
    secure_config.upsert_platform(db, PROVIDER, "Civic observers", "System",
                                  {FIELD: json.dumps(rows)})
    return review_directory(db)


def add_permission(db, entry):
    return _change(db, entry=entry)


def revoke_permission(db, email):
    return _change(db, revoke=email)


def review_directory(db):
    """Return preview data only. Require owner authorization at the route."""
    result = {"review_only": True, "subject": SUBJECT, "body": BODY, "status": "empty",
              "organizations": [], "excluded_count": 0}
    try:
        from . import secure_config, suppression

        conn = secure_config.get_platform(db, PROVIDER)
        if not conn or not conn.enabled:
            return result
        rows = _records(conn)
        # A withdrawal or conflicting receipt takes precedence over any other
        # record for that address. Do not echo rejected data into the API.
        counts = {}
        for row in rows:
            email = row.get("email") if isinstance(row, dict) else None
            if isinstance(email, str):
                key = email.strip().lower()
                counts[key] = counts.get(key, 0) + 1
        reviewed = []
        today = date.today()
        for raw in rows:
            item = _review_row(raw, today)
            if not item or counts.get(item["email"]) != 1:
                continue
            if suppression.is_suppressed(db, item["email"]):
                continue
            reviewed.append(item)
    except Exception:
        # Fail closed without logging opt-in evidence or partially reviewed rows.
        return dict(result, status="unavailable")
    return dict(result, organizations=reviewed, excluded_count=len(rows)-len(reviewed),
                status="ready" if reviewed else "empty")
