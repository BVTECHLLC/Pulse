"""Owner-only mailbox profiles. No Graph credentials or raw headers in browser responses."""
from __future__ import annotations

from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from ...core.db import get_db
from ...core.deps import require_roles
from ...models import Role, User, M365Connection
from ...services import guardian as service
from ...services.guardian import Profile, MailFault
from ...services.guardian_policy import address, decide, target

router = APIRouter(tags=["email-filter"])
_OWNER = require_roles(Role.OWNER)
_PAGE = Path(__file__).resolve().parents[2] / "templates" / "guardian.html"


@router.get("/email-filter", response_class=HTMLResponse, include_in_schema=False)
def ef_page():
    return HTMLResponse(_PAGE.read_text(encoding="utf-8"), headers={"Cache-Control": "no-store"})


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")
    op: Literal["create", "settings", "scan", "rule", "release", "learn", "preview", "queue"]
    profile: int | None = Field(None, gt=0)
    rev: int | None = Field(None, gt=0)
    connection: int = Field(0, ge=0)
    mailbox: str = Field("", max_length=254)
    mode: Literal["off", "preview", "live"] | None = None
    strict: bool | None = None
    gov: bool | None = None
    learn: bool | None = None
    target: str = Field("", max_length=254)
    value: Literal["allow", "hold", "block", "remove"] | None = None
    message: str = Field("", max_length=1024)
    subject: str = Field("", max_length=300)


def snapshot(db, ident=None):
    rows = db.query(Profile).order_by(Profile.id).all()
    choices = [{"id": c.id, "name": c.display_name or c.tenant_id} for c in
               db.query(M365Connection).filter_by(status="connected").all()]
    profiles = [{"id": p.id, "tenant": p.tenant, "mailbox": p.mailbox, "client": p.client} for p in rows]
    p = next((p for p in rows if ident == p.id), None) if ident else (rows[0] if rows else None)
    if ident and not p:
        raise HTTPException(404, "Unknown profile.")
    data = {"profiles": profiles, "clients": choices, "selected": p.id if p else None, "state": None}
    if p:
        s = service.open_state(p)
        data["state"] = {k: s.get(k) for k in ("rules", "strict", "gov", "learn", "replies", "mode",
                           "stats", "error", "last_scan", "recent", "log", "backlog")}
        data["state"]["rev"] = p.revision
    return data


@router.get("/api/email-filter/state")
def ef_state(profile: int | None = None, db: Session = Depends(get_db), user: User = Depends(_OWNER)):
    try:
        return snapshot(db, profile)
    except MailFault as e:
        raise HTTPException(503, str(e)) from None


@router.post("/api/email-filter/action")
def action(body: Action, request: Request, db: Session = Depends(get_db), user: User = Depends(_OWNER)):
    if (request.headers.get("x-pulse-guard") != "1"
            or request.headers.get("sec-fetch-site", "same-origin") != "same-origin"
            or request.headers.get("content-type","").split(";")[0].strip() != "application/json"):
        raise HTTPException(403, "Use the Pulse owner console.")
    try:
        if body.op == "create":
            p = service.add(db, body.connection, body.mailbox, user.email)
            return snapshot(db, p.id)
        p = db.query(Profile).filter_by(id=body.profile).with_for_update().first()
        if not p:
            raise HTTPException(404, "Unknown profile.")
        if p.revision != body.rev:
            raise HTTPException(409, "Profile changed. Refresh before continuing.")
        s = service.open_state(p)
        op, detail = body.op, body.op
        if op == "preview":
            sender = address(body.target)
            m = {"from": {"emailAddress": {"address": sender}}, "subject": body.subject,
                 "internetMessageHeaders": [{"name":"Authentication-Results",
                    "value":"dmarc=pass header.from=" + sender.split("@")[1]}]}
            verdict, reason = decide(m, s)
            return dict(snapshot(db, p.id), result={"verdict": verdict, "reason": reason + " (assumes DMARC pass)"})
        if op == "queue":
            return dict(snapshot(db, p.id), queue=service.client(db, p).queue())
        if op == "settings":
            if body.mode == "live":
                service.client(db, p).folder("keep")
            service.set_mode(s, body.mode, body.strict, body.gov, body.learn)
            detail = f"Mode {body.mode} · strict {body.strict} · gov {body.gov} · replies {body.learn}"
        elif op == "rule":
            service.rule(s, body.target, body.value)
            detail = f"{body.value} {target(body.target)}"
        elif op == "release":
            service.release(service.client(db, p), s, body.message)
        elif op == "learn":
            service.refresh_contacts(service.client(db, p), p, s, deep=True)
        elif op == "scan":
            service.scan(db, p, s)
            detail = "Scan incomplete" if s["error"] else "Scan " + s["mode"]
        service.record(s, user.email, detail)
        service.persist(db, p, s)
        return snapshot(db, p.id)
    except (StaleDataError, IntegrityError):
        db.rollback()
        raise HTTPException(409, "Profile already exists or changed. Refresh the console.") from None
    except MailFault as e:
        raise HTTPException(502, str(e)) from None
    except ValueError as e:
        raise HTTPException(422, str(e)) from None
