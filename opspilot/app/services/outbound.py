"""Reviewed business outreach and one-time responses to verified invitations.
Prior contact, opt-outs, restricted senders and incomplete mailbox scans block dispatch.
Legacy sequence steps remain readable for past CRM activity.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from ..models import CrmActivity, CrmContact
from . import business_intake, campaigns, crm, secure_config, outreach_guard

PROVIDER = "outbound_campaign"
CAMPAIGN = "bvtech_acq"          # tags every send's CRM activity meta
_CENTRAL = ZoneInfo("America/Chicago")
GAP_DAYS = 3                     # days between touches in a sequence
# Statuses that must never receive cold outreach.
SUPPRESSED_STATUS = {"customer", "client", "won", "closed", "disqualified",
                     "unsubscribed", "bounced", "do_not_contact", "invalid", "review", "contacted",
                     # v1.58: a lead who REPLIED leaves the sequence instantly —
                     # the conversation is human now, not automated.
                     "replied"}

# Warm-up ramp defaults (days -> daily ceiling). Gentle start protects a cold
# domain; +15/day reaches an "aggressive" target inside ~2 weeks.
RAMP_START = 20
RAMP_STEP = 15


def warmup_cap(day_index: int, target: int, *, start: int = RAMP_START,
               step: int = RAMP_STEP) -> int:
    """Today's max sends. day 0 = start; climbs by `step`/day; capped at target.
    Pure + deterministic so the ramp is trivially testable."""
    if day_index < 0:
        day_index = 0
    return max(0, min(int(target), int(start) + int(step) * int(day_index)))


from .outbound_campaigns import CAMPAIGNS as _REGISTRY
_SEQUENCE = _REGISTRY[CAMPAIGN].sequence

# Touch 2's default value paragraph — used whenever the personalized domain
# snapshot (v1.59) has nothing concrete to report for this lead.
_VALUE_DEFAULT = (
    "Following up with something useful either way: the single cheapest "
    "security win for a small business is turning on multi-factor "
    "authentication everywhere — email, banking, remote access. It stops "
    "the vast majority of account takeovers and takes an afternoon.")


def sequence_length() -> int:
    return len(_SEQUENCE)


# --------------------------------------------------------------------------- #
# Config (secure_config-backed, same pattern as content_autopilot).
# --------------------------------------------------------------------------- #
def get_config(db: Session) -> dict:
    conn = secure_config.get_platform(db, PROVIDER)
    raw = dict((conn.config if conn else None) or {})
    paused = bool((conn and not conn.enabled) or raw.get("paused", False))
    return {
        "enabled": bool(raw.get("enabled", False)) and not paused,
        "paused": paused,
        "target": min(outreach_guard.DAILY, max(0, int(raw.get("target", outreach_guard.DAILY)))),
        "sender": raw.get("sender") or "",            # From: address
        "reply_to": raw.get("reply_to") or raw.get("sender") or "",
        "physical_address": raw.get("physical_address") or "",  # CAN-SPAM: required
        "started_on": raw.get("started_on") or "",    # ISO date the ramp began
        "last": raw.get("last") or {},                # {date: sent_count}
        "test_sent_on": raw.get("test_sent_on") or "",  # last self-test date (v1.56)
        "prospected_on": raw.get("prospected_on") or "",  # last auto-scrape date (v1.57)
        "prospect_cycle": int(raw.get("prospect_cycle") or 0),  # market×industry rotation
        "replies_checked_at": raw.get("replies_checked_at") or "",  # inbox watermark (v1.58)
        "scorecard_on": raw.get("scorecard_on") or "",  # last Monday scorecard date (v1.59)
        # v1.83: the operator's REAL branded signature (the bvtech.org-hosted one
        # with the gif) — full HTML, stored in the vault so it survives every
        # rebuild. When set it replaces the built-in CSS-tile signature.
        "signature_html": raw.get("signature_html") or "",
        # v1.174: per-campaign on/off toggles ({court_support: true, ...}); any
        # key absent defaults to ON. The warm-up cap is shared across all of them.
        "campaigns": raw.get("campaigns") or {},
        "faith_cycle": int(raw.get("faith_cycle") or 0),  # court-audience scrape rotation
    }


def save_config(db: Session, **fields) -> dict:
    cur = get_config(db)
    cur.update({k: v for k, v in fields.items() if v is not None})
    if fields.get("enabled") is not None:
        # Distinguish an explicit portal pause from the untouched default
        # when installation is configured entirely through the environment.
        cur["paused"] = not fields["enabled"]
    secure_config.upsert_platform(db, PROVIDER, "Outbound Campaign", "Growth", cur)
    return cur


# --------------------------------------------------------------------------- #
# Sequence-position tracking — derived from the CRM timeline (no new schema).
# --------------------------------------------------------------------------- #
def _sends(db: Session, contact_id: int, campaign_key: str = CAMPAIGN) -> list[CrmActivity]:
    rows = (db.query(CrmActivity)
            .filter(CrmActivity.contact_id == contact_id,
                    CrmActivity.type == "email",
                    CrmActivity.direction == "outbound")
            .order_by(CrmActivity.created_at.asc()).all())
    return [r for r in rows if (r.meta or {}).get("campaign") == campaign_key]


def _position(db: Session, contact_id: int, campaign_key: str = CAMPAIGN) -> int:
    """How many sequence touches this contact has had IN THIS campaign (0..N)."""
    return len(_sends(db, contact_id, campaign_key))


def _any_outbound_count(db: Session, contact_id: int) -> int:
    """Total outbound emails to this contact across ALL campaigns (global dedup)."""
    return (db.query(CrmActivity)
            .filter(CrmActivity.contact_id == contact_id,
                    CrmActivity.type == "email",
                    CrmActivity.direction == "outbound").count())


def _last_send_at(db: Session, contact_id: int, campaign_key: str = CAMPAIGN) -> datetime | None:
    s = _sends(db, contact_id, campaign_key)
    if not s:
        return None
    dt = s[-1].created_at
    return dt if (dt is None or dt.tzinfo) else dt.replace(tzinfo=timezone.utc)


def _due(contact: CrmContact, position: int, last_at: datetime | None,
         now: datetime, gap_days: int, seq_len: int | None = None) -> bool:
    if not contact.email or contact.do_not_contact:
        return False
    if (contact.status or "").lower() in SUPPRESSED_STATUS:
        return False
    if position >= (seq_len if seq_len is not None else len(_SEQUENCE)):
        return False
    if position == 0:
        return True
    if last_at is None:
        return True
    return (now - last_at) >= timedelta(days=gap_days)


def _assigned_campaign(db: Session, contact: CrmContact) -> str:
    """Which campaign currently owns a contact.

    * An explicit ``campaign:<key>`` tag always wins.
    * Faith / community leads -> ``court_support``.
    * Every other (business) lead flows through a WATERFALL: it stays on
      ``bvtech_acq`` until that sequence is finished, then rolls into
      ``bvtech_tools``, then ``bvtech_academy``. So a business gets different
      value over time, spaced out, and is never hit by two pitches at once.
      (A reply / conversion flips its status into SUPPRESSED_STATUS, which stops
      every campaign for it — see ``_due``.)
    """
    from .outbound_campaigns import CAMPAIGNS, BUSINESS_CAMPAIGN_KEYS, FAITH_TAG_SET
    tags = {str(t).lower() for t in (contact.tags or [])}
    if tags & FAITH_TAG_SET or "campaign:court_support" in tags:
        return "court_support"
    if getattr(contact,"source",None) == "houston_it_202701" or "campaign:houston_partner" in tags:
        return "houston_partner"
    for key in CAMPAIGNS:
        if f"campaign:{key}" in tags:
            return key
    for key in BUSINESS_CAMPAIGN_KEYS:
        if _position(db, contact.id, key) < len(CAMPAIGNS[key].sequence):
            return key
    return BUSINESS_CAMPAIGN_KEYS[-1]


def select_due(db: Session, now: datetime, *, gap_days: int = GAP_DAYS,
               limit: int | None = None,
               campaign_key: str = CAMPAIGN, scheduled: bool = False) -> list[tuple[CrmContact, int]]:
    """Best-first (contact, next_step_index) eligible to send TODAY for a
    campaign. A contact only appears for the ONE campaign that currently owns it
    (``_assigned_campaign``), so campaigns never double-send the same person."""
    from .outbound_campaigns import CAMPAIGNS
    seq_len = (len(CAMPAIGNS[campaign_key].sequence)
               if campaign_key in CAMPAIGNS else len(_SEQUENCE))
    q = db.query(CrmContact).filter(CrmContact.email.isnot(None),
                                    CrmContact.do_not_contact.is_(False))
    # best leads first: highest MSP-readiness score, then oldest untouched
    q = q.order_by(CrmContact.score.desc().nullslast()
                   if hasattr(CrmContact.score, "desc") else CrmContact.id.asc(),
                   CrmContact.created_at.asc())
    out: list[tuple[CrmContact, int]] = []
    if campaign_key == "court_support" or (limit is not None and limit <= 0):
        return out
    from . import prospecting
    weekend = now.astimezone(_CENTRAL).weekday() >= 5
    if weekend and not scheduled:
        return out
    blocked = outreach_guard.holds(db, now, allow_invited=campaign_key == CAMPAIGN)
    partner = campaign_key == "houston_partner"
    if partner:
        from . import houston_partners as partners
        if weekend:
            return []
        ids = partners.identities(db)
        if not ids:
            return []
        q = q.filter(CrmContact.source == partners.SOURCE)
    for c in q.all():
        if partner and not partners.matches(c, ids, now):
            continue
        if scheduled and c.market and not prospecting.in_service_area(c.market):
            continue
        address = (c.email or "").strip().lower()
        if not address or outreach_guard.fingerprint(address) in blocked:
            continue
        tags = {str(t).strip().lower() for t in (c.tags or [])}
        invited = business_intake.TAG in tags
        if invited and (campaign_key != CAMPAIGN or not business_intake.eligible(db, c, now)):
            continue
        if weekend and not (invited or "email:opt_in" in tags):
            continue
        if _assigned_campaign(db, c) != campaign_key:
            continue
        pos = _position(db, c.id, campaign_key)
        if pos and (invited or weekend):
            continue
        if _due(c, pos, _last_send_at(db, c.id, campaign_key), now, gap_days, seq_len):
            blocked.add(outreach_guard.fingerprint(address))
            out.append((c, pos))
            if limit is not None and len(out) >= limit:
                break
    return out


# --------------------------------------------------------------------------- #
# Rendering + compliance
# --------------------------------------------------------------------------- #
def compliant_footer(sender: str, physical_address: str,
                     recipient_email: str | None = None) -> str:
    """CAN-SPAM: a valid physical postal address + a clear opt-out. Non-optional
    — run_daily refuses to send if physical_address is blank. When the recipient
    is known we add a one-click unsubscribe link alongside the reply-STOP option,
    so every outreach email carries a real, instant way out."""
    opt = ("Business advertisement from BVTech LLC. Reply STOP or use the link below "
           "to stop future marketing emails.")
    if recipient_email:
        from . import suppression
        opt += "\n" + suppression.unsubscribe_line(recipient_email)
    return ("\n\n—\n"
            f"{sender}\n{physical_address}\n" + opt)


_INQUIRY_COPY = {
    "managed IT support": "We help staff resolve day-to-day IT issues and plan coverage for urgent requests.",
    "Microsoft 365": "We can plan mailbox moves, check access to shared files and help staff sign in on the first day.",
    "structured cabling": "We can install and test network runs, label both ends and document the connections for your team.",
    "backup and recovery": "We help teams test a restore and measure how long it takes to get a working file back.",
    "business networking": "We help teams plan wired and wireless coverage, install equipment and test connections on site.",
}


def _inquiry(contact, sender, physical_address):
    """Only allowlisted service language. Never quote or interpolate scraped content."""
    if not business_intake._verified_notes(contact):
        raise ValueError("Missing verified invitation")
    service = business_intake.service(contact)
    request = business_intake.category(contact) == "provider request"
    subject = f"Question about your {service} request" if request else f"Vendor inquiry about {service}"
    opening = (f"I saw your request for {service} on your website." if request else
               f"Your website lists this address for {service} vendor inquiries.")
    question = ("Could you share the scope and how you’d like providers to respond?" if request else
                "Would a short summary of our services and availability be useful to your team?")
    body = (f"Hello,\n\n{opening} I’m Jordan Polasek, owner of BVTech LLC in Texas.\n\n"
            f"{_INQUIRY_COPY[service]}\n\n{question}\n\nThank you,\nJordan Polasek")
    return subject, body + compliant_footer(sender, physical_address, contact.email)


def render(step_index: int, contact: CrmContact, sender: str,
           physical_address: str, *, opener: str = "",
           value_para: str | None = None,
           campaign_key: str = CAMPAIGN) -> tuple[str, str]:
    """v1.59: touch 1 takes an optional personalized opening line; touch 2
    takes an optional personalized value paragraph (the domain snapshot) —
    both collapse cleanly to the evergreen defaults when absent."""
    from .outbound_campaigns import CAMPAIGNS
    if campaign_key == "court_support":
        from .civic_observers import SUBJECT, BODY
        return SUBJECT, BODY
    if campaign_key == "houston_partner":
        from . import houston_partners
        if step_index:
            raise ValueError("Partner contact is one time only")
        subject, text = houston_partners.message(contact, opener)
        return subject, text + compliant_footer(sender,physical_address,contact.email)
    if business_intake.TAG in {str(t).strip().lower() for t in (getattr(contact, "tags", None) or [])}:
        if campaign_key != CAMPAIGN or step_index != 0:
            raise ValueError("Invitation is limited to one matching inquiry")
        return _inquiry(contact, sender, physical_address)
    seq = CAMPAIGNS[campaign_key].sequence if campaign_key in CAMPAIGNS else _SEQUENCE
    step = seq[step_index]
    subject = campaigns.personalize(step["subject"], contact)
    body = step["body"]
    op = (opener or "").strip()
    if not op and not step_index and campaign_key == CAMPAIGN:
        industry = next(iter(getattr(contact, "tags", None) or []), "")
        op = {
            "Law Firms": "For a law office, a useful recovery test is a redacted document with a deadline.",
            "Accounting / CPA": "For an accounting practice, a sample workbook is a good test of a busy season recovery plan.",
            "Dental Practices": "A dental practice can test recovery with a sample schedule that contains no patient data.",
            "Medical Offices": "A sample appointment schedule with no patient data makes a useful recovery test.",
            "Construction": "For a contractor, the file worth testing is often the latest revision of a drawing.",
            "Manufacturing": "A sample work order can help test how quickly a production team could resume work.",
        }.get(str(industry), "")
    body = body.replace("{opener}", op + "\n\n" if op else "")
    body = body.replace("{value_para}", (value_para or _VALUE_DEFAULT).strip())
    body = campaigns.personalize(body, contact) + \
        compliant_footer(sender, physical_address, getattr(contact, "email", None))
    return subject, body


# --------------------------------------------------------------------------- #
# The daily engine
# --------------------------------------------------------------------------- #
def _today(now: datetime) -> str:
    return now.date().isoformat()


def _still_active(db, cfg, campaign_key):
    """Honor a pause or identity change while the live site and DNS were checked."""
    current = get_config(db)
    mode = _env_mode()
    return (not current["paused"] and mode in ("portal", "live")
            and (mode == "live" or current["enabled"])
            and current["target"] > 0 and current["campaigns"].get(campaign_key, True)
            and current["sender"] == cfg["sender"]
            and current["physical_address"] == cfg["physical_address"])


def run_daily(db: Session, send_fn, now: datetime | None = None, *,
              force: bool = False, dry_run: bool = False,
              campaign_key: str = CAMPAIGN, budget: int | None = None,
              scheduled: bool = False) -> dict:
    """Send one campaign's batch today (one sequence step per eligible lead),
    capped by the GLOBAL warm-up ramp and, when given, a per-campaign ``budget``
    (its slice of the day's cap). Idempotent by daily-count; safe to re-tick.

    send_fn(to, subject, body) -> None. Pass dry_run=True to plan without sending.
    The global daily counter is shared across campaigns so the mailbox is never
    driven past the ramp (what keeps M365 from flagging/banning the sender).
    """
    now = now or datetime.now(timezone.utc)
    cfg = get_config(db)
    if (not force and not cfg["enabled"]) or (not dry_run and
            (cfg["paused"] or _env_mode() in ("off", "test"))):
        return {"ran": False, "reason": "disabled", "sent": 0}
    if not dry_run and (cfg.get("campaigns") or {}).get(campaign_key) is False:
        return {"ran": False, "reason": "campaign_paused", "sent": 0}
    if campaign_key == "court_support":
        return {"ran": False, "reason": "review_only", "sent": 0}
    # Compliance gate — refuse to send cold email without the legally-required
    # physical address and a From: identity. This is a hard stop, not a warning.
    if not cfg["sender"] or not cfg["physical_address"]:
        return {"ran": False, "reason": "not_configured",
                "detail": "set sender + physical_address (CAN-SPAM) before enabling",
                "sent": 0}

    partner = campaign_key == "houston_partner"
    if partner:
        from . import houston_partners as partners
        import re
        if not dry_run and (not scheduled or cfg["sender"].strip().lower() != partners.BOX
                or not re.search(r"\b\d{5}(-\d{4})?\b", cfg["physical_address"])
                or len(cfg["physical_address"].strip()) < 14):
            return {"ran": False, "reason": "partner_identity_check", "sent": 0}
    if not dry_run and not during_business_hours(now, scheduled=scheduled):
        return {"ran": False, "reason": "outside_send_window", "sent": 0}
    gate = outreach_guard.status(db, now)
    if not dry_run and not gate["ready"]:
        return {"ran": False, "reason": gate["reason"], "sent": 0}
    # Warm-up ramp: how many are we allowed to send today, total?
    started = cfg["started_on"] or _today(now)
    try:
        d0 = datetime.fromisoformat(started).date()
    except ValueError:
        d0 = now.date()
    day_index = (now.date() - d0).days
    cap = min(outreach_guard.DAILY, warmup_cap(day_index, cfg["target"]))
    already = int((cfg["last"] or {}).get(_today(now), 0))
    remaining = max(0, cap - already)
    if budget is not None:
        remaining = min(remaining, max(0, int(budget)))

    due = select_due(db, now, limit=remaining if dry_run else min(1, remaining),
                     campaign_key=campaign_key, scheduled=scheduled)
    sent, failed, held, errors, plan = 0, 0, 0, [], []
    for contact, step in due:
        # v1.59 personalization — REAL sends only (dry-run previews must stay
        # instant: no LLM calls, no DNS lookups from the status card).
        opener, value = "", None
        editor = ""
        if partner and not dry_run:
            opener, editor = partners.pick(contact)
        if not dry_run:
            if step == 1 and contact.website and campaign_key == CAMPAIGN:
                try:
                    value = _domain_snapshot(contact.website)
                except Exception:  # noqa: BLE001
                    value = None
        subject, body = render(step, contact, cfg["sender"], cfg["physical_address"],
                               opener=opener, value_para=value, campaign_key=campaign_key)
        plan.append({"contact_id": contact.id, "email": contact.email,
                     "step": step, "subject": subject})
        if dry_run:
            continue
        # ABSOLUTE OPT-OUT: anyone on the global suppression list (clicked the
        # Unsubscribe link, or was added by staff) is never emailed again. This
        # overrides everything and is not counted as a send or a failure.
        from . import suppression
        if suppression.is_suppressed(db, contact.email):
            contact.do_not_contact = True
            if (contact.status or "").lower() != "unsubscribed":
                contact.status = "unsubscribed"
            crm.log_activity(db, contact, "note", subject="(not sent — unsubscribed)",
                             body="recipient is on the unsubscribe list",
                             direction="outbound",
                             meta={"campaign": campaign_key, "kind": "suppressed",
                                   "why": "unsubscribed"}, commit=False)
            held += 1
            continue
        invited = (campaign_key == CAMPAIGN and step == 0
                   and business_intake.TAG in (contact.tags or []))
        if invited and not business_intake.recheck(db, contact, now):
            # Changed terms, inaccessible page, stale evidence or a new hold.
            # This never becomes a generic pitch or rolls into another campaign.
            if contact.status == "prospect" and not contact.do_not_contact:
                contact.status = "review"
            crm.log_activity(db, contact, "note", subject="Vendor inquiry held",
                             body="The current invitation or recipient could not be confirmed.",
                             meta={"campaign": campaign_key, "kind": "invitation_hold"}, commit=False)
            held += 1
            continue
        # v1.87 DELIVERABILITY GUARD: never email a dead domain — it just bounces
        # and burns the mailbox's sender reputation. Verify MX right before the
        # send; a failure retires the lead permanently (do_not_contact) so it's
        # never retried. The bounce watcher catches any live-domain mailbox that
        # still doesn't exist.
        from . import deliverability
        ok_send, why = deliverability.is_sendable(contact.email)
        if not ok_send:
            if why == "dns_unavailable":
                # A timeout is inconclusive. Wait before checking this record again.
                crm.log_activity(db, contact, "note", subject="Mail routing check deferred",
                                 meta={"campaign":campaign_key, "kind":"dns_unavailable"}, commit=False)
                contact.status = "review"
                contact.tags = [tag for tag in (contact.tags or []) if str(tag).lower().strip()
                                not in {"email:opt_in","outreach:approved"}]
                failed += 1
                errors.append({"contact_id": contact.id, "error": "Mail routing needs review"})
                continue
            contact.do_not_contact = True
            contact.status = "invalid"
            # Log as a NOTE, not an email — it was NOT sent, so it must not count
            # as a send in the scorecard/CRM timeline.
            crm.log_activity(db, contact, "note", subject="(not sent — undeliverable)",
                             body=f"skipped: {why}", direction="outbound",
                             meta={"campaign": campaign_key, "kind": "suppressed", "why": why},
                             commit=False)
            _hubspot_flag(db, contact.email, f"Pulse: undeliverable ({why}) — suppressed.")
            failed += 1
            errors.append({"contact_id": contact.id, "error": f"undeliverable ({why})"})
            continue
        try:
            recipient = contact.email
            if not _still_active(db, cfg, campaign_key):
                return {"ran": False, "reason": "sending_paused", "sent": 0}
            outreach_guard.reserve(db, recipient, now, cfg["sender"], allow_invited=invited)
            # Reservation commits before transport. Re-read consent and alias
            # suppressions that may have arrived in that last transaction.
            if partner or invited or now.astimezone(_CENTRAL).weekday() >= 5:
                db.refresh(contact)
                tags = {str(t).strip().lower() for t in (contact.tags or [])}
                domain = outreach_guard.domain_key(recipient)
                if (contact.email != recipient or contact.do_not_contact
                        or (invited and not business_intake.eligible(db, contact, now))
                        or (partner and not partners.matches(contact,partners.identities(db),now))
                        or (partner and outreach_guard._readiness(outreach_guard._read(db),partners.BOX,
                                                                outreach_guard._now()))
                        or (not partner and not invited and "email:opt_in" not in tags)
                        or not _still_active(db, cfg, campaign_key)
                        or any(outreach_guard.domain_key(row["email"]) == domain
                               for row in suppression.all_entries(db))):
                    crm.log_activity(db, contact, "note", subject="Inquiry stopped before transport",
                                     meta={"campaign": campaign_key, "kind": "permission_changed"},
                                     commit=False)
                    held += 1
                    continue
            send_fn(recipient, subject, body)
        except Exception as e:  # noqa: BLE001
            db.rollback()
            crm.log_activity(db, contact, "note", subject="Outreach attempt needs reconciliation",
                             meta={"campaign": campaign_key, "kind": "unconfirmed"}, commit=False)
            failed += 1
            errors.append({"contact_id": contact.id, "error": "Check the mailbox and the outreach hold."})
            continue
        sent += 1
        crm.log_activity(db, contact, "email", subject=subject, body=body[:1000],
                         direction="outbound",
                         meta={"campaign": campaign_key, "step": step,
                               **({"example": opener,"editor": editor} if partner else {})}, commit=False)
        if (contact.status or "new").lower() in ("new", "lead", "prospect"):
            contact.status = "contacted"

    if held and not dry_run:
        db.commit()
    if not dry_run and (sent or failed):
        last = dict(cfg["last"] or {})
        last[_today(now)] = already + sent
        # keep only the last ~30 days of counters
        for k in sorted(last)[:-30]:
            last.pop(k, None)
        if not force or cfg["enabled"] or _env_mode() == "live":
            save_config(db, started_on=started, last=last)
        db.commit()
        if sent:
            outreach_guard.accepted(db, recipient, now)

    return {"ran": True, "campaign": campaign_key, "dry_run": dry_run,
            "day_index": day_index, "cap": cap, "already_sent_today": already,
            "remaining": remaining, "eligible": len(due), "sent": sent,
            "failed": failed, "held": held, "plan": plan[:50], "errors": errors[:10]}


def run_all_campaigns(db: Session, send_fn, now: datetime | None = None, *,
                      force: bool = False, dry_run: bool = False, scheduled: bool = False) -> dict:
    """Run every enabled campaign under ONE shared global warm-up cap.

    The shared business cap is split across enabled campaigns by weight, highest-priority first; each campaign's slice
    is additionally bounded by the global remaining, so the mailbox is never
    driven past the ramp no matter how many campaigns are live. Returns an
    aggregate ``sent`` so the heartbeat's existing receipt still works.
    """
    from .outbound_campaigns import CAMPAIGNS
    now = now or datetime.now(timezone.utc)
    cfg = get_config(db)
    if (not force and not cfg["enabled"]) or (not dry_run and
            (cfg["paused"] or _env_mode() in ("off", "test"))):
        return {"ran": False, "reason": "disabled", "sent": 0}
    if not cfg["sender"] or not cfg["physical_address"]:
        return {"ran": False, "reason": "not_configured", "sent": 0,
                "detail": "set sender + physical_address (CAN-SPAM) before enabling"}
    started = cfg["started_on"] or _today(now)
    try:
        d0 = datetime.fromisoformat(started).date()
    except ValueError:
        d0 = now.date()
    cap = min(outreach_guard.DAILY, warmup_cap((now.date() - d0).days, cfg["target"]))
    # which campaigns are live — default all on; the portal/env can disable any
    # via config {"campaigns": {"<key>": false}}.
    toggles = dict(cfg.get("campaigns") or {})
    order = ["bvtech_acq", "bvtech_tools", "bvtech_academy"]
    from . import houston_partners as partners
    local_day = now.astimezone(_CENTRAL).date()
    if (scheduled and local_day.weekday() < 5 and partners.START <= local_day < partners.END
            and cfg["sender"].strip().lower() == partners.BOX and toggles.get(partners.KEY, True)
            and partners._config(db).get("batch") == partners.DIGEST):
        # Alternate first use of open slots. Quota is always shared with observers.
        last = db.query(CrmActivity.meta).filter(CrmActivity.type=="email",
                    CrmActivity.direction=="outbound").order_by(CrmActivity.id.desc()).first()
        if last and (last[0] or {}).get("campaign") == "houston_partner":
            order.append("houston_partner")
        else:
            order.insert(0,"houston_partner")
    active = [k for k in order if k in CAMPAIGNS and toggles.get(k, True)]
    total_w = sum(CAMPAIGNS[k].weight for k in active) or 1
    agg = {"ran": True, "sent": 0, "failed": 0, "held": 0, "per_campaign": {},
           "cap": cap, "day_index": (now.date() - d0).days}
    for k in active:
        already = int((get_config(db)["last"] or {}).get(_today(now), 0))
        if already >= cap:
            break
        # this campaign's slice of the day's cap, bounded by what's left
        share = max(1, round(cap * CAMPAIGNS[k].weight / total_w))
        budget = min(share, cap - already)
        res = run_daily(db, send_fn, now, force=force, dry_run=dry_run,
                        campaign_key=k, budget=budget, scheduled=scheduled)
        agg["per_campaign"][k] = {"sent": res.get("sent", 0),
                                  "failed": res.get("failed", 0),
                                  "held": res.get("held", 0),
                                  "eligible": res.get("eligible", 0)}
        agg["sent"] += res.get("sent", 0)
        agg["failed"] += res.get("failed", 0)
        agg["held"] += res.get("held", 0)
        if res.get("reason") == "partner_identity_check":
            # This program's source or identity must not stop other authorized work.
            agg["per_campaign"][k]["reason"] = res["reason"]
            agg["reason"] = res["reason"]
            continue
        if not dry_run and (res.get("sent") or res.get("failed") or res.get("held") or not res.get("ran")):
            if res.get("reason"):
                agg["reason"] = res["reason"]
            break
    if not any(agg[k] for k in ("sent","failed","held")):
        agg.setdefault("reason","no_eligible_contacts" if active else "campaigns_paused")
    return agg


# --------------------------------------------------------------------------- #
# v1.56 TRANSPORT + HEARTBEAT GLUE — the engine above was fully built (ramp,
# sequence, compliance) but nothing ever CALLED it and no mail transport was
# wired in, so not one email had actually gone out. This closes the loop:
#   * resolve_send_fn — M365 Graph via the m365_mailbox credentials the box
#     already loads from env (client_id/client_secret/tenant_id/mailbox),
#     falling back to SMTP; None when neither is configured.
#   * tick — the heartbeat entrypoint. Armed by the portal config OR the box
#     env: PULSE_OUTBOUND=test|live.  TEST emails the day's would-be batch and
#     a full rendered sample to the shop's own inbox — no lead is ever touched.
#     LIVE runs the real ramped daily batch inside business hours (9am-6pm CT).
# --------------------------------------------------------------------------- #
def _graph_factory(tenant: str, client_id: str, client_secret: str):
    from .m365 import GraphClient
    return GraphClient(tenant, client_id, client_secret)


_GRAPH_FACTORY = _graph_factory   # test seam


# --------------------------------------------------------------------------- #
# The signature keeps its contact details in live text. Graph and SMTP
# attach the original portrait and company logo for Jordan’s identity.
# --------------------------------------------------------------------------- #
def _signature_identity() -> dict:
    """Signature fields, overridable from the box .env but with defaults that
    always render so the banner can never go missing again."""
    import os
    return {
        "name":  os.environ.get("PULSE_SIG_NAME")  or "Jordan Polasek",
        "title": os.environ.get("PULSE_SIG_TITLE") or "Founder & Managing Partner",
        "company": os.environ.get("PULSE_SIG_COMPANY") or "BVTech LLC",
        "tagline": os.environ.get("PULSE_SIG_TAGLINE")
                   or "Managed IT & Cybersecurity for Texas businesses",
        "email": os.environ.get("PULSE_SIG_EMAIL") or "help@bvtech.org",
        "phone": os.environ.get("PULSE_SIG_PHONE") or "",
        "site":  os.environ.get("PULSE_SIG_SITE")  or "bvtech.org",
        "portal": os.environ.get("PULSE_SIG_PORTAL") or "portal.bvtech.org",
    }


def _html_signature() -> str:
    """Use the original logo only for the founder’s BVTech identity."""
    from .mail_signature import jordan_signature
    s = _signature_identity()
    navy, blue, ink, mut = "#0b1f3a", "#16549a", "#1a2233", "#485666"
    if (s["name"].strip().casefold() == "jordan polasek"
            and s["company"].strip().casefold() == "bvtech llc"):
        return jordan_signature(s)
    s = {key: _H_ESC(value) for key, value in s.items()}
    rows = []
    rows.append(
        f'<a href="mailto:{s["email"]}" style="color:{blue};text-decoration:none">'
        f'{s["email"]}</a>')
    if s["phone"]:
        rows.append(f'<span style="color:{ink}">{s["phone"]}</span>')
    rows.append(
        f'<a href="https://{s["site"]}" style="color:{blue};text-decoration:none">'
        f'{s["site"]}</a>')
    rows.append(
        f'<a href="https://{s["portal"]}" style="color:{mut};text-decoration:none">'
        f'Client portal</a>')
    contact = ('&nbsp;&nbsp;·&nbsp;&nbsp;'.join(rows))
    return (
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" '
      'style="margin-top:22px;border-collapse:collapse;'
      "font-family:'Segoe UI',Calibri,Arial,sans-serif\">"
      '<tr>'
      '<td valign="top" style="padding-right:12px">'
      f'<div style="width:72px;background:{navy};text-align:center;'
      'line-height:24px;color:#ffffff;font-size:14px;font-weight:800">BV</div>'
      '</td>'
      # left brand rule + text block
      f'<td valign="top" style="border-left:3px solid {blue};padding-left:16px">'
      f'<div style="font-size:16px;font-weight:700;color:{ink};line-height:1.2">'
      f'{s["name"]}</div>'
      f'<div style="font-size:13px;color:{mut};padding-top:2px">'
      f'{s["title"]} · <span style="color:{ink};font-weight:600">'
      f'{s["company"]}</span></div>'
      f'<div style="font-size:12px;color:{mut};font-style:italic;padding-top:4px">'
      f'{s["tagline"]}</div>'
      f'<div style="font-size:12.5px;padding-top:8px;line-height:1.6">{contact}</div>'
      '</td></tr></table>')


def _H_ESC(v: str) -> str:
    import html as _h
    return _h.escape(v or "")


# v1.83: the operator's REAL signature wins. Sources, in order:
#   1. vault  — outbound config `signature_html` (survives every rebuild; set once
#               from the bvtech.org-hosted signature file with the gif)
#   2. env    — PULSE_SIG_HTML_URL: fetch the hosted signature (cached ~12h) so
#               editing the file on bvtech.org updates emails automatically
#   3. built-in CSS tile — the guaranteed floor so no email ever goes out bare.
_SIG_CACHE: dict = {"url": "", "html": "", "at": 0.0}


def _sig_from_env() -> str:
    import os
    import time
    import urllib.request
    url = (os.environ.get("PULSE_SIG_HTML_URL") or "").strip()
    if not url:
        return ""
    if _SIG_CACHE["url"] == url and _SIG_CACHE["html"] and \
            time.time() - _SIG_CACHE["at"] < 12 * 3600:
        return _SIG_CACHE["html"]
    try:
        req = urllib.request.Request(url, headers={
            "User-Agent": "BVTech-Pulse/1.0 (+https://bvtech.org)"})
        with urllib.request.urlopen(req, timeout=10) as r:
            html_sig = r.read(200_000).decode("utf-8", errors="replace").strip()
        from .mail_signature import signature_fragment
        html_sig = signature_fragment(html_sig, hosted=True)
        if html_sig:
            _SIG_CACHE.update({"url": url, "html": html_sig, "at": time.time()})
            return html_sig
    except Exception:  # noqa: BLE001 — unreachable host -> fall through
        pass
    return _SIG_CACHE["html"] if _SIG_CACHE["url"] == url else ""


# Sentinels that mean "append NOTHING — let the org's M365/Exchange signature
# rule staple the real branded signature on outbound mail." This is the right
# mode when the operator already has a working Exchange/Outlook signature (photo,
# banner, socials) — Pulse must not double it up with its own.
_SIG_OFF = {"off", "none", "disabled", "exchange", "m365", "outlook"}


def _text_to_html(text: str, custom_sig: str | None = None) -> str:
    """Respect Exchange-only and custom branding before the BVTech default."""
    from .mail_signature import has_signature, render_html
    main = text.partition("\n\n—\n")[0]
    return render_html(text, "" if has_signature(main) else _resolve_signature(custom_sig))


def _resolve_signature(custom_sig: str | None) -> str:
    from .mail_signature import signature_fragment
    raw = (custom_sig or "").strip()
    if raw.lower() in _SIG_OFF:
        return ""
    return signature_fragment(raw) or _sig_from_env() or _html_signature()


def _signed_compose(body: str, html: bool, signature: str) -> dict:
    import re
    from .mail_signature import render_html
    if html:
        end = re.search(r"</body\s*>", body, re.I)
        pos = end.start() if end else len(body)
        return {"body": body[:pos] + signature + body[pos:], "html": True}
    return {"body": render_html(body, signature), "html": True, "plain_body": body}


def founder_compose(db: Session, mailbox: str, body: str, html: bool) -> dict:
    """Owner mailbox only. Keep existing signatures and explicit Exchange rules."""
    from .mail_signature import has_signature, sender_brand
    if sender_brand(mailbox) != "jordan" or has_signature(body):
        return {}
    signature = _resolve_signature(get_config(db).get("signature_html"))
    if 'data-bvtech-signature="jordan-v4"' not in signature:
        # Preserve alternate operators, bespoke HTML, and Exchange-managed signatures.
        return {}
    return _signed_compose(body, html, signature)


def mailbox_compose(db: Session, mailbox: str, body: str, html: bool, *, founder: bool) -> dict:
    """The signed-in operator and actual From mailbox must both match the founder."""
    from .mail_signature import has_signature, sender_brand, service_signature
    brand = sender_brand(mailbox)
    if not brand or has_signature(body):
        return {}
    if founder and brand == "jordan":
        return founder_compose(db, mailbox, body, html)
    if (get_config(db).get("signature_html") or "").strip().casefold() in _SIG_OFF:
        return {}
    signature = service_signature("business" if brand == "jordan" else brand)
    return _signed_compose(body, html, signature)


def _graph_and_mailbox(db: Session):
    """(GraphClient, mailbox) from the m365_mailbox creds, or None."""
    conn = secure_config.get_platform(db, "m365_mailbox")
    cfg = dict((conn.config if conn else None) or {})
    tenant = secure_config.get_secret(cfg, "tenant_id") or cfg.get("tenant_id") or ""
    client_id = secure_config.get_secret(cfg, "client_id") or cfg.get("client_id") or ""
    client_secret = secure_config.get_secret(cfg, "client_secret") or ""
    mailbox = (cfg.get("mailbox") or "").strip()
    if tenant and client_id and client_secret and mailbox:
        return _GRAPH_FACTORY(str(tenant), str(client_id), str(client_secret)), mailbox
    return None


def _transport_signature(db: Session, sender: str, *, config: dict | None = None) -> str:
    """Never attach a personal campaign card to a dedicated service identity."""
    from .mail_signature import sender_brand, service_signature
    brand = sender_brand(sender)
    if not brand:
        return "off"
    cfg = config if config is not None else get_config(db)
    custom = (cfg.get("signature_html") or "").strip()
    if custom.casefold() in _SIG_OFF:
        return "off"
    return custom if brand == "jordan" else service_signature(brand)


def campaign_headers(headers: dict | None, signature: str) -> dict | None:
    """Cover custom vault markup as well as the built-in signature family."""
    from .email import signed_headers
    return headers if signature.casefold() in _SIG_OFF else signed_headers(headers)


def resolve_send_fn(db: Session):
    """(send_fn, detail). Prefers the M365 Graph mailbox, then SMTP; (None,
    why) when no transport is configured. Never raises."""
    gm = _graph_and_mailbox(db)
    if gm:
        graph, mailbox = gm
        # v1.83: resolve the operator's real signature once per send-fn build.
        custom_sig = _transport_signature(db, mailbox)
        from ..core.config import get_settings as _gs_graph
        _internal = {mailbox.strip().lower(),
                     (_gs_graph().SUPPORT_EMAIL or "").strip().lower()}

        def _send_graph(to: str, subject: str, body: str,
                        cc: list[str] | None = None) -> None:
            from . import suppression
            if cc:
                raise RuntimeError("Outreach supports a single recipient")
            outreach_guard.check_optout(db, [to])
            # v1.162: M365-level one-click unsubscribe — attach the RFC 8058
            # List-Unsubscribe headers so Gmail/Outlook show a native Unsubscribe
            # button. Real outreach only; never our own status/test mail.
            hdrs = (None if (to or "").strip().lower() in _internal
                    else suppression.list_unsubscribe_headers(to, mailbox))
            graph.send_mail(mailbox, [to], subject,
                            _text_to_html(body, custom_sig), html=True, cc=cc,
                            headers=campaign_headers(hdrs, custom_sig), plain_body=body)

        return _send_graph, f"M365 Graph as {mailbox}"
    from ..core.config import get_settings
    if get_settings().email_enabled:
        from . import email as email_svc
        custom_sig = _transport_signature(db, email_svc._from_addr(get_settings()))
        _smtp_mailto = (get_settings().SUPPORT_EMAIL or "unsubscribe@bvtech.org")
        _internal_smtp = {_smtp_mailto.strip().lower()}

        def _send_smtp(to: str, subject: str, body: str,
                       cc: list[str] | None = None) -> None:
            from . import suppression
            if cc:
                raise RuntimeError("Outreach supports a single recipient")
            outreach_guard.check_optout(db, [to])
            # v1.162: one-click List-Unsubscribe headers for real outreach only.
            hdrs = (None if (to or "").strip().lower() in _internal_smtp
                    else suppression.list_unsubscribe_headers(to, _smtp_mailto))
            if not email_svc.send(to, subject, body, headers=campaign_headers(hdrs, custom_sig),
                                  html_body=_text_to_html(body, custom_sig)):
                raise RuntimeError("SMTP send failed")

        return _send_smtp, "SMTP"
    return None, ("no email transport — connect the M365 mailbox (Settings → "
                  "Mailbox) or set SMTP_HOST")


def _env_mode() -> str:
    import os
    configured = os.environ.get("PULSE_OUTBOUND")
    if configured is None:
        return "portal"
    mode = configured.strip().lower()
    return mode if mode in ("test", "live") else "off"


def during_business_hours(now, *, scheduled=False):
    local = now.astimezone(_CENTRAL)
    return (scheduled or local.weekday() < 5) and 9 <= local.hour < 18


def _apply_env_defaults(db: Session, cfg: dict) -> dict:
    """Box .env can fully configure the program — sender defaults to the
    connected M365 mailbox, address/target from PULSE_OUTBOUND_* vars."""
    import os
    updates: dict = {}
    if not cfg["sender"]:
        conn = secure_config.get_platform(db, "m365_mailbox")
        mcfg = dict((conn.config if conn else None) or {})
        sender = (os.environ.get("PULSE_OUTBOUND_SENDER")
                  or mcfg.get("mailbox") or "").strip()
        if sender:
            updates["sender"] = sender
    if not cfg["physical_address"] and os.environ.get("PULSE_OUTBOUND_ADDRESS"):
        updates["physical_address"] = os.environ["PULSE_OUTBOUND_ADDRESS"].strip()
    if os.environ.get("PULSE_OUTBOUND_TARGET"):
        try:
            updates["target"] = min(cfg["target"], max(0, int(os.environ["PULSE_OUTBOUND_TARGET"])))
        except ValueError:
            pass
    return save_config(db, **updates) if updates else cfg


def _hubspot_flag(db: Session, email: str, note: str) -> None:
    """v1.88 write-back: when Pulse suppresses (dead domain) or retires (bounced)
    a lead, flag the same HubSpot contact UNQUALIFIED so the source list
    self-cleans. Best-effort and fully optional — a no-op when HubSpot isn't
    connected, and it never raises into the send/reply path."""
    try:
        conn = secure_config.get_platform(db, "hubspot")
        cfg = dict((conn.config if conn else None) or {})
        token = secure_config.get_secret(cfg, "token") or cfg.get("token")
        if not token:
            return
        _HUBSPOT_CLIENT(str(token)).flag_unqualified(email, note)
    except Exception:  # noqa: BLE001
        pass


def _hs_client(token: str):
    from .hubspot import HubSpotClient
    return HubSpotClient(token)


_HUBSPOT_CLIENT = _hs_client       # test seam


def _notify(db: Session, severity: str, message: str) -> None:
    try:
        from ..models import Notification
        db.add(Notification(client_id=None, target_user_id=None, kind="content",
                            severity=severity, message=message[:1000]))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()


def _self_test(db: Session, send_fn, transport: str, cfg: dict,
               now: datetime) -> dict:
    """TEST mode: email the day's would-be batch + a fully rendered sample to
    the shop's own inbox, once per day. No lead is ever emailed."""
    from ..core.config import get_settings
    today = _today(now)
    if cfg.get("test_sent_on") == today:
        return {"ran": False, "mode": "test", "reason": "test_already_sent_today"}
    if not cfg["sender"] or not cfg["physical_address"]:
        _notify(db, "warning",
                "📧 Outbound is in TEST mode but not configured yet — set the "
                "sender and the CAN-SPAM physical mailing address "
                "(PULSE_OUTBOUND_ADDRESS in the box .env, or Campaigns → "
                "Outbound config). No emails sent.")
        return {"ran": False, "mode": "test", "reason": "not_configured"}
    plan = run_daily(db, send_fn, now, force=True, dry_run=True)
    lines = [f"  {i+1}. {p['email']}  (step {p['step'] + 1})  —  {p['subject']}"
             for i, p in enumerate(plan.get("plan") or [])][:15]
    sample_subject, sample_body = render(
        0, type("C", (), {"name": "Alex Carter", "company": "Carter & Co"})(),
        cfg["sender"], cfg["physical_address"])
    inbox = get_settings().SUPPORT_EMAIL
    body = (
        "PULSE OUTBOUND — TEST MODE (no leads were emailed)\n"
        "==================================================\n\n"
        f"Transport: {transport}\n"
        f"Eligible leads today: {plan.get('eligible', 0)} "
        f"(day-{plan.get('day_index', 0)} warm-up cap: {plan.get('cap', 0)})\n\n"
        "Today's would-be batch:\n" + ("\n".join(lines) or "  (none eligible yet — "
        "scrape leads in Growth → Prospecting)") + "\n\n"
        "----- SAMPLE EMAIL (first contact) -----\n\n"
        f"Subject: {sample_subject}\n\n{sample_body}\n\n"
        "-----------------------------------------------------------------------\n"
        "Happy with it? Set PULSE_OUTBOUND=live in the box .env (or enable in "
        "the portal). The portal shows the shared rolling limit for both campaigns."
    )
    # v1.56.1 NEVER-SILENT: a failed Graph/SMTP send used to bubble up into the
    # heartbeat's blanket except and vanish — "no email, no error, retries
    # forever". Catch it HERE, tell the operator exactly what broke (a 403 is
    # almost always the Entra app missing the Mail.Send APPLICATION permission),
    # and do NOT stamp test_sent_on so the next tick retries automatically.
    try:
        send_fn(inbox, f"[Pulse test] Outbound preview — {plan.get('eligible', 0)} "
                       "leads ready, nothing sent", body)
    except Exception as e:  # noqa: BLE001
        m = str(e)
        hint = ""
        if any(t in m for t in ("403", "Forbidden", "Authorization_RequestDenied",
                                "ErrorAccessDenied")):
            hint = (" — this is almost always the Entra app missing the Mail.Send "
                    "APPLICATION permission (Microsoft Graph) with admin consent. "
                    "Entra admin center → App registrations → the mailbox app → "
                    "API permissions → add Microsoft Graph → Application → "
                    "Mail.Send → Grant admin consent.")
        _notify(db, "warning",
                f"📧 Outbound TEST email FAILED via {transport}: {m[:280]}{hint} "
                "Will retry automatically next tick.")
        return {"ran": False, "mode": "test", "reason": "send_failed",
                "error": m[:300], "transport": transport}
    save_config(db, test_sent_on=today)
    _notify(db, "info",
            f"📧 Outbound TEST email sent to {inbox}: {plan.get('eligible', 0)} "
            "leads eligible, full sample included. Flip PULSE_OUTBOUND=live to "
            "share a rolling daily limit during business hours.")
    return {"ran": True, "mode": "test", "test_sent_to": inbox,
            "eligible": plan.get("eligible", 0), "transport": transport}


def tick(db: Session, now: datetime | None = None) -> dict:
    """Heartbeat entrypoint. Modes (PULSE_OUTBOUND env, or portal `enabled`):
    off → nothing; test → daily self-test email only; live → real ramped sends
    inside business hours. Extra ticks are harmless (daily counters + stamps)."""
    now = now or datetime.now(timezone.utc)
    from . import scheduler
    mode = _env_mode()
    cfg = get_config(db)
    if mode == "off" or cfg["paused"] or (mode == "portal" and not cfg["enabled"]):
        # Pausing outbound must never disable STOP or NDR processing.
        try:
            gm = _graph_and_mailbox(db)
            if gm and outreach_guard._mailbox(db):
                if not scheduler.history_running():
                    outreach_guard.refresh(db, gm[0], gm[1], now)
                _watch_replies(db, cfg, now)
        except Exception:
            db.rollback()
        return {"ran": False, "reason": "off"}
    cfg = _apply_env_defaults(db, cfg)
    send_fn, transport = resolve_send_fn(db)
    if send_fn is None:
        return {"ran": False, "reason": "no_transport", "detail": transport}
    # v1.58 REPLY WATCHER: listen to the mailbox — hot leads flagged, STOP
    # honored instantly, bounces retired. Every ~15 min, cheap watermark.
    try:
        _watch_replies(db, cfg, now)
    except Exception:  # noqa: BLE001
        db.rollback()
    # v1.59 SCORECARD: Monday-morning numbers to the shop inbox, once.
    try:
        _weekly_scorecard(db, send_fn, cfg, now)
    except Exception:  # noqa: BLE001
        db.rollback()
    if mode == "test":
        return _self_test(db, send_fn, transport, cfg, now)
    # No send may rely on a partial, failed or stale mailbox scan.
    try:
        gm = _graph_and_mailbox(db)
        if not gm:
            return {"ran": False, "reason": "missing_history", "sent": 0}
        gate = (outreach_guard.status(db, now) if scheduler.history_running()
                else outreach_guard.refresh(db, gm[0], gm[1], now))
    except Exception:
        db.rollback()
        return {"ran": False, "reason": "history_unavailable", "sent": 0}
    if not gate["ready"]:
        return {"ran": False, "reason": gate["reason"], "sent": 0}
    # Cold email lands (and reads) best in business hours: 9am-6pm Central.
    if not during_business_hours(now, scheduled=True):
        return {"ran": False, "reason": "outside_send_window",
                "detail": "sends run 9am-6pm Central"}
    # cheap early-out so the 2-minute heartbeat isn't rescanning the CRM all day
    already = int((cfg["last"] or {}).get(_today(now), 0))
    started = cfg["started_on"] or _today(now)
    try:
        day_index = (now.date() - datetime.fromisoformat(started).date()).days
    except ValueError:
        day_index = 0
    if already >= warmup_cap(day_index, cfg["target"]):
        return {"ran": False, "reason": "daily_cap_reached", "sent_today": already}
    # Only the scheduled path can consider an invited or opted-in weekend contact.
    out = run_all_campaigns(db, send_fn, now, force=(mode == "live"), scheduled=True)
    out["transport"] = transport
    if out.get("sent") or out.get("failed"):
        _per = ", ".join(f"{k}:{v['sent']}" for k, v in (out.get("per_campaign") or {}).items()
                         if v.get("sent"))
        _notify(db, "info" if not out.get("failed") else "warning",
                f"📬 Outbound: {out.get('sent', 0)} cold touch(es) sent today "
                f"(cap {out.get('cap')}, ramp day {out.get('day_index')}, "
                f"{out.get('failed', 0)} failed){(' — ' + _per) if _per else ''} "
                f"via {transport}.")
    return out


# --------------------------------------------------------------------------- #
# Business review is scheduled separately in prospecting.discover_daily.
# Existing CRM contacts without a mailbox are left untouched.
def _extract_email(html_text: str, site_host: str) -> str | None:
    from .prospecting import _published_role
    return _published_role(html_text, site_host)


# --------------------------------------------------------------------------- #
# v1.58 REPLY WATCHER — the machine can talk; now it listens.
#
# Scans the sending mailbox's inbox (Mail.Read is granted on the mailbox app):
#   * a campaign-touched lead REPLIES  -> status "replied", sequence stops
#     instantly (SUPPRESSED_STATUS), 🔥 notification — a human takes over.
#   * reply says STOP/unsubscribe      -> do_not_contact + "unsubscribed",
#     honored automatically (CAN-SPAM requires it; we do it in minutes).
#   * bounce (mailer-daemon) naming a lead -> "bounced", never emailed again —
#     protects the domain's sender reputation.
# Every inbound is logged to the lead's CRM timeline. Watermarked so each
# message is processed once; runs at most every REPLY_SCAN_MINUTES.
# --------------------------------------------------------------------------- #
REPLY_SCAN_MINUTES = 15

def _is_stop(subject: str, preview: str) -> bool:
    return outreach_guard.wants_stop(subject, preview)


_NDR_SUBJECT_RX = None


def _re_ndr_subject(subject: str) -> bool:
    """Classic delivery-failure subjects (Microsoft/Google/generic NDRs)."""
    import re as _re
    global _NDR_SUBJECT_RX
    if _NDR_SUBJECT_RX is None:
        _NDR_SUBJECT_RX = _re.compile(
            r"\b(undeliverable|delivery has failed|delivery status notification"
            r"|delivery failure|returned mail|mail delivery failed|failure notice"
            r"|message not delivered|address not found|could not be delivered)\b",
            _re.I)
    return bool(_NDR_SUBJECT_RX.search(subject or ""))


def _parse_iso(ts: str):
    try:
        return datetime.fromisoformat((ts or "").replace("Z", "+00:00"))
    except ValueError:
        return None


def _reply_campaign(db, contact):
    last = db.query(CrmActivity.meta).filter(CrmActivity.contact_id == contact.id,
        CrmActivity.direction == "outbound", CrmActivity.type == "email").order_by(
            CrmActivity.created_at.desc(), CrmActivity.id.desc()).first()
    return (last[0] or {}).get("campaign","unknown") if last else "unknown"


def _watch_replies(db: Session, cfg: dict, now: datetime) -> dict:
    last = cfg.get("replies_checked_at") or ""
    last_dt = _parse_iso(last)
    if last_dt and (now - last_dt).total_seconds() < REPLY_SCAN_MINUTES * 60:
        return {"ran": False, "reason": "recently_checked"}
    gm = _graph_and_mailbox(db)
    if not gm:
        return {"ran": False, "reason": "no_graph"}
    graph, mailbox = gm
    try:
        msgs = graph.list_messages(mailbox, "inbox", top=25)
    except Exception as e:  # noqa: BLE001
        return {"ran": False, "reason": "scan_failed", "error": str(e)[:200]}
    from . import suppression
    from .observer_responses import protected_addresses
    private = protected_addresses(db)
    hot, stops, bounced = [], [], []
    for m in msgs:
        rec_dt = _parse_iso(m.get("received") or "")
        if last_dt and rec_dt and rec_dt <= last_dt:
            continue                     # already processed in an earlier scan
        sender = ((m.get("from") or {}).get("address") or "").strip().lower()
        text = f"{m.get('subject') or ''} {m.get('preview') or ''}"
        if not sender:
            continue
        # v1.87: broaden NDR detection. Microsoft/Exchange bounces don't always
        # come from a "postmaster@" address — the display name is often "Microsoft
        # Outlook" — so also treat a message as an NDR when the SUBJECT is a classic
        # delivery-failure notice, regardless of sender.
        _is_ndr = (sender.startswith(("mailer-daemon", "postmaster"))
                   or "mailer-daemon" in sender or "microsoftexchange" in sender
                   or _re_ndr_subject(m.get("subject") or ""))
        if _is_ndr:
            if (not outreach_guard._notice_sender(sender) or
                    outreach_guard.delivery_issue(m.get("subject"), m.get("preview")) != "bounce"):
                continue
            targets = outreach_guard.failure_targets(sender, m.get("preview"), mailbox)
            for c in (db.query(CrmContact)
                      .filter(CrmContact.email.isnot(None)).all()):
                if c.email and c.email.strip().lower() in targets and _any_outbound_count(db, c.id) > 0:
                    suppression.suppress(db, c.email, "bounce")
                    c.status = "bounced"
                    c.do_not_contact = True   # v1.87: retire permanently, never retry
                    if suppression.normalize(c.email) in private:
                        # Preserve the legacy DNC flag, without putting a private
                        # response in the sales timeline or forwarding to HubSpot.
                        bounced.append("observer mailbox")
                        continue
                    _hubspot_flag(db, c.email, "Pulse: email bounced — retired.")
                    bounced.append(c.company or c.name)
                    crm.log_activity(db, c, "email", subject="(bounce)",
                                     body=text[:500], direction="inbound",
                                     meta={"campaign": _reply_campaign(db,c), "kind": "bounce"},
                                     commit=False)
            continue
        if (sender == mailbox.lower() or sender.endswith(("@bvtech.org", "@jordanpolasek.com"))
                or outreach_guard.automatic_reply(m.get("subject"), m.get("preview"))):
            continue
        from sqlalchemy import func
        wants_stop = _is_stop(m.get("subject") or "", m.get("preview") or "")
        c = (db.query(CrmContact)
             .filter(func.lower(func.trim(CrmContact.email)) == sender).first())
        if wants_stop:
            suppression.suppress(db, sender, "reply_stop")
        if sender in private:
            if c and wants_stop:
                c.do_not_contact = True
                c.status = "unsubscribed"
                stops.append("observer mailbox")
            continue
        if not c or (not wants_stop and (_any_outbound_count(db, c.id) == 0
                or c.do_not_contact or suppression.is_suppressed(db, sender))):
            continue                     # not a campaign-touched lead (ANY campaign —
            # a reply/STOP/bounce must be honored even if the lead's only sends were
            # under court_support / tools / academy, not the default bvtech_acq)
        if wants_stop:
            c.do_not_contact = True
            c.status = "unsubscribed"
            stops.append(c.company or c.name)
            kind = "stop"
        else:
            c.status = "replied"
            hot.append((c.name, c.company))
            kind = "reply"
        crm.log_activity(db, c, "email", subject=m.get("subject") or "(reply)",
                         body=(m.get("preview") or "")[:500], direction="inbound",
                         meta={"campaign": _reply_campaign(db,c), "kind": kind}, commit=False)
    if hot or stops or bounced or db.new:
        db.commit()
    save_config(db, replies_checked_at=now.isoformat())
    for name, company in hot:
        _notify(db, "info",
                f"Outreach reply from {company or name}. Review the conversation in {mailbox}.")
    if stops:
        _notify(db, "info",
                f"✋ Opt-out honored automatically for: {', '.join(stops[:5])}"
                f"{' …' if len(stops) > 5 else ''} — marked do-not-contact.")
    if bounced:
        _notify(db, "info",
                f"↩️ {len(bounced)} bounce(s) retired from the sequence: "
                f"{', '.join(bounced[:5])}.")
    return {"ran": True, "hot": len(hot), "stops": len(stops),
            "bounced": len(bounced), "scanned": len(msgs)}


# --------------------------------------------------------------------------- #
# v1.59 CONVERSION LAYER — from "cold email that sends" to "cold email that
# gets replies":
#   * _opener_for      — one specific, warm first line written by the FREE LLM
#     from the facts captured at scrape time (rating, reviews, vertical, metro).
#     Hard-validated; collapses to the evergreen intro on any doubt.
#   * _domain_snapshot — a REAL outside-only finding about the lead's own
#     domain (public DNS: DMARC/SPF) for touch 2. Proof of competence instead
#     of a claim of it. No finding -> the evergreen MFA tip.
#   * _weekly_scorecard — Monday morning: sends / replies / opt-outs / bounces
#     by vertical for the last 7 days, emailed to the shop inbox, so the
#     rotation can be aimed at what actually bites.
# --------------------------------------------------------------------------- #
_OPENER_SYSTEM = (
    "You write exactly ONE short opening sentence for a polite cold email from "
    "Jordan, founder of BVTech (a Texas IT/MSP company that also does cybersecurity, "
    "security cameras and smart-door / access-control systems), to a local business. "
    "Use the facts given — be specific, warm, and professional. No flattery "
    "overload, no exclamation marks, no links, no emoji, 25 words max, plain "
    "text only, no surrounding quotes. Never mention El Campo.")


def _opener_for(contact: CrmContact, campaign_key: str = CAMPAIGN) -> str:
    """ONE researched opening line in Jordan's voice for this campaign; '' (the
    evergreen intro) on any doubt. The court_support opener is built from facts
    that carry NO legal references of any kind."""
    try:
        from . import ai
        from .outbound_campaigns import CAMPAIGNS
        camp = CAMPAIGNS.get(campaign_key)
        system = camp.opener_system if camp else _OPENER_SYSTEM
        if not system:
            return ""
        org = contact.company or contact.name
        if camp and camp.audience == "faith_community":
            facts = (f"Organization: {org}; community/area: {contact.market or 'Texas'}. "
                     "Honor the community they serve. No legal references of any kind.")
        else:
            vertical = (contact.tags or ["local business"])[0]
            facts = (f"Business: {org}; type: {vertical}; metro: "
                     f"{contact.market or 'Texas'}; {contact.notes or 'no other facts'}")
        line = (ai.complete(system, facts, smart=False, max_tokens=70)
                or "").strip().strip('"').strip()
        if (15 <= len(line) <= 170 and "\n" not in line
                and "http" not in line.lower() and "el campo" not in line.lower()
                and not line.endswith(":")):
            return line
    except Exception:  # noqa: BLE001
        pass
    return ""


def _doh_txt(name: str) -> list[str]:
    """Public DNS-over-HTTPS TXT lookup (Cloudflare resolver)."""
    import json as _json
    import urllib.request
    req = urllib.request.Request(
        f"https://cloudflare-dns.com/dns-query?name={name}&type=TXT",
        headers={"accept": "application/dns-json"})
    with urllib.request.urlopen(req, timeout=8) as r:
        d = _json.loads(r.read().decode())
    return [(a.get("data") or "").strip('"') for a in (d.get("Answer") or [])]


_DOH_TXT = _doh_txt                    # test seam


def _domain_snapshot(website: str) -> str | None:
    """One concrete, verifiable email-security finding about the lead's own
    domain — passive public-DNS checks only. None when their setup looks fine."""
    from urllib.parse import urlparse
    site = website if website.startswith(("http://", "https://")) else "https://" + website
    host = urlparse(site).netloc.removeprefix("www.")
    if not host or "." not in host:
        return None
    dmarc = [t for t in _DOH_TXT(f"_dmarc.{host}") if "v=dmarc1" in t.lower()]
    spf = [t for t in _DOH_TXT(host) if "v=spf1" in t.lower()]
    if not dmarc:
        finding = (f"{host} has no DMARC record — which means scammers can send "
                   "email that looks exactly like it comes from your team, to "
                   "your own clients and vendors, and nothing stops it")
    elif "p=none" in dmarc[0].lower().replace(" ", ""):
        finding = (f"{host}'s DMARC policy is set to 'none', so email that FAILS "
                   "authentication still gets delivered as if it were yours")
    elif not spf:
        finding = (f"{host} has no SPF record, so receiving mail servers can't "
                   "verify that your legitimate email is really from you")
    else:
        return None
    return ("Following up with something I actually checked rather than a canned "
            f"tip: I ran an outside-only look at your domain and found that "
            f"{finding}. It's usually fixable in an afternoon — I'll show you "
            "how at no charge, whether or not we ever work together.")


def _weekly_scorecard(db: Session, send_fn, cfg: dict, now: datetime) -> dict:
    """Monday: last-7-days outbound numbers by vertical, to the shop inbox."""
    if now.weekday() != 0:
        return {"ran": False, "reason": "not_monday"}
    today = _today(now)
    if cfg.get("scorecard_on") == today:
        return {"ran": False, "reason": "already_sent"}
    since = now - timedelta(days=7)
    acts = (db.query(CrmActivity)
            .filter(CrmActivity.type == "email", CrmActivity.created_at >= since).all())
    camp = [a for a in acts if (a.meta or {}).get("campaign") == CAMPAIGN]
    sends = [a for a in camp if a.direction == "outbound"]
    inbound = [a for a in camp if a.direction == "inbound"]
    replies = [a for a in inbound if (a.meta or {}).get("kind") == "reply"]
    stops = [a for a in inbound if (a.meta or {}).get("kind") == "stop"]
    bounces = [a for a in inbound if (a.meta or {}).get("kind") == "bounce"]
    ids = {a.contact_id for a in camp}
    verts: dict = {}
    if ids:
        for c in db.query(CrmContact).filter(CrmContact.id.in_(ids)).all():
            verts[c.id] = (c.tags or ["(untagged)"])[0]
    by_vert: dict = {}
    for a in sends:
        v = verts.get(a.contact_id, "(untagged)")
        by_vert.setdefault(v, [0, 0])[0] += 1
    for a in replies:
        v = verts.get(a.contact_id, "(untagged)")
        by_vert.setdefault(v, [0, 0])[1] += 1
    rate = (100 * len(replies) / len(sends)) if sends else 0.0
    lines = [f"  {v}:  {s} sent, {r} replies" for v, (s, r) in
             sorted(by_vert.items(), key=lambda kv: -kv[1][1])]
    body = (
        "PULSE OUTBOUND — WEEKLY SCORECARD (last 7 days)\n"
        "===============================================\n\n"
        f"Touches sent:   {len(sends)}\n"
        f"Replies:        {len(replies)}  ({rate:.1f}% reply rate)\n"
        f"Opt-outs:       {len(stops)} (honored automatically)\n"
        f"Bounces:        {len(bounces)} (retired automatically)\n\n"
        "By vertical:\n" + ("\n".join(lines) or "  (no sends this week)") + "\n\n"
        "Replies win deals — every 🔥 notification is a warm conversation "
        "waiting in the inbox. Verticals with replies above are where the "
        "rotation is biting; tell Pulse if you want to focus them."
    )
    from ..core.config import get_settings
    inbox = get_settings().SUPPORT_EMAIL
    try:
        send_fn(inbox, f"[Pulse] Weekly outbound scorecard — {len(sends)} sent, "
                       f"{len(replies)} replies", body)
    except Exception as e:  # noqa: BLE001
        return {"ran": False, "reason": "send_failed", "error": str(e)[:200]}
    save_config(db, scorecard_on=today)
    _notify(db, "info", f"📊 Weekly outbound scorecard sent to {inbox}: "
                        f"{len(sends)} touches, {len(replies)} replies "
                        f"({rate:.1f}%), {len(stops)} opt-outs, {len(bounces)} bounces.")
    return {"ran": True, "sends": len(sends), "replies": len(replies),
            "stops": len(stops), "bounces": len(bounces)}
