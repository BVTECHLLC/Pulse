"""v0.57 Payments — Stripe Checkout for invoices + auto-reconcile webhook."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.config import get_settings as app_settings
from ...core.deps import current_user, is_staff, require_roles
from ...models import AuditLog, Client, Invoice, InvoiceStatus, Payment, Role, User
from . import stripe_pilot
from ...services import audit, billing_payments, payment_methods, secure_config, stripe_pay

router = APIRouter(prefix="/api/payments", tags=["payments"])

router.include_router(stripe_pilot.router)

PROVIDER = "stripe"
METHODS_PROVIDER = "payment_methods"


def _ip(req: Request) -> str:
    return req.headers.get("cf-connecting-ip") or (req.client.host if req.client else "?")


def _base_url(request: Request) -> str:
    return app_settings().PUBLIC_BASE_URL.rstrip("/")


def _can_bill(db, user, inv):
    if is_staff(user):
        return True
    client = db.get(Client, inv.client_id)
    return bool(client and client.is_active and user.role == Role.CLIENT_ADMIN
                and user.client_id == inv.client_id)


def _callback():
    return app_settings().PUBLIC_BASE_URL.rstrip("/") + "/api/payments/webhook"


def _destination(conn):
    if not stripe_pay.ledger_ready(conn):
        return "disconnected"
    key = secure_config.get_secret(conn.config, "secret_key")
    if stripe_pay.key_mode(key) == "test" and stripe_pay.sandbox_enabled():
        return "fixture"
    return stripe_pay.live_destination(key, _callback())


@router.get("/live-status")
def live_status(db: Session = Depends(get_db), user: User = Depends(require_roles(Role.OWNER))):
    """No credentials, Stripe IDs or customer data are exposed by this check."""
    result = _destination(secure_config.get_platform(db, PROVIDER))
    return {"destination": result, "webhook": _callback(), "events": list(stripe_pay.PAID_EVENTS),
            "checkout_available": result == "enabled"}


def _last_checkout(db, inv):
    return db.query(AuditLog).filter_by(action="stripe.checkout", target_type="invoice",
        target_id=str(inv.id), client_id=inv.client_id, success=True).order_by(AuditLog.id.desc()).first()


def _settlement(db, inv, session):
    # Ledger status always wins. A late completed event cannot undo a signed failure.
    if not session:
        return None
    query = db.query(AuditLog.action).filter_by(target_type="invoice", target_id=str(inv.id),
        client_id=inv.client_id)
    if query.filter_by(action="stripe.review", detail=f"Check session {session}").first():
        return "review"
    row = query.filter_by(detail=session, success=True).filter(
        AuditLog.action.in_(("stripe.pending", "stripe.failed"))).order_by(AuditLog.id.desc()).first()
    return row[0].split(".")[1] if row else None


class StripeSettingsIn(BaseModel):
    secret_key: str | None = None
    webhook_secret: str | None = None


@router.get("/settings")
def get_settings(db: Session = Depends(get_db),
                 user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    return {"webhook": _callback(), "configured": secure_config.configured(cfg, ("secret_key",)),
            "ready": stripe_pay.ledger_ready(conn),
            "mode": stripe_pay.key_mode(secure_config.get_secret(cfg, "secret_key")),
            "has_webhook_secret": bool(secure_config.get_secret(cfg, "webhook_secret")),
            "fields": secure_config.public_view(cfg)}


@router.put("/settings")
def save_settings(body: StripeSettingsIn, request: Request, db: Session = Depends(get_db),
                  user: User = Depends(require_roles(Role.OWNER))):
    payload = {k: v.strip() for k, v in body.model_dump().items() if v and v.strip()}
    if not payload:
        raise HTTPException(400, "Enter a credential to save.")
    if "secret_key" in payload and stripe_pay.key_mode(payload["secret_key"]) != "live":
        raise HTTPException(400, "Use a live server key here. Test keys belong in the sandbox panel.")
    if "webhook_secret" in payload and not payload["webhook_secret"].startswith("whsec_"):
        raise HTTPException(400, "Enter the signing secret for the live endpoint.")
    prior = secure_config.get_platform(db, PROVIDER)
    if prior and "secret_key" in payload and "webhook_secret" not in payload and (
            stripe_pay.key_mode(secure_config.get_secret(prior.config, "secret_key")) == "test"):
        raise HTTPException(400, "Replace both credentials when moving to live mode.")
    conn = secure_config.upsert_platform(db, PROVIDER, "Stripe", "Payments", payload)
    audit.record(db, action="stripe.configure", actor_user_id=user.id, actor_email=user.email,
                 actor_role=user.role.value, target_type="integration", target_id=str(conn.id),
                 ip=_ip(request), detail="stripe credentials")
    cfg = conn.config or {}
    return {"ok": True, "configured": secure_config.configured(cfg, ("secret_key",)), "ready": stripe_pay.ledger_ready(conn)}


# --------------------------------------------------------------------------- #
# Multi-method payments (v0.59): PayPal, Venmo, Cash App, Zelle, bank wire,
# check, QuickBooks, custom — configured once, rendered on every invoice.
# --------------------------------------------------------------------------- #
class PaymentMethodsIn(BaseModel):
    # All fields optional; only the ones submitted are updated (partial save).
    # Mirrors payment_methods.ALL_FIELDS — kept as a free dict so adding a field
    # to the service needs no change here.
    fields: dict = {}


@router.get("/methods/settings")
def get_methods_settings(db: Session = Depends(get_db),
                         user: User = Depends(require_roles(Role.OWNER, Role.TECH))):
    conn = secure_config.get_platform(db, METHODS_PROVIDER)
    cfg = (conn.config if conn else None) or {}
    return {"fields": secure_config.public_view(cfg),
            "all_fields": payment_methods.ALL_FIELDS,
            "enabled": payment_methods.enabled_methods(cfg),
            "catalog": {k: {"label": v["label"], "emoji": v["emoji"], "fields": v["fields"]}
                        for k, v in payment_methods.METHODS.items()}}


@router.put("/methods/settings")
def save_methods_settings(body: PaymentMethodsIn, request: Request,
                          db: Session = Depends(get_db),
                          user: User = Depends(require_roles(Role.OWNER))):
    # Accept only known fields; trim to str so the vault stays clean.
    allowed = set(payment_methods.ALL_FIELDS)
    payload = {k: ("" if v is None else str(v).strip())
               for k, v in (body.fields or {}).items() if k in allowed}
    conn = secure_config.upsert_platform(db, METHODS_PROVIDER, "Payment Methods",
                                         "Payments", payload)
    audit.record(db, action="payment_methods.configure", actor_user_id=user.id,
                 actor_email=user.email, actor_role=user.role.value,
                 target_type="integration", target_id=str(conn.id), ip=_ip(request),
                 detail="payment methods")
    cfg = conn.config or {}
    return {"ok": True, "enabled": payment_methods.enabled_methods(cfg)}


@router.get("/invoices/{invoice_id}/options")
def invoice_pay_options(invoice_id: int, db: Session = Depends(get_db),
                        user: User = Depends(current_user)):
    """Every way THIS invoice can be paid — used by the client-facing invoice page.
    Scoped exactly like GET /invoices/{id}: a client sees only their own, and
    never a draft."""
    inv = db.get(Invoice, invoice_id)
    if not inv:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")
    if not is_staff(user):
        if inv.client_id != user.client_id or inv.status == InvoiceStatus.DRAFT:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")

    amount_paid = billing_payments.amount_paid(db, inv.id)
    bal = billing_payments.balance(inv, amount_paid)
    paid = inv.status == InvoiceStatus.PAID or bal <= 0
    # Pay links bill the REMAINING balance (partial payments shrink it).
    ctx = {"id": inv.id, "number": inv.number, "total": bal, "currency": inv.currency}

    staff = is_staff(user)
    authorized = _can_bill(db, user, inv)
    eligible = authorized and inv.status == InvoiceStatus.SENT and not paid
    last = _last_checkout(db, inv) if eligible else None
    settlement = _settlement(db, inv, last.detail) if last else None
    if settlement in ("pending", "review"):
        eligible = False
    stripe_conn = secure_config.get_platform(db, PROVIDER)
    stripe_on = (eligible and inv.currency.upper() == "USD" and
                 _destination(stripe_conn) in ("enabled", "fixture"))

    mconn = secure_config.get_platform(db, METHODS_PROVIDER)
    mcfg = (mconn.config if mconn and mconn.enabled else None) or {}
    # Preserve the staff preview of alternative payment instructions on drafts.
    preview = staff and inv.status == InvoiceStatus.DRAFT
    options = [] if paid or not (eligible or preview) else payment_methods.pay_options(mcfg, ctx)

    return {"invoice_id": inv.id, "number": inv.number, "total": inv.total,
            "amount_paid": round(amount_paid, 2), "balance": round(max(bal, 0.0), 2),
            "currency": inv.currency, "status": inv.status.value, "paid": paid,
            "staff": staff, "can_bill": eligible, "stripe": stripe_on and not paid,
            "settlement": settlement,
            "can_schedule": authorized and inv.status != InvoiceStatus.VOID and inv.total > 0,
            "note": (mcfg.get("methods_note") or "").strip() if eligible or preview else "",
            "options": options}


@router.post("/invoices/{invoice_id}/checkout")
def create_checkout(invoice_id: int, request: Request, db: Session = Depends(get_db),
                    user: User = Depends(require_roles(Role.OWNER, Role.TECH, Role.CLIENT_ADMIN))):
    inv = db.query(Invoice).filter_by(id=invoice_id).with_for_update().first()
    if not inv or not _can_bill(db, user, inv) or (not is_staff(user) and inv.status == InvoiceStatus.DRAFT):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")
    if inv.status != InvoiceStatus.SENT or inv.currency.upper() != "USD":
        raise HTTPException(409, "Only issued, unpaid USD invoices can use card checkout.")
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    secret = secure_config.get_secret(cfg, "secret_key")
    if not stripe_pay.ledger_ready(conn):
        raise HTTPException(503, "Card checkout is unavailable. Contact help@bvtech.org.")
    bal = billing_payments.balance(inv, billing_payments.amount_paid(db, inv.id))
    if bal <= 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "Invoice has no remaining balance")
    last = _last_checkout(db, inv)
    settlement = _settlement(db, inv, last.detail) if last else None
    if settlement in ("pending", "review"):
        raise HTTPException(409, "Payment is processing. Do not pay again.")
    if _destination(conn) not in ("enabled", "fixture"):
        raise HTTPException(503, "Card checkout is unavailable. Contact help@bvtech.org.")
    base = _base_url(request)
    try:
        sess = stripe_pay.create_checkout(str(secret), inv,
                                          f"{base}/invoice/{inv.id}?checkout=return", f"{base}/invoice/{inv.id}",
                                          amount=bal, previous=last.detail if last else None,
                                          failed=settlement == "failed")
        if not (sess.get("id") or "").startswith("cs_live_" if stripe_pay.key_mode(secret) == "live" else "cs_test_") or not (sess.get("url") or "").startswith("https://checkout.stripe.com/"):
            raise stripe_pay.StripeError("Missing checkout URL")
    except stripe_pay.StripeError:
        raise HTTPException(502, "Could not start checkout. Contact help@bvtech.org.")
    audit.record(db, action="stripe.checkout", actor_user_id=user.id, actor_email=user.email,
                 actor_role=user.role.value, target_type="invoice", target_id=str(inv.id),
                 client_id=inv.client_id, ip=_ip(request), detail=sess.get("id") or "")
    return {"ok": True, "url": sess.get("url"), "session_id": sess.get("id")}


@router.post("/webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """Public endpoint Stripe POSTs events to. The signature IS the auth."""
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    signing = secure_config.get_secret(cfg, "webhook_secret")
    if not stripe_pay.ledger_ready(conn):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Stripe webhook secret not configured")
    raw = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        event = stripe_pay.verify_webhook(raw, sig, str(signing))
    except stripe_pay.StripeError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Webhook verification failed: {e}")

    etype = event.get("type")
    if etype not in (*stripe_pay.PAID_EVENTS, stripe_pay.FAILED_EVENT):
        return {"ok": True, "ignored": etype}
    obj = (event.get("data") or {}).get("object") or {}
    meta = obj.get("metadata")
    inv_id = meta.get("invoice_id") if isinstance(meta, dict) else None
    if not isinstance(inv_id, str) or not inv_id.isdecimal() or len(inv_id) > 10:
        return {"ok": True, "ignored": "unrelated"}
    failed = etype == stripe_pay.FAILED_EVENT
    paid = obj.get("payment_status") == "paid"
    if failed and paid:
        raise HTTPException(400, "Conflicting payment status")
    if not paid and (obj.get("payment_status") != "unpaid" or etype == "checkout.session.async_payment_succeeded"):
        return {"ok": True, "ignored": "awaiting_settlement"}
    inv = db.query(Invoice).filter(Invoice.id == int(inv_id)).with_for_update().first()
    ref, cents = obj.get("id"), obj.get("amount_total")
    key = secure_config.get_secret(cfg, "secret_key") or ""
    if (not inv or obj.get("mode") != "payment" or obj.get("client_reference_id") != inv_id
            or not isinstance(ref, str) or len(ref) > 160
            or not ref.startswith("cs_live_" if stripe_pay.key_mode(key) == "live" else "cs_test_")
            or ("pulse_client" in meta and meta["pulse_client"] != str(inv.client_id))
            or type(cents) is not int or cents <= 0
            or obj.get("currency") != "usd" or inv.currency.upper() != "USD"
            or not key or event.get("livemode") is not key.startswith(("sk_live_", "rk_live_"))):
        raise HTTPException(400, "Checkout details do not match this invoice")
    if db.query(Payment.id).filter_by(invoice_id=inv.id, reference=ref).first():
        return {"ok": True, "reconciled": False}
    matching = db.query(AuditLog.id).filter_by(action="stripe.checkout", target_type="invoice",
        target_id=str(inv.id), client_id=inv.client_id, detail=ref, success=True).first()
    if not matching:
        raise HTTPException(409, "No matching checkout for this invoice")
    remaining = billing_payments.balance(inv, billing_payments.amount_paid(db, inv.id))
    if inv.status != InvoiceStatus.SENT or cents != round(remaining * 100):
        audit.record(db, action="stripe.review", target_type="invoice", target_id=str(inv.id),
                     client_id=inv.client_id, success=False, detail=f"Check session {ref}")
        raise HTTPException(409, "Reconcile payment and current invoice balance")
    if not paid:
        state = _settlement(db, inv, ref)
        if not state or (failed and state != "failed"):
            audit.record(db, action="stripe.failed" if failed else "stripe.pending",
                         target_type="invoice", target_id=str(inv.id), client_id=inv.client_id,
                         detail=ref)
        if failed:
            return {"ok": True, "reconciled": False}
        return {"ok": True, "ignored": "awaiting_settlement"}
    result = billing_payments.reconcile_from_external(db, inv, cents / 100, "card", ref)
    audit.record(db, action="stripe.invoice_paid", target_type="invoice",
                 target_id=str(inv.id), client_id=inv.client_id, ip=_ip(request),
                 detail=f"event={etype} session={ref}")
    return {"ok": True, "invoice_paid": inv.id, "reconciled": bool(result)}
