"""One tenant at a time. Selected client-facing library files stay behind login."""
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func
from ..core.config import get_settings
from ..models import (Client, Document, Invoice, InvoiceStatus, LibraryDoc, Role, ServiceNotice,
                      ServiceWindow, SoftwarePlan, SupportTicket, TicketStatus, User, CLIENT_ROLES)
from . import email, library, secure_config, software, suppression

CT = ZoneInfo("America/Chicago")
UTC = timezone.utc
GUIDES = (
    ("First day with BVTech", "Sign in with your own work account at portal.bvtech.org. Set up MFA "
     "and verify your recovery method. Open training and read the incident reporting guide. "
     "For help, submit a request with the device name, impact and time of the problem. "
     "Keep passwords, recovery codes and private records out of tickets. Call (210) 538-3669 for an urgent incident."),
    ("New device handoff", "Confirm the asset tag and custodian with your manager. Check that your work "
     "mail, calendar and assigned apps open. Use only your organization's approved software catalog. "
     "BVTech coordinates monitoring enrollment with your administrator. Ask the technician to verify "
     "the first device check-in, endpoint protection and backup scope before handoff. "
     "Report missing apps or a failed test through the portal."),
    ("Staff and access changes", "An authorized contact should open a request with the effective time, "
     "manager, requested apps, device, mailbox delegation and data owner. Use a separate authenticated "
     "channel to confirm privileged changes. For departures include an access cutoff and file custodian. "
     "Confirm that sessions were revoked and the device returned before closing the request."),
    ("First service review", "Agree on covered users, assets, exceptions and escalation contacts. "
     "Record the date, restore target and result of a sample recovery. Review unresolved risks, assign "
     "owners and due dates, and schedule the next review. Ask BVTech for the outcome in your ticket.")
)
STAFF_DOCS = ["BVT-TRN-251", "BVT-TRN-261", "BVT-TRN-250", "BVT-TRN-258"]
ADMIN_DOCS = ["BVT-OPS-028", "BVT-OPS-027", "BVT-SVC-290"]


def now():
    return datetime.now(UTC)


def slot_start(value):
    """A damaged or timezone-less record must never hold up the rest of the outbox."""
    try:
        start = datetime.fromisoformat(value)
        return start.astimezone(UTC) if start.tzinfo else None
    except (TypeError, ValueError, OverflowError):
        return None


def seed_guides(db, cid):
    """Caller holds the new or locked client. Preserve tenant edits."""
    existing = {row.title for row in db.query(Document.title).filter_by(client_id=cid, kind="article")}
    for title, text in GUIDES:
        if title not in existing:
            db.add(Document(client_id=cid, kind="article", title=title, content=text,
                            tags=["getting-started", "bvtech-2026-12"]))
    db.flush()


def materials(db, user):
    ids = (ADMIN_DOCS if user.role == Role.CLIENT_ADMIN else []) + STAFF_DOCS
    rows = {d.doc_id: d for d in db.query(LibraryDoc).filter(LibraryDoc.doc_id.in_(ids))}
    docs = [{"title": rows[i].title, "url": f"/api/library/{i}/download"} for i in ids
            if i in rows and library.can_access(user, rows[i]) and library.resolve_path(rows[i])]
    plan = db.get(SoftwarePlan, user.client_id)
    apps = [{"title": "BVTech training", "url": "/academy"}]
    if plan and plan.microsoft365:
        apps.append({"title": "Work email and apps · Microsoft 365", "url": "https://www.microsoft365.com/"})
    if plan and plan.company_portal:
        apps.append({"title": "Company Portal · assigned apps", "url": "https://portal.manage.microsoft.com/"})
    saved = db.query(Document).filter(Document.client_id == user.client_id, Document.kind == "article",
                                      Document.title.in_([k for k, _ in GUIDES])).order_by(Document.id)
    custom = {d.title: d.content for d in saved if d.content and "getting-started" in (d.tags or [])}
    return {"docs": docs, "guides": [dict(title=k, body=custom.get(k, v)) for k, v in GUIDES],
            "apps": apps, "software": software.personal(db, plan, user)}


def enqueue(db, kind, u, source, *, due=None, state="waiting", generation=0):
    if not u or not u.client_id or not u.is_active or u.role not in CLIENT_ROLES:
        return
    key = f"{kind}:{u.client_id}:{u.id}:{source}"
    if generation:
        key += f":{generation}"
    if not db.get(ServiceNotice, key):
        db.add(ServiceNotice(key=key, client_id=u.client_id, user_id=u.id, source_id=source,
                             kind=kind, due=due or now(), state=state))
        db.flush()


def welcome(db, user):
    db.flush()
    enqueue(db, "welcome", user, user.id)


def billing_notice(db, inv, kind, *, new_offer=False):
    users = db.query(User).filter_by(client_id=inv.client_id, role=Role.CLIENT_ADMIN, is_active=True).all()
    history = {}
    if kind == "options":
        # The caller holds the invoice lock. Group multiple hours in one message.
        # Once every earlier option is gone, retain its receipt and notify the
        # customer about the replacement set. Never replay an ambiguous attempt.
        for notice in db.query(ServiceNotice).filter_by(
                client_id=inv.client_id, source_id=inv.id, kind="options"):
            history.setdefault(notice.user_id, []).append(notice)
    for u in users:
        prior = history.get(u.id, [])
        if prior:
            if not new_offer:
                continue
            for item in prior:
                if item.state == "waiting":
                    item.due = now()
            if any(n.state not in ("accepted", "skipped") for n in prior):
                continue
        enqueue(db, kind, u, inv.id, generation=len(prior))
    return len(users)


def on_resolution(db, ticket):
    if not ticket.created_by_user_id:
        return
    key = f"review:{ticket.client_id}:{ticket.created_by_user_id}:{ticket.id}"
    notice = db.get(ServiceNotice, key)
    if notice and notice.state in ("consented", "waiting"):
        if ticket.status in (TicketStatus.CLOSED, TicketStatus.RESOLVED):
            if notice.state == "consented":
                completed = now()
                window = db.query(ServiceWindow).filter_by(ticket_id=ticket.id).first()
                if window:
                    start = slot_start(window.slot)
                    if not start:
                        notice.state = "skipped"
                        return
                    completed = max(completed, start + timedelta(hours=1))
                notice.state = "waiting"
                notice.due = completed + timedelta(hours=24)
        else:
            notice.state = "consented"


def welcome_copy(base):
    return "Your BVTech setup guide", (
        "Open your client portal and choose First day with BVTech. Use your own work login. "
        "You will find your setup steps, training and software links there.\n\n"
        f"  {base}/portal#client-start\n\nIf access is missing, contact help@bvtech.org. Never email a sign-in code.")


def review_copy():
    """Share just the copy. Only a real recipient gets a personalized unsubscribe action."""
    return "How was your service from BVTech?", (
        "Thank you for working with us. You asked for a reminder to share your experience. "
        "All feedback is welcome. Please leave out private business or support details.\n\n"
        "Share an optional Google review\n  https://bvtech.org/review/\n\n"
        "For private feedback reply to this email.")


def prepare(db, job):
    u = db.get(User, job.user_id)
    c = db.get(Client, job.client_id)
    if not (u and u.is_active and u.role in CLIENT_ROLES and c and c.is_active and u.client_id == c.id):
        return
    base = get_settings().PUBLIC_BASE_URL.rstrip("/")
    dest = u.email
    if job.kind == "welcome":
        subject, text = welcome_copy(base)
        return dest, subject, text
    if job.kind == "review":
        t = db.get(SupportTicket, job.source_id)
        if (not t or t.created_by_user_id != u.id or t.client_id != c.id
                or t.status not in (TicketStatus.RESOLVED, TicketStatus.CLOSED)
                or suppression.is_suppressed(db, dest)):
            return
        window = db.query(ServiceWindow).filter_by(ticket_id=t.id).first()
        if window:
            start = slot_start(window.slot)
            if (not window.wants_review or window.client_id != c.id or window.booked_by != u.id
                    or window.confirmed_for != window.invoice_id or not start
                    or start > now() - timedelta(hours=25)):
                return
        if db.query(ServiceNotice).filter(ServiceNotice.user_id == u.id, ServiceNotice.kind == "review",
                 ServiceNotice.state.in_(("accepted", "sending", "uncertain")),
                 ServiceNotice.changed >= now()-timedelta(days=90)).first():
            return
        subject, text = review_copy()
        return dest, subject, text + "\n\n—\n" + suppression.unsubscribe_line(dest)
    inv = db.get(Invoice, job.source_id)
    if not inv or inv.client_id != c.id or u.role != Role.CLIENT_ADMIN:
        return
    if job.kind == "options" and inv.status in (InvoiceStatus.SENT, InvoiceStatus.PAID):
        offers = db.query(ServiceWindow.slot).filter_by(invoice_id=inv.id, client_id=c.id, confirmed_for=None)
        cutoff = now() + timedelta(hours=4)
        if not any((start := slot_start(value)) and start >= cutoff for (value,) in offers):
            return
        return dest, "BVTech service times available", (
            f"Open invoice #{inv.id} to see the available hours. You can select a time once payment is recorded.\n\n"
            f"  {base}/invoice/{inv.id}")
    if job.kind == "invoice" and inv.status == InvoiceStatus.SENT:
        return dest, "Your BVTech invoice is ready", (
            f"Sign in to check the service details, balance and payment options for invoice #{inv.id}.\n\n"
            f"  {base}/invoice/{inv.id}\n\nContact help@bvtech.org if anything looks unfamiliar. Never email card details.")
    if inv.status != InvoiceStatus.PAID:
        return
    if job.kind == "paid":
        return dest, "BVTech payment recorded", (
            f"Invoice #{inv.id} is paid. Open the invoice for your receipt and any available service times.\n\n"
            f"  {base}/invoice/{inv.id}")
    if job.kind not in ("dispatch", "confirmed", "reminder"):
        return
    w = db.query(ServiceWindow).filter_by(invoice_id=inv.id, client_id=c.id, confirmed_for=inv.id,
                                          booked_by=u.id).first()
    start = slot_start(w.slot) if w else None
    if not start or not w.ticket_id or start <= now():
        return
    when = start.astimezone(CT).strftime("%A %B %d at %I:%M %p Central")
    if job.kind == "dispatch":
        return get_settings().SUPPORT_EMAIL, "Paid service visit booked", (
            f"A client booked one hour on {when}. Open ticket #{w.ticket_id} to confirm "
            f"the contact, scope and assigned technician for invoice #{inv.id}.\n\n"
            f"  {base}/dashboard")
    return dest, "BVTech service reminder" if job.kind == "reminder" else "BVTech service confirmed", (
        f"Your one-hour appointment is scheduled for {when}. See ticket #{w.ticket_id} for coordination. "
        "Open your invoice to add the visit to your calendar. To request a change, reply or call (210) 538-3669.\n\n"
        f"  {base}/invoice/{inv.id}")


def mailbox(db):
    conn = secure_config.get_platform(db, "m365_mailbox")
    cfg = (conn.config or {}) if conn and conn.enabled else {}
    if secure_config.configured(cfg, ("tenant_id","client_id","client_secret","mailbox")):
        return cfg
    return {}


def deliver(db, job, message):
    dest, subject, body = message
    headers = suppression.list_unsubscribe_headers(dest, get_settings().SUPPORT_EMAIL) if job.kind == "review" else None
    cfg = mailbox(db)
    if cfg:
        from .m365 import GraphClient
        graph = GraphClient(cfg["tenant_id"], cfg["client_id"], secure_config.get_secret(cfg, "client_secret"))
        graph.send_mail(cfg["mailbox"], [dest], subject, body, headers=headers, service="portal")
        return True
    return email.send(dest, subject, body, headers=headers, service="portal")


def process(db):
    """Run only on the exclusive automatic timer. Ambiguous delivery never auto-replays."""
    clock = now()
    db.query(ServiceNotice).filter(ServiceNotice.state == "sending",
        ServiceNotice.changed < clock-timedelta(minutes=15)).update({"state":"uncertain"})
    db.commit()
    if not (mailbox(db) or get_settings().email_enabled):
        return 0
    count = 0
    for _ in range(8):
        job = db.query(ServiceNotice).filter(ServiceNotice.state == "waiting",
            ServiceNotice.due <= clock).order_by(ServiceNotice.due).with_for_update(skip_locked=True).first()
        if not job:
            break
        msg = prepare(db, job)
        if not msg or job.due.replace(tzinfo=UTC) < clock-timedelta(days=3):
            job.state = "skipped"
            db.commit()
            continue
        job.state = "sending"
        db.commit()
        try:
            accepted = deliver(db, job, msg)
        except Exception:
            db.rollback()
            accepted = False
        job.state = "accepted" if accepted else "uncertain"
        db.commit()
        count += int(accepted)
    return count
