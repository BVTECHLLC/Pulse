"""One-hour service visits offered on a specific invoice, after settlement only."""
from datetime import datetime, timedelta
from urllib import request
import json
import re
import secrets

from email_validator import EmailNotValidError, validate_email
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, StrictBool, StrictInt
from fastapi.responses import JSONResponse
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles, is_staff
from ...models import Client, Invoice, InvoiceStatus, Role, ServiceWindow, ServiceNotice, SupportTicket, User
from ...models import AuditLog, CLIENT_ROLES, Device, IntegrationConnection, SoftwareDevice, SoftwarePlan
from ...services import audit, client_service as svc, library, secure_config, sla, software, stripe_pay

router = APIRouter(prefix="/api/service", tags=["client service"])
admins = require_roles(Role.OWNER, Role.TECH, Role.CLIENT_ADMIN)
staff = require_roles(Role.OWNER, Role.TECH)
clients = require_roles(Role.CLIENT_ADMIN, Role.CLIENT_VIEWER)


@router.get("/start")
def start(response: Response, db: Session = Depends(get_db), user: User = Depends(clients)):
    response.headers["Cache-Control"] = "private, no-store"
    c = db.get(Client, user.client_id) if user.client_id else None
    if not user.is_active or not c or not c.is_active:
        raise HTTPException(403, "Contact the service desk.")
    return svc.materials(db, user)


@router.get("/readiness")
def readiness(db: Session = Depends(get_db), user: User = Depends(staff)):
    conn = secure_config.get_platform(db, "stripe")
    counts = dict(db.query(ServiceNotice.state, svc.func.count(ServiceNotice.key))
                  .group_by(ServiceNotice.state).all())
    required = svc.ADMIN_DOCS + svc.STAFF_DOCS
    manifest = library.load_manifest()
    indexed = {d.doc_id:d for d in db.query(svc.LibraryDoc).all()}
    missing, ready = [], set()
    for row in manifest:
        doc = indexed.get(row["doc_id"])
        path = library.resolve_path(doc) if doc else None
        if not path or path.name != row["filename"] or path.stat().st_size != row["size"]:
            missing.append(row["doc_id"])
        elif doc.visibility == "client":
            ready.add(doc.doc_id)
    return {"stripe": stripe_pay.ledger_ready(conn),
            "mail": bool(svc.mailbox(db) or svc.get_settings().email_enabled),
            "catalog": {"total": len(manifest), "exceptions": missing},
            "notices": counts, "missing": sorted(set(required)-ready),
            "check": [{"key": n.key, "state":n.state} for n in db.query(ServiceNotice).filter(
                ServiceNotice.state.in_(["uncertain", "skipped"])).order_by(ServiceNotice.changed.desc()).limit(12)]}


@router.post("/test-portal-mail")
def test_portal_mail(request: Request, body: dict | None = None, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(Role.OWNER))):
    """Owner-initiated Graph loopback. No caller-controlled recipient or content."""
    if body or request.query_params:
        raise HTTPException(400, "This check takes no options.")
    return _mail_check(db, user, preview=False)


async def _no_preview_options(request: Request):
    raw = await request.body()
    if request.query_params or (raw and not re.fullmatch(rb"\s*\{\s*\}\s*", raw)):
        raise HTTPException(400, "This check takes no options.")


@router.post("/test-client-mail")
def test_client_mail(db: Session = Depends(get_db), user: User = Depends(require_roles(Role.OWNER)),
                     _=Depends(_no_preview_options)):
    """Send internal samples only. No customer data, service notices or opt-out tokens."""
    return _mail_check(db, user, preview=True)


def _mail_check(db, user, *, preview):
    from ...services.m365 import GraphClient

    # Serialize checks on the single platform connection across workers. The
    # audit commit below releases the lock before any external request.
    conn = (db.query(IntegrationConnection).filter_by(provider="m365_mailbox", client_id=None)
            .order_by(IntegrationConnection.id).with_for_update().first())
    cfg = conn.config if conn and conn.enabled and isinstance(conn.config, dict) else {}
    setup_error = "Connect the BVTech support mailbox in Microsoft 365 before testing portal mail."
    if not secure_config.configured(cfg, ("tenant_id", "client_id", "client_secret", "mailbox")):
        raise HTTPException(409, setup_error)
    try:
        sender = validate_email(str(cfg["mailbox"]).strip(), check_deliverability=False,
                                allow_smtputf8=False).normalized.lower()
    except EmailNotValidError:
        raise HTTPException(409, setup_error) from None
    if not sender.endswith("@bvtech.org") or sender != svc.get_settings().SUPPORT_EMAIL.strip().lower():
        raise HTTPException(409, setup_error)
    if preview and sender != "help@bvtech.org":
        raise HTTPException(409, setup_error)
    action = "service.portal_mail.attempt"
    if db.query(AuditLog.id).filter(AuditLog.action == action,
                                    AuditLog.ts >= svc.now()-timedelta(minutes=5)).first():
        raise HTTPException(429, "A portal mail check was attempted in the last five minutes. Check the support inbox.")

    reference = secrets.token_hex(6).upper()
    fields = dict(actor_user_id=user.id, actor_role=user.role.value,
                  target_type="client_mail_preview" if preview else "portal_mail", target_id=reference)
    if preview:
        warning = "Internal preview only. Never post a self-review.\n\n"
        messages = [(f"Internal preview {reference} · {subject}", warning + text)
                    for subject, text in (svc.welcome_copy("https://portal.bvtech.org"), svc.review_copy())]
    else:
        messages = [(f"BVTech portal mail check {reference}",
                     "This is an internal BVTech delivery check. Confirm that the received message "
                     "has one portal signature and no personal sign-off. No reply is needed.")]
    audit.record(db, action=action, **fields)
    accepted = 0
    try:
        graph = GraphClient(cfg["tenant_id"], cfg["client_id"], secure_config.get_secret(cfg, "client_secret"))
        for subject, text in messages:
            graph.send_mail(sender, [sender], subject, text, service="portal")
            accepted += 1
    except Exception:
        # The provider may already have accepted the message. Never fall back or retry.
        audit.record(db, action="service.portal_mail.uncertain", success=False,
                     detail=f"accepted={accepted} expected={len(messages)}", **fields)
        raise HTTPException(502, f"Delivery is uncertain. Check Inbox and Sent Items for {reference} before retrying.") from None
    audit.record(db, action="service.portal_mail.accepted", detail=f"accepted={accepted}", **fields)
    return {"accepted": True, "reference": reference}


def invoice(db, user, iid, lock=False):
    q = db.query(Invoice).filter_by(id=iid)
    i = (q.with_for_update() if lock else q).first()
    if not i or not is_staff(user) and (i.client_id != user.client_id or i.status == InvoiceStatus.DRAFT):
        raise HTTPException(404, "Invoice not found")
    c = db.get(Client, i.client_id)
    if not c or not c.is_active or i.status == InvoiceStatus.VOID:
        raise HTTPException(409, "This account or invoice is inactive.")
    return i


def slots(db, inv):
    return db.query(ServiceWindow).filter_by(invoice_id=inv.id,client_id=inv.client_id)


@router.get("/busy")
def busy(response: Response, db: Session = Depends(get_db)):
    # The public calendar only needs unavailable timestamps. Never return identifiers.
    response.headers["Cache-Control"] = "no-store"
    clock = svc.now()
    # Expired offers can no longer be selected. Only confirmed visits keep
    # their reservation until the end of the hour.
    busy_slots = db.query(ServiceWindow.slot).filter(
        ServiceWindow.slot >= (clock - timedelta(hours=1)).isoformat(),
        or_(ServiceWindow.confirmed_for.isnot(None),
            ServiceWindow.slot >= (clock + timedelta(hours=4)).isoformat()))
    return {"reserved": [s for (s,) in busy_slots if svc.slot_start(s)]}


@router.get("/invoice/{iid}")
def options(iid: int, db: Session = Depends(get_db), user: User = Depends(admins)):
    i = invoice(db,user,iid)
    rows = slots(db,i).order_by(ServiceWindow.slot).all()
    cutoff = svc.now()+timedelta(hours=4)
    return {"staff":is_staff(user), "paid": i.status == InvoiceStatus.PAID,
            "windows":[{"slot": w.slot, "ticket": w.ticket_id} for w in rows
                       if (dt := svc.slot_start(w.slot)) and (w.ticket_id or is_staff(user) or dt >= cutoff)]}


class Selection(BaseModel):
    slot: str = Field(max_length=32)
    review: bool = False


def check_free(dt, *, confirmed_hold=False):
    # Confirm the public Worker has shared-calendar support before offering times.
    try:
        with request.urlopen("https://bvtech.org/api/book/slots", timeout=6) as r:
            data = json.loads(r.read(64000))
        if data.get("calendar") != "shared-v1":
            raise ValueError()
        free = set(data["introOpen" if confirmed_hold else "slots"])
    except Exception:
        raise HTTPException(503, "Could not verify the intro calendar. Please retry later.")
    if not all((dt+timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%S.000Z") in free for m in (0,30)):
        raise HTTPException(409, "That hour is not open on the intro calendar.")


@router.post("/invoice/{iid}/offer")
def offer(iid: int, body: Selection, db: Session = Depends(get_db), user: User = Depends(staff)):
    try:
        dt = datetime.strptime(body.slot, "%Y-%m-%dT%H:%M").replace(tzinfo=svc.CT)
    except ValueError:
        raise HTTPException(422, "Choose a Central date and time.")
    if dt.minute or dt.weekday()>4 or not 9<=dt.hour<=16 or not (
            svc.now()+timedelta(hours=5) <= dt <= svc.now()+timedelta(days=13)):
        raise HTTPException(422, "Choose a weekday, 9 AM to 4 PM Central, 5 hours to 13 days ahead.")
    dt = dt.astimezone(svc.UTC)
    check_free(dt)
    i = invoice(db,user,iid,True)
    slots(db,i).filter(ServiceWindow.confirmed_for.is_(None),
        ServiceWindow.slot < (svc.now()+timedelta(hours=4)).isoformat()).delete(synchronize_session=False)
    existing = slots(db,i).count()
    if slots(db,i).filter(ServiceWindow.confirmed_for.isnot(None)).first() or existing >= 5:
        raise HTTPException(409, "Appointment confirmed or five options already offered.")
    if not db.query(User).filter_by(client_id=i.client_id,role=Role.CLIENT_ADMIN,is_active=True).first():
        raise HTTPException(409, "Add an active client administrator before offering an hour.")
    db.add(ServiceWindow(slot=dt.isoformat(),client_id=i.client_id,invoice_id=i.id))
    try:
        db.flush()
        if i.status in (InvoiceStatus.SENT,InvoiceStatus.PAID):
            svc.billing_notice(db, i, "options", new_offer=existing == 0)
        audit.record(db, action="service.offer", actor_user_id=user.id, client_id=i.client_id,
                     target_id=str(i.id), target_type="invoice", detail=dt.isoformat())
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That hour is already reserved.")
    return {"ok":True}


@router.post("/invoice/{iid}/withdraw")
def withdraw(iid: int, body: Selection, db: Session = Depends(get_db), user: User = Depends(staff)):
    i = invoice(db,user,iid,True)
    if not slots(db,i).filter_by(slot=body.slot,confirmed_for=None).delete(synchronize_session=False):
        raise HTTPException(409,"Only open options can be withdrawn.")
    audit.record(db, action="service.withdraw", actor_user_id=user.id, client_id=i.client_id,
                 target_id=str(i.id), target_type="invoice", detail=body.slot)
    return {"ok":True}


@router.post("/invoice/{iid}/book")
def book(iid: int, body: Selection, db: Session = Depends(get_db),
         user: User = Depends(require_roles(Role.CLIENT_ADMIN))):
    i = invoice(db,user,iid,True)
    w = slots(db,i).filter_by(slot=body.slot).with_for_update().first()
    if not w or i.status != InvoiceStatus.PAID or i.total <= 0:
        raise HTTPException(409, "A paid invoice and available hour are required.")
    if w.ticket_id:
        return {"ticket":w.ticket_id}
    dt = svc.slot_start(w.slot)
    if not dt or dt < svc.now()+timedelta(hours=4):
        raise HTTPException(409,"That option has expired. Ask BVTech for new times.")
    # The free calendar and paid reservations live in separate stores.
    # Reconcile a simultaneous free booking before finalizing the visit.
    check_free(dt,confirmed_hold=True)
    db.query(Client).filter_by(id=i.client_id).with_for_update().one()
    svc.seed_guides(db,i.client_id)
    local = dt.astimezone(svc.CT).strftime("%a %b %d, %Y at %I:%M %p Central")
    t = SupportTicket(client_id=i.client_id,created_by_user_id=user.id, priority="normal",
        subject=f"Service appointment · {local}", body=f"One hour reserved for paid invoice #{i.id}. "
        "Confirm the service contact and scope here. Keep passwords and access codes out of this thread.",
        created_at=svc.now())
    sla.stamp_due_dates(db,t)
    t.resolution_due_at = dt + timedelta(hours=1)
    t.first_response_due_at = dt  # the scheduled session starts the service window
    db.add(t)
    db.flush()
    w.booked_by, w.ticket_id, w.confirmed_for, w.wants_review = user.id, t.id, i.id, body.review
    try:
        db.flush()
        slots(db,i).filter(ServiceWindow.slot!=w.slot).delete(synchronize_session=False)
        for kind in ("confirmed","dispatch"):
            svc.enqueue(db,kind,user,i.id)
        if dt > svc.now()+timedelta(days=1):
            svc.enqueue(db,"reminder",user,i.id,due=dt-timedelta(days=1))
        if body.review:
            svc.enqueue(db,"review",user,t.id,state="consented")
        audit.record(db, action="service.book", actor_user_id=user.id, client_id=i.client_id,
                     target_id=str(i.id), target_type="invoice", detail=w.slot)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,"Refresh to see the confirmed time.")
    return {"ticket":t.id}


@router.get("/invoice/{iid}/calendar.ics")
def calendar(iid: int, db: Session = Depends(get_db), user: User = Depends(admins)):
    from icalendar import Calendar, Event
    i = invoice(db,user,iid)
    w = slots(db,i).filter_by(confirmed_for=i.id).first()
    if not w or i.status != InvoiceStatus.PAID:
        raise HTTPException(404, "No confirmed appointment")
    dt = svc.slot_start(w.slot)
    if not dt:
        raise HTTPException(409, "Please contact BVTech to verify the appointment time.")
    cal = Calendar()
    cal.add("prodid","-//BVTech LLC//Service//EN")
    cal.add("version","2.0")
    event = Event()
    for key, value in {"uid":f"service-{i.id}@bvtech.org", "summary":"BVTech service appointment",
        "dtstamp":svc.now(),"dtstart":dt,"dtend":dt+timedelta(hours=1),
        "description":"Sign in to your BVTech client portal for appointment details."}.items():
        event.add(key,value)
    cal.add_component(event)
    return Response(cal.to_ical(), media_type="text/calendar",
        headers={"Content-Disposition":'attachment; filename="BVTech-service.ics"', "Cache-Control":"no-store"})


class Roster(BaseModel):
    emails: list[str] = Field(min_length=1, max_length=50)
    approved: bool = False


@router.post("/team/{cid}")
def roster(cid: int, body: Roster, db: Session = Depends(get_db), user: User = Depends(staff)):
    """Explicitly reviewed roster only. No password, staff role or domain inference."""
    from ...core.security import hash_password, random_token
    from ...services import sso_provision
    c = db.query(Client).filter_by(id=cid, is_active=True).with_for_update().first()
    if not c:
        raise HTTPException(404, "Active client not found.")
    if not body.approved or not sso_provision.get_config(db).get("enabled"):
        raise HTTPException(409, "Confirm approval and enable client SSO before inviting a team.")
    if not db.query(User).filter_by(client_id=cid,role=Role.CLIENT_ADMIN,is_active=True).first():
        raise HTTPException(409, "Set up the client administrator first.")
    allowed = set(sso_provision.normalize_domains(c.sso_domains)) - svc.get_settings().staff_sso_domains()
    allowed = {d for d in allowed if sso_provision._explicit_client_ids(db,d) == {cid}}
    emails = set()
    for entry in body.emails:
        try:
            addr = validate_email(entry.strip(),check_deliverability=False,allow_smtputf8=False).normalized.lower()
        except EmailNotValidError:
            raise HTTPException(422, "Check each address. Use one work email per line.")
        if len(addr)>200 or addr.rsplit("@",1)[1] not in allowed:
            raise HTTPException(409, "Check every address against this client's authorized SSO domains.")
        emails.add(addr)
    existing = db.query(User).filter(svc.func.lower(User.email).in_(emails)).all()
    if any(u.client_id!=cid or not u.is_active or u.role not in svc.CLIENT_ROLES for u in existing):
        raise HTTPException(409,"An address cannot be invited. Review existing users before retrying.")
    todo = emails - {u.email.lower() for u in existing}
    if todo:
        # No shared password. Each account has an independent unknown secret.
        try:
            for addr in sorted(todo):
                person = User(client_id=cid,email=addr,role=Role.CLIENT_VIEWER,is_active=True,
                              provisioned_via="sso",password_hash=hash_password(random_token(32)))
                db.add(person)
                svc.welcome(db,person)
            svc.seed_guides(db,cid)
            audit.record(db,action="service.team",actor_user_id=user.id,client_id=cid,
                         target_type="client",target_id=str(cid),detail=f"SSO viewers added: {len(todo)}")
        except IntegrityError:
            db.rollback()
            raise HTTPException(409,"Team changed. Review your roster and retry.")
    return {"created":len(todo),"existing":len(existing)}


@router.get("/software/winget.json")
def windows_manifest(db: Session = Depends(get_db), user: User = Depends(clients)):
    c = db.get(Client, user.client_id) if user.client_id else None
    if not c or not c.is_active or not user.is_active:
        raise HTTPException(403, "Contact the service desk.")
    ids = software.packages_for(db.get(SoftwarePlan, c.id), user)
    if not ids:
        raise HTTPException(404, "No Windows apps are assigned to your account.")
    audit.record(db, action="software.manifest", actor_user_id=user.id, client_id=c.id,
                 target_type="user", target_id=str(user.id), detail=", ".join(ids))
    return JSONResponse(software.manifest(ids), headers={
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": 'attachment; filename="BVTech-apps.json"'})


def _software_client(db, cid, *, lock=False):
    q = db.query(Client).filter_by(id=cid, is_active=True)
    if not (q.with_for_update() if lock else q).first():
        raise HTTPException(404, "Active client not found.")


@router.get("/software/{cid}")
def software_team(cid: int, response: Response, db: Session = Depends(get_db), user: User = Depends(staff)):
    _software_client(db, cid)
    response.headers["Cache-Control"] = "private, no-store"
    return software.team(db, cid, db.get(SoftwarePlan, cid))


class PlanIn(BaseModel, extra="forbid"):
    approved: StrictBool = False
    packages: list[str] = Field(max_length=len(software.CATALOG))
    admin_packages: list[str] = Field(default_factory=list, max_length=len(software.CATALOG))
    microsoft365: StrictBool = False
    company_portal: StrictBool = False
    revision: StrictInt = Field(default=0, ge=0)


@router.put("/software/{cid}")
def save_software_plan(cid: int, body: PlanIn, db: Session = Depends(get_db), user: User = Depends(staff)):
    if not body.approved:
        raise HTTPException(409, "Confirm client approval before saving.")
    all_ids = body.packages + body.admin_packages
    if len(set(all_ids)) != len(all_ids) or any(key not in software.CATALOG for key in all_ids):
        raise HTTPException(422, "Choose each app once from the approved catalog.")
    _software_client(db, cid, lock=True)
    plan = db.get(SoftwarePlan, cid)
    values = body.model_dump(exclude={"approved", "revision"})
    if plan and all(getattr(plan, k) == v for k, v in values.items()):
        return {"revision": plan.revision}
    if body.revision != (plan.revision if plan else 0):
        raise HTTPException(409, "The plan changed. Reload and review the latest choices.")
    if not plan:
        plan = SoftwarePlan(client_id=cid)
        db.add(plan)
    for k, v in values.items():
        setattr(plan, k, v)
    plan.approved_by, plan.approved_at, plan.revision = user.id, software.now(), body.revision + 1
    audit.record(db, action="software.plan", actor_user_id=user.id, client_id=cid,
                 target_type="client", target_id=str(cid), detail=json.dumps(values))
    return {"revision": plan.revision}


class DeviceAssignment(BaseModel, extra="forbid"):
    approved: StrictBool = False
    user_id: StrictInt | None = Field(ge=1)
    previous_user_id: StrictInt | None = Field(default=None, ge=1)


@router.put("/software/{cid}/devices/{did}")
def assign_software_device(cid: int, did: int, body: DeviceAssignment,
                           db: Session = Depends(get_db), user: User = Depends(staff)):
    if not body.approved:
        raise HTTPException(409, "Verify the device and its custodian first.")
    _software_client(db, cid, lock=True)
    d = db.query(Device).filter_by(id=did, client_id=cid).with_for_update().first()
    link = db.get(SoftwareDevice, did)
    if not d or (link and link.client_id != cid):
        raise HTTPException(404, "Device unavailable.")
    if body.user_id is not None:
        if not db.query(User.id).filter(User.id == body.user_id, User.client_id == cid,
                User.is_active.is_(True), User.role.in_(CLIENT_ROLES)).first():
            raise HTTPException(404, "Active client user unavailable.")
        if not db.query(Device.id).filter(Device.id == did, Device.client_id == cid, software.eligible()).first():
            raise HTTPException(409, "Wait for this Windows agent to check in.")
    previous = link.user_id if link else None
    if previous == body.user_id:
        return {"user_id": previous}
    if previous != body.previous_user_id:
        raise HTTPException(409, "The device assignment changed. Reload and verify ownership.")
    if body.user_id is None:
        db.delete(link)
    else:
        if not link:
            link = SoftwareDevice(client_id=cid, device_id=did)
            db.add(link)
        link.user_id, link.approved_by, link.assigned_at = body.user_id, user.id, software.now()
    audit.record(db, action="software.device", actor_user_id=user.id, client_id=cid,
                 target_type="device", target_id=str(did),
                 detail=f"User ID {previous} to {body.user_id}")
    return {"user_id": body.user_id}
