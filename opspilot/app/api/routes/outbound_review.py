"""Owner preview for two separate lists. Reading never schedules outreach."""
from __future__ import annotations

import json
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, StrictBool
from sqlalchemy import func
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles
from ...models import CrmContact, Role, User
from ...services import civic_observers, crm, observer_delivery, outreach_guard, suppression
from ...services.prospecting import MARKETS
from . import civic_observers as observer_routes

router = APIRouter()
router.include_router(observer_routes.router)
_PAGE = 12


def _business(contact: CrmContact) -> dict | None:
    # Only return sourcing evidence. Free-form notes can include private details.
    try:
        evidence = json.loads(contact.notes or "{}")
        if not isinstance(evidence, dict):
            return None
        provider = evidence.get("listing_provider")
        if provider not in ("Google Places", "OpenStreetMap"):
            return None
        url = evidence.get("mailbox_url")
        if not isinstance(url, str):
            return None
        page = urlsplit(url)
        address = suppression.normalize(contact.email)
        domain = address.partition("@")[2]
        if (address.endswith((".test", ".invalid")) or not suppression.valid_email(address) or page.scheme != "https"
                or page.netloc.lower() not in {domain, "www." + domain}
                or page.query or page.fragment or "\\" in url):
            return None
    except (TypeError, ValueError):
        return None
    reasons = evidence.get("reasons")
    return {
        "id": contact.id, "revision": contact.updated_at.isoformat(),
        "company": contact.company, "score": contact.score,
        "market": MARKETS.get(contact.market, {}).get("name", contact.market),
        "industry": (contact.tags or [""])[0], "email": address,
        "source_url": url, "provider": provider,
        "date": str(evidence.get("reviewed_at") or "")[:10],
        "size": str(evidence.get("size_evidence") or "")[:180],
        "reasons": [r[:120] for r in reasons if isinstance(r, str)][:6]
        if isinstance(reasons, list) else [],
    }


def _review_page(db: Session, offset: int) -> dict:
    held = {suppression.normalize(row["email"]) for row in suppression.all_entries(db)}
    held.update(observer_delivery.private_addresses(db))
    contacts = (db.query(CrmContact)
                .filter(CrmContact.source == "scrape", CrmContact.status == "review",
                        CrmContact.do_not_contact.is_(False), CrmContact.client_id.is_(None),
                        CrmContact.email.isnot(None))
                .order_by(CrmContact.score.desc().nullslast(), CrmContact.created_at.desc(),
                          CrmContact.id.desc()))
    domains = outreach_guard.domain_holds(db)
    history = outreach_guard._read(db)["prior"]
    rows = []
    skipped = 0
    for contact in contacts.yield_per(100):
        address = suppression.normalize(contact.email)
        if (not address or address in held or outreach_guard.domain_key(address) in domains
                or outreach_guard.fingerprint(address) in history):
            continue
        item = _business(contact)
        if not item:
            continue
        held.add(address)
        if skipped < offset:
            skipped += 1
            continue
        from ...services.outbound import render
        headline, body = render(0, contact, "", "")
        item["preview"] = {"subject": headline, "body": body.partition("\n\n—\n")[0]}
        rows.append(item)
        if len(rows) > _PAGE:
            break
    return {"rows": rows[:_PAGE], "offset": offset, "page_size": _PAGE, "more": len(rows) > _PAGE}


@router.get("/outbound/review")
def review(response: Response, offset: int = Query(0, ge=0, le=1_000_000),
           db: Session = Depends(get_db), user: User = Depends(require_roles(Role.OWNER))):
    response.headers["Cache-Control"] = "private, no-store"
    return {
        "review_only": True,
        "business": _review_page(db, offset),
        "guard": outreach_guard.status(db),
        "observers": civic_observers.review_directory(db),
    }


class BusinessDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision: str
    basis: Literal["outreach:approved", "email:opt_in"]
    verified: StrictBool


@router.post("/outbound/review/business/{contact_id}")
def approve_business(contact_id: int, body: BusinessDecision, db: Session = Depends(get_db),
                     user: User = Depends(require_roles(Role.OWNER))):
    """One owner decision, recorded atomically. No delivery or queue operation."""
    if not body.verified:
        raise HTTPException(400, "Verify the source and the permission basis first.")
    contact = (db.query(CrmContact).filter(CrmContact.id == contact_id)
               .with_for_update().populate_existing().first())
    if (not contact or contact.source != "scrape" or contact.status != "review"
            or contact.do_not_contact or contact.client_id is not None
            or contact.updated_at.isoformat() != body.revision or not _business(contact)):
        raise HTTPException(409, "This review changed or is no longer available. Refresh first.")
    address = suppression.normalize(contact.email)
    tags = list(contact.tags or [])
    duplicate = (db.query(CrmContact.id).filter(CrmContact.id != contact.id,
                 func.lower(func.trim(CrmContact.email)) == address).first())
    if address in observer_delivery.private_addresses(db):
        raise HTTPException(409, "This address cannot be approved for business outreach.")
    if duplicate or {"outreach:approved", "email:opt_in"} & {str(t).strip().lower() for t in tags}:
        raise HTTPException(409, "An existing record or decision needs review.")
    contact.tags = [*tags, body.basis]
    contact.status = "new"
    try:
        # Check the proposed status against the same history and suppression
        # rules as dispatch, before making any change visible to other sessions.
        db.flush()
        if outreach_guard.fingerprint(address) in outreach_guard.holds(db):
            raise HTTPException(409, "Prior contact or a hold prevents approval.")
        crm.log_activity(db, contact, "status", subject="Owner review completed",
                         meta={"basis": body.basis, "from": "review", "to": "new"},
                         user_id=user.id, commit=False)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(503, "Approval unavailable. Refresh before retrying.") from None
    return {"ok": True, "status": "new", "basis": body.basis}


@router.get("/outbound/board")
def board(response: Response, db: Session = Depends(get_db),
          user: User = Depends(require_roles(Role.OWNER))):
    from ...services.outreach_board import snapshot
    response.headers["Cache-Control"] = "private, no-store"
    return snapshot(db)


@router.get("/outbound/publications")
def publications(response: Response, db: Session = Depends(get_db),
                 user: User = Depends(require_roles(Role.OWNER))):
    from ...services.publication_board import snapshot
    response.headers["Cache-Control"] = "private, no-store"
    return snapshot(db)


class DirectoryQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")
    term: str = ""
    market: str = ""
    kind: str = ""
    offset: int = 0


@router.post("/outbound/directory")
def directory(body: DirectoryQuery, response: Response, db: Session = Depends(get_db),
              user: User = Depends(require_roles(Role.OWNER))):
    # Search terms can include addresses. Keep them out of access logs.
    from ...services import outreach_board
    if (len(body.term) > 254 or len(body.market) > 60 or not 0 <= body.offset <= 1_000_000
            or (body.kind and body.kind not in outreach_board.KINDS)):
        raise HTTPException(400, "Check the search filters.")
    response.headers["Cache-Control"] = "private, no-store"
    return outreach_board.directory(db, **body.model_dump())


class Hold(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str


@router.post("/outbound/hold/{contact_id}")
def hold(contact_id: int, body: Hold, response: Response, db: Session = Depends(get_db),
         user: User = Depends(require_roles(Role.OWNER))):
    response.headers["Cache-Control"] = "private, no-store"
    address = suppression.normalize(body.email)
    contact = db.query(CrmContact).filter(CrmContact.id == contact_id).with_for_update().first()
    if not contact or not suppression.valid_email(address) or suppression.normalize(contact.email) != address:
        raise HTTPException(409, "The address changed. Refresh before choosing a contact.")
    try:
        if not contact.do_not_contact:
            contact.do_not_contact = True
            crm.log_activity(db, contact, "status", subject="Owner blocked outreach",
                             user_id=user.id, commit=False)
        if not suppression.suppress(db, address, "owner_hold"):
            raise ValueError()
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(503, "Hold unconfirmed. Check the suppression list.") from None
    return {"ok":True}
