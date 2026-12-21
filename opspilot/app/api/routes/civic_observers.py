"""Owner-only permissions and separate one-time scheduling. No immediate send."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles
from ...models import Role, User
from ...services import audit, civic_observers as observers, observer_delivery as delivery

router = APIRouter(prefix="/outbound/review/observers", tags=["campaigns"])


class Mailbox(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=320)


class Permission(Mailbox):
    organization: str = Field(min_length=2, max_length=120)
    source_url: str = Field(max_length=500)
    consent_date: str = Field(max_length=10)
    consent_ref: str = Field(min_length=4, max_length=64)
    opted_in: StrictBool
    independent_organization: StrictBool
    public_channel_verified: StrictBool
    scope: str = Field(max_length=40)


def _edit(db, user, action, mutate):
    try:
        result = mutate()
    except observers.DirectoryError as exc:
        db.rollback()
        raise HTTPException(400, detail=str(exc)) from None
    except Exception:
        db.rollback()
        raise HTTPException(503, detail="Observer permissions are temporarily unavailable.") from None
    audit.record(db, action="observers." + action, actor_user_id=user.id,
                 actor_email=user.email, actor_role=user.role.value,
                 target_type="observer_directory", target_id="permissions",
                 detail="Owner updated observer settings")
    return result


@router.post("")
def add(body: Permission, db: Session = Depends(get_db),
        user: User = Depends(require_roles(Role.OWNER))):
    return _edit(db, user, "add", lambda: observers.add_permission(db, body.model_dump()))


@router.post("/revoke")
def revoke(body: Mailbox, db: Session = Depends(get_db),
           user: User = Depends(require_roles(Role.OWNER))):
    return _edit(db, user, "revoke", lambda: delivery.revoke(db, body.email))


class Schedule(Mailbox):
    consent_ref: str = Field(min_length=4, max_length=64)
    confirmed: StrictBool


class Cancellation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(pattern=r"^[a-f0-9]{32}$")


@router.get("/delivery")
def status(response: Response, db: Session = Depends(get_db),
           user: User = Depends(require_roles(Role.OWNER))):
    response.headers["Cache-Control"] = "private, no-store"
    try:
        return delivery.status(db)
    except Exception:
        raise HTTPException(503, detail="Invitation status unavailable.") from None


@router.post("/schedule")
def schedule(body: Schedule, response: Response, db: Session = Depends(get_db),
             user: User = Depends(require_roles(Role.OWNER))):
    response.headers["Cache-Control"] = "private, no-store"
    return _edit(db, user, "schedule", lambda: delivery.schedule(db, **body.model_dump()))


@router.post("/cancel")
def cancel(body: Cancellation, response: Response, db: Session = Depends(get_db),
           user: User = Depends(require_roles(Role.OWNER))):
    response.headers["Cache-Control"] = "private, no-store"
    return _edit(db, user, "cancel", lambda: delivery.cancel(db, id=body.id))


class Block(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(pattern=r"^[a-f0-9]{64}$")


class Automation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    active: StrictBool


@router.get("/board")
def board(response: Response, db: Session = Depends(get_db),
          user: User = Depends(require_roles(Role.OWNER))):
    from ...services import observer_board
    response.headers["Cache-Control"] = "private, no-store"
    try:
        return observer_board.snapshot(db)
    except Exception:
        raise HTTPException(503, detail="Observer history is temporarily unavailable.") from None


@router.post("/hold")
def hold(body: Block, response: Response, db: Session = Depends(get_db),
         user: User = Depends(require_roles(Role.OWNER))):
    from ...services import observer_board
    response.headers["Cache-Control"] = "private, no-store"
    return _edit(db, user, "hold", lambda: observer_board.block(db, body.id))


@router.post("/automation")
def automation(body: Automation, response: Response, db: Session = Depends(get_db),
               user: User = Depends(require_roles(Role.OWNER))):
    from ...services import outreach_guard, secure_config
    response.headers["Cache-Control"] = "private, no-store"
    def update():
        outreach_guard._lock(db)
        secure_config.upsert_platform(db, delivery.SETTINGS, "Observer scheduling", "System",
                                      {"active":body.active})
        return {"ok":True, "active":body.active}
    return _edit(db, user, "automation", update)
