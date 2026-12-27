"""One-hour service visits offered on a specific invoice, after settlement only."""
from datetime import datetime, timedelta
from urllib import request
import json

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles, is_staff
from ...models import Client, Invoice, InvoiceStatus, Role, ServiceWindow, ServiceNotice, SupportTicket, User
from ...services import audit, client_service as svc, library, secure_config, sla

router = APIRouter(prefix="/api/service", tags=["client service"])
admins = require_roles(Role.OWNER, Role.TECH, Role.CLIENT_ADMIN)
staff = require_roles(Role.OWNER, Role.TECH)
clients = require_roles(Role.CLIENT_ADMIN, Role.CLIENT_VIEWER)


@router.get("/start")
def start(db: Session = Depends(get_db), user: User = Depends(clients)):
    c = db.get(Client, user.client_id) if user.client_id else None
    if not c or not c.is_active:
        raise HTTPException(403, "Contact the service desk.")
    return svc.materials(db, user)


@router.get("/readiness")
def readiness(db: Session = Depends(get_db), user: User = Depends(staff)):
    conn = secure_config.get_platform(db, "stripe")
    cfg = conn.config if conn and conn.enabled else {}
    counts = dict(db.query(ServiceNotice.state, svc.func.count(ServiceNotice.key))
                  .group_by(ServiceNotice.state).all())
    required = svc.ADMIN_DOCS + svc.STAFF_DOCS
    ready = {d.doc_id for d in db.query(svc.LibraryDoc).filter_by(visibility="client")
             if d.doc_id in required and library.resolve_path(d)}
    return {"stripe": bool(secure_config.configured(cfg, ("secret_key","webhook_secret"))),
            "mail": bool(svc.mailbox(db) or svc.get_settings().email_enabled),
            "notices": counts, "missing": sorted(set(required)-ready),
            "check": [{"key": n.key, "state":n.state} for n in db.query(ServiceNotice).filter(
                ServiceNotice.state.in_(["uncertain", "skipped"])).order_by(ServiceNotice.changed.desc()).limit(12)]}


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
    cutoff = (svc.now() - timedelta(hours=1)).isoformat()
    return {"reserved": [s for (s,) in db.query(ServiceWindow.slot).filter(ServiceWindow.slot >= cutoff)]}


@router.get("/invoice/{iid}")
def options(iid: int, db: Session = Depends(get_db), user: User = Depends(admins)):
    i = invoice(db,user,iid)
    rows = slots(db,i).order_by(ServiceWindow.slot).all()
    return {"staff":is_staff(user), "paid": i.status == InvoiceStatus.PAID,
            "windows":[{"slot": w.slot, "ticket": w.ticket_id} for w in rows
                       if w.ticket_id or is_staff(user) or datetime.fromisoformat(w.slot) >= svc.now()+timedelta(hours=4)]}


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
    if slots(db,i).filter(ServiceWindow.confirmed_for.isnot(None)).first() or slots(db,i).count() >= 5:
        raise HTTPException(409, "Appointment confirmed or five options already offered.")
    if not db.query(User).filter_by(client_id=i.client_id,role=Role.CLIENT_ADMIN,is_active=True).first():
        raise HTTPException(409, "Add an active client administrator before offering an hour.")
    db.add(ServiceWindow(slot=dt.isoformat(),client_id=i.client_id,invoice_id=i.id))
    try:
        db.flush()
        if i.status in (InvoiceStatus.SENT,InvoiceStatus.PAID):
            svc.billing_notice(db,i,"options")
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
    dt = datetime.fromisoformat(w.slot)
    if dt < svc.now()+timedelta(hours=4):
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
    dt = datetime.fromisoformat(w.slot)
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
