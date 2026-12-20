"""Owner-managed permissions for review only. No send, queue or export route."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles
from ...models import Role, User
from ...services import audit, civic_observers as observers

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
        raise HTTPException(400, detail=str(exc)) from None
    except Exception:
        raise HTTPException(503, detail="Observer permissions are temporarily unavailable.") from None
    audit.record(db, action="observers." + action, actor_user_id=user.id,
                 actor_email=user.email, actor_role=user.role.value,
                 target_type="observer_directory", target_id="permissions",
                 detail="Owner updated a review permission")
    return result


@router.post("")
def add(body: Permission, db: Session = Depends(get_db),
        user: User = Depends(require_roles(Role.OWNER))):
    return _edit(db, user, "add", lambda: observers.add_permission(db, body.model_dump()))


@router.post("/revoke")
def revoke(body: Mailbox, db: Session = Depends(get_db),
           user: User = Depends(require_roles(Role.OWNER))):
    return _edit(db, user, "revoke", lambda: observers.revoke_permission(db, body.email))
