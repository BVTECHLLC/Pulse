"""v0.45 Campaigns — outreach to CRM contacts over email (M365) and SMS (Dialpad).

Compliance is built in, not bolted on:
  * Email respects ``do_not_contact`` (CAN-SPAM) and appends an opt-out footer.
  * SMS only goes to contacts with ``sms_opt_in`` (TCPA express consent).
Every send is logged to the contact's CRM timeline. ``dry_run`` previews without
sending. The actual transport (``send_fn``) is injected, so the selection /
personalization / compliance / logging path is unit-testable with no network.
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from ..models import CrmContact
from . import crm, outreach_guard, suppression


import re as _re

# v1.86: business-name tokens. A cold lead is very often a generic address
# (info@, contact@) whose "name" is actually the COMPANY (e.g. "Law Office of…",
# "Amani Desravines LLC CPAs"). Greeting those "Hi Law," / "Hi Amani," reads like
# a bot — so when the name looks like a company (or just equals the company), the
# greeting falls back to a clean "Hi there,". Real person names still get a first name.
_COMPANY_TOKENS = _re.compile(
    r"\b(LLC|L\.L\.C|INC|PLLC|P\.?C|LLP|LP|CORP|CO|GROUP|ASSOCIATES|ASSOC|OFFICE|"
    r"OFFICES|FIRM|CLINIC|DENTAL|DENTISTRY|ORTHODONTICS|LAW|CPA|CPAS|ATTORNEY|"
    r"COUNSELOR|PRACTICE|SERVICES|INSURANCE|MEDICAL|HEALTH|HEALTHCARE|WEALTH|"
    r"FINANCIAL|TAX|AGENCY|SOLUTIONS|SYSTEMS|CENTER|CLINICS|CARE|BANK|REALTY|"
    r"PROPERTIES|CONSTRUCTION|ENGINEERING|ARCHITECTURE|MANUFACTURING)\b", _re.I)


# Honorifics: a lead whose "name" starts with a title ("Dr. Lee", "Mr. Smith")
# must NOT be greeted "Hi Dr.," — address them formally as "Dr. Lee" instead.
_HONORIFICS = {"dr", "mr", "mrs", "ms", "mx", "prof", "rev", "fr",
               "sir", "dame", "hon", "capt", "col", "sgt", "lt", "atty"}


def _greeting_first(c: CrmContact) -> str:
    """First name for a greeting, or '' (→ 'there') when the name is really a
    company. Keeps cold-open greetings human instead of 'Hi Law,' or 'Hi Dr.,'."""
    n = (c.name or "").strip()
    if not n:
        return ""
    if (c.company and n.lower() == (c.company or "").strip().lower()) \
            or len(n.split()) > 3 or _COMPANY_TOKENS.search(n):
        return ""
    parts = n.split()
    # Leading honorific -> address formally with the surname ("Dr. Lee"), never
    # the bare title. A title with no following name falls back to "there".
    if parts[0].rstrip(".").lower() in _HONORIFICS:
        if len(parts) >= 2:
            title = parts[0] if parts[0].endswith(".") else parts[0] + "."
            return f"{title} {parts[-1]}"
        return ""
    return parts[0]


def personalize(template: str, c: CrmContact) -> str:
    """Fill {name}/{first}/{company} placeholders from a contact."""
    first = _greeting_first(c)
    return (template or "").replace("{name}", c.name or "there") \
                           .replace("{first}", first or "there") \
                           .replace("{company}", c.company or "your team")


def email_footer(sender: str) -> str:
    return ("\n\n—\nYou received this because we believe managed IT may help your "
            "business. Reply STOP or let us know to opt out and we won't contact "
            f"you again.\nSent by {sender}.")


def select_contacts(db: Session, *, ids: list[int] | None, status: str | None,
                    market: str | None, channel: str) -> list[CrmContact]:
    """Resolve the audience and apply per-channel compliance filters."""
    q = db.query(CrmContact)
    if ids is not None:
        q = q.filter(CrmContact.id.in_(ids))
    if status:
        q = q.filter(CrmContact.status == status)
    if market:
        q = q.filter(CrmContact.market == market)
    rows = q.all()
    if channel == "email":
        blocked = outreach_guard.holds(db)
        chosen = []
        for c in rows:
            if getattr(c,"source","") == "houston_it_202701" or "campaign:houston_partner" in (c.tags or []):
                continue
            addr = suppression.normalize(c.email)
            if addr and outreach_guard.fingerprint(addr) not in blocked and not c.do_not_contact:
                chosen.append(c)
                blocked.add(outreach_guard.fingerprint(addr))
        return chosen
    if channel == "sms":
        return [c for c in rows if c.phone and c.sms_opt_in and not c.do_not_contact]
    return rows


def run_email(db: Session, send_fn, contacts: list[CrmContact], subject: str,
              body: str, sender: str, *, dry_run: bool = False,
              user_id: int | None = None) -> dict:
    """send_fn(to: str, subject: str, body: str) -> None. Logs + returns counts."""
    sent, failed, errors = 0, 0, []
    from . import outbound
    cfg = outbound.get_config(db)
    for c in contacts:
        msg = personalize(body, c) + outbound.compliant_footer(sender, cfg["physical_address"], c.email)
        subj = personalize(subject, c)
        if dry_run:
            continue
        try:
            from datetime import datetime, timezone
            if (not cfg["physical_address"] or not cfg["enabled"]
                    or outbound._env_mode() in ("off", "test")
                    or not outbound.during_business_hours(datetime.now(timezone.utc))):
                raise RuntimeError("Sending paused, outside business hours or missing postal address.")
            from . import deliverability
            if not deliverability.is_sendable(c.email)[0]:
                raise RuntimeError("Mail routing could not be verified.")
            outreach_guard.reserve(db, c.email, sender=sender)
            send_fn(c.email, subj, msg)
        except Exception as e:  # noqa: BLE001
            failed += 1
            errors.append({"contact_id": c.id, "error": str(e)[:160]})
            continue
        sent += 1
        crm.log_activity(db, c, "email", subject=subj, body=msg[:1000],
                         direction="outbound", user_id=user_id, meta={"campaign":"manual"}, commit=False)
    if not dry_run:
        db.commit()
    return {"audience": len(contacts), "sent": sent, "failed": failed,
            "dry_run": dry_run, "errors": errors[:10]}


def run_sms(db: Session, send_fn, contacts: list[CrmContact], text: str, *,
            dry_run: bool = False, user_id: int | None = None) -> dict:
    """send_fn(to: str, text: str) -> None. Logs + returns counts."""
    sent, failed, errors = 0, 0, []
    for c in contacts:
        msg = personalize(text, c)
        if dry_run:
            continue
        try:
            send_fn(c.phone, msg)
        except Exception as e:  # noqa: BLE001
            failed += 1
            errors.append({"contact_id": c.id, "error": str(e)[:160]})
            continue
        sent += 1
        crm.log_activity(db, c, "sms", subject="SMS", body=msg[:500],
                         direction="outbound", user_id=user_id, commit=False)
    if not dry_run:
        db.commit()
    return {"audience": len(contacts), "sent": sent, "failed": failed,
            "dry_run": dry_run, "errors": errors[:10]}
