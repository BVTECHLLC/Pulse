"""Public access-request ('sign up') flow + staff review.

A submission creates a lead and emails both the requester (confirmation) and
SUPPORT_EMAIL (notice). It does NOT create an account — staff provision access
deliberately. Open self-provisioning into an MSP console would be unsafe.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import String, and_, cast, func
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from ...core.config import get_settings
from ...core.db import get_db
from ...core.deps import require_roles
from ...models import AuditLog, Role, SignupRequest, User
from ...services import audit, captcha, client_service, email, secure_config, suppression

router = APIRouter(prefix="/api", tags=["signup"])


def _ip(req: Request) -> str:
    return req.headers.get("cf-connecting-ip") or (req.client.host if req.client else "?")


class SignupIn(BaseModel):
    name: str
    email: EmailStr = Field(max_length=200)
    company: str | None = Field(default=None, max_length=200)
    message: str | None = None
    # In-house human check (filled by /human.js). Optional on the model so a
    # malformed/absent token yields a friendly 400 rather than a 422.
    pow: str | None = None
    hp_url: str | None = None


def _notify_signup(engine: Engine, request_id: int) -> None:
    """Choose one transport before sending. An uncertain delivery needs staff review."""
    try:
        with Session(engine) as db:
            lead = db.get(SignupRequest, request_id)
            if not lead:
                return
            settings = get_settings()
            muted = suppression.is_suppressed(db, lead.email)
            same_address = lead.email == settings.SUPPORT_EMAIL.strip().lower()
            cfg = client_service.mailbox(db)
            db.expunge(lead)

        # Release the database connection before contacting any mail provider.
        sender = email.send if settings.email_enabled else None
        if cfg:
            from ...services.m365 import GraphClient
            graph = GraphClient(cfg["tenant_id"], cfg["client_id"],
                                secure_config.get_secret(cfg, "client_secret"))

            def send_graph(to, subject, body, *, service):
                graph.send_mail(cfg["mailbox"], [to], subject, body, service=service)
                return True

            sender = send_graph

        def attempt(compose, *args):
            if not sender:
                return "disabled"
            try:
                return "accepted" if compose(*args, sender=sender) else "uncertain"
            except Exception:
                # A timeout may follow acceptance. Never retry via a second provider.
                return "uncertain"

        confirmation = "skipped" if muted or same_address else attempt(
            email.send_signup_confirmation, lead.email, lead.name)
        staff = attempt(email.send_signup_notice, lead.name, lead.email, lead.company, lead.message)
        with Session(engine) as db:
            audit.record(db, action="signup.notifications", target_type="signup_request",
                         target_id=str(request_id), detail=f"confirmation={confirmation} staff={staff}",
                         success=staff == "accepted" and confirmation in ("accepted", "skipped"))
    except Exception:
        logging.getLogger(__name__).error("Review notification status for access request %s", request_id)


@router.post("/signup", status_code=201)
def submit_signup(body: SignupIn, request: Request, tasks: BackgroundTasks,
                  db: Session = Depends(get_db)):
    """PUBLIC — no auth. Rate-limited in middleware (see main.py), gated by the
    in-house bot check + disposable-email block so the inbox stays spam-free."""
    if not body.name.strip():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Name is required")
    ok, why = captcha.guard({"pow": body.pow, "hp_url": body.hp_url}, email=str(body.email))
    if not ok:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, why)
    req = SignupRequest(name=body.name.strip()[:200], email=str(body.email).lower(),
                        company=(body.company or None), message=(body.message or None),
                        ip=_ip(request))
    db.add(req)
    db.commit()
    audit.record(db, action="signup.request", actor_email=req.email, ip=_ip(request),
                 target_type="signup_request", target_id=str(req.id),
                 detail=f"company={req.company or '-'}")
    tasks.add_task(_notify_signup, db.get_bind(), req.id)
    return {"ok": True, "message": "Thanks! We'll be in touch shortly."}


def _staff_notice(detail: str | None) -> str:
    states = [part[6:] for part in (detail or "").split() if part.startswith("staff=")]
    if len(states) == 1 and states[0] in ("accepted", "uncertain", "disabled"):
        return states[0]
    return "unknown"


@router.get("/signup-requests")
def list_signups(status_filter: str | None = None, db: Session = Depends(get_db),
                 user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    notices = db.query(
        AuditLog.target_id, AuditLog.detail,
        func.row_number().over(partition_by=AuditLog.target_id,
                               order_by=(AuditLog.ts.desc(), AuditLog.id.desc())).label("position"),
    ).filter_by(action="signup.notifications", target_type="signup_request").subquery()
    q = db.query(SignupRequest, notices.c.detail).outerjoin(notices, and_(
        notices.c.target_id == cast(SignupRequest.id, String), notices.c.position == 1))
    if status_filter:
        q = q.filter(SignupRequest.status == status_filter)
    else:
        q = q.order_by(SignupRequest.status.in_(("new", "contacted")).desc())
    rows = q.order_by(SignupRequest.created_at.desc(), SignupRequest.id.desc()).limit(200).all()
    return [
        {"id": r.id, "name": r.name, "email": r.email, "company": r.company,
         "message": r.message, "status": r.status, "created_at": r.created_at.isoformat(),
         "notice": _staff_notice(detail)}
        for r, detail in rows
    ]


class SignupUpdate(BaseModel):
    status: str
    expected_status: str | None = None


@router.patch("/signup-requests/{req_id}")
def update_signup(req_id: int, body: SignupUpdate, request: Request,
                  db: Session = Depends(get_db),
                  user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    valid = ("new", "contacted", "approved", "rejected")
    if body.status not in valid or (body.expected_status is not None and body.expected_status not in valid):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid status")
    q = db.query(SignupRequest).filter_by(id=req_id)
    if body.expected_status is not None:
        q = q.filter_by(status=body.expected_status)
    if not q.update({SignupRequest.status: body.status}, synchronize_session="fetch"):
        db.rollback()
        if db.get(SignupRequest, req_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Request not found")
        raise HTTPException(status.HTTP_409_CONFLICT, "Request changed. Refresh and review the latest status.")
    # The audit entry and the conditional update commit together.
    audit.record(db, action="signup.update", actor_user_id=user.id, actor_email=user.email,
                 actor_role=user.role.value, target_type="signup_request", target_id=str(req_id),
                 ip=_ip(request), detail=f"status={body.status}")
    return {"id": req_id, "status": body.status}
