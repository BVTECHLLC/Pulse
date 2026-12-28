"""Owner-only BVTech Stripe sandbox. This module has no customer ledger access."""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone
from typing import Literal

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, SecretStr, StrictBool
from sqlalchemy.orm import Session

from ...core.db import get_db
from ...core.deps import require_roles
from ...models import AuditLog, IntegrationConnection, Role, User
from ...services import audit, secure_config as vault, stripe_pay

router = APIRouter(prefix="/sandbox")
owner = require_roles(Role.OWNER)
PROVIDER = "stripe_sandbox"
CALLBACK = "https://portal.bvtech.org/api/payments/sandbox/webhook"
RETURN = "https://portal.bvtech.org/dashboard?tab=settings&panel=billing"
LABEL = "pulse_192"
EVENTS = ("checkout.session.completed", "checkout.session.async_payment_succeeded",
          "checkout.session.async_payment_failed", "invoice.paid", "invoice.payment_failed",
          "customer.subscription.updated", "customer.subscription.deleted")
PLANS = {"appointment": "bvtech_pulse_pilot_appointment", "seat": "bvtech_pulse_pilot_seat"}


class Connect(BaseModel):
    model_config = ConfigDict(extra="forbid")
    secret_key: SecretStr
    webhook_secret: SecretStr | None = None


class Run(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["appointment", "seat"]
    tax: StrictBool = False


def service(key):
    if stripe_pay.key_mode(key) != "test":
        raise HTTPException(400, "Only a Stripe sandbox server key is accepted here.")
    return stripe.StripeClient(key, stripe_version=stripe_pay.API_VERSION, max_network_retries=1,
                               http_client=stripe.RequestsClient(timeout=10)).v1


def call(method, *args):
    try:
        result = method(*args).to_dict()
    except stripe.AuthenticationError:
        raise HTTPException(502, "Stripe rejected the sandbox key. Reconnect with a fresh restricted test key.") from None
    except stripe.PermissionError:
        raise HTTPException(502, "Check the restricted key permissions shown above, including webhook endpoint access.") from None
    except stripe.StripeError:
        raise HTTPException(502, "Stripe could not complete this sandbox request. Check the key and its permissions.") from None
    if result.get("livemode") is True:
        raise HTTPException(409, "A live object cannot be used in the sandbox.")
    return result


def catalogue(api):
    prices = call(api.prices.list, {"lookup_keys": list(PLANS.values()), "active": True,
                                   "expand": ["data.product"]})["data"]
    found = {}
    for kind, lookup in PLANS.items():
        for p in prices:
            if p.get("lookup_key") != lookup:
                continue
            recurring = p.get("recurring") or {}
            product = p.get("product") or {}
            if (p.get("livemode") is not False or p.get("currency") != "usd" or p.get("unit_amount") != 8500
                    or (p.get("metadata") or {}).get("bvtech_pilot") != LABEL
                    or not isinstance(product, dict) or not product.get("active")
                    or (kind == "seat" and (recurring.get("interval") != "month" or recurring.get("interval_count") != 1))
                    or (kind == "appointment" and recurring)):
                continue
            found[kind] = p
    if len(found) != len(PLANS):
        raise HTTPException(409, "Use the BVTech LLC sandbox with the two verified pilot prices.")
    return found


def config(db):
    connection = vault.get_platform(db, PROVIDER)
    return (connection.config or {}) if connection and connection.enabled else {}


def destination_health(api, cfg):
    """Verify current Stripe configuration independently of saved secrets and event history."""
    listing = call(api.webhook_endpoints.list, {"limit": 100})
    matches = [x for x in listing["data"] if x.get("url") == CALLBACK and x.get("livemode") is False]
    if listing.get("has_more") or len(matches) > 1:
        return "ambiguous"
    if not matches:
        return "missing"
    endpoint = matches[0]
    if not cfg.get("endpoint") or endpoint.get("id") != cfg["endpoint"]:
        return "changed"
    if endpoint.get("status") != "enabled":
        return "disabled"
    if not set(EVENTS).issubset(endpoint.get("enabled_events") or []):
        return "incomplete"
    return "enabled"


def tax_check(api, prices):
    settings = call(api.tax.settings.retrieve)
    registrations = call(api.tax.registrations.list, {"status": "active", "limit": 100})
    active = sum(r.get("livemode") is False and r.get("status") == "active"
                 for r in registrations.get("data", []))
    missing = (settings.get("status_details") or {}).get("pending") or {}
    coded = all(p["product"].get("tax_code") and p.get("tax_behavior") in ("inclusive", "exclusive")
                for p in prices.values())
    return {"status": settings.get("status"), "missing": missing.get("missing_fields", []),
            "registrations": active, "prices_classified": coded,
            "eligible": bool(settings.get("status") == "active" and active and coded)}


@router.post("/connect")
def connect(body: Connect, db: Session = Depends(get_db), user: User = Depends(owner)):
    """Provision only the dedicated test destination. Never return either credential."""
    key = body.secret_key.get_secret_value().strip()
    api = service(key)
    catalogue(api)
    provided = body.webhook_secret.get_secret_value().strip() if body.webhook_secret else ""
    if provided and not provided.startswith("whsec_"):
        raise HTTPException(400, "Supply the Stripe sandbox signing secret.")
    listing = call(api.webhook_endpoints.list, {"limit": 100})
    matches = [x for x in listing["data"] if x.get("url") == CALLBACK and x.get("livemode") is False]
    if len(matches) > 1 or listing.get("has_more"):
        raise HTTPException(409, "Resolve ambiguous destinations in Stripe before connecting.")
    if matches:
        endpoint = matches[0]
        if endpoint.get("status") != "enabled" or not set(EVENTS).issubset(endpoint.get("enabled_events", [])):
            raise HTTPException(409, "Enable the sandbox destination and all required events in Stripe.")
        old = config(db)
        signing = provided or (vault.get_secret(old, "webhook_secret") if old.get("endpoint") == endpoint["id"] else None)
        if not signing:
            raise HTTPException(409, "This sandbox destination exists. Add its signing secret to reconnect.")
    else:
        endpoint = call(api.webhook_endpoints.create, {"url": CALLBACK, "enabled_events": list(EVENTS),
            "description": "BVTech Pulse internal sandbox only", "metadata": {"bvtech_pilot": LABEL}},
            {"idempotency_key": "bvtech-pulse-pilot-endpoint-v1"})
        signing = endpoint.get("secret")
        if (not signing or not signing.startswith("whsec_") or endpoint.get("livemode") is not False
                or endpoint.get("url") != CALLBACK or endpoint.get("status") != "enabled"):
            raise HTTPException(502, "Check the sandbox destination in Stripe before retrying.")
    vault.upsert_platform(db, PROVIDER, "Stripe pilot", "Payments",
        {"secret_key": key, "webhook_secret": signing, "endpoint": endpoint["id"]})
    audit.record(db, action="stripe.sandbox_connected", actor_user_id=user.id, target_type="stripe_sandbox")
    return {"configured": True, "webhook": CALLBACK}


@router.get("/status")
def status(db: Session = Depends(get_db), user: User = Depends(owner)):
    cfg = config(db)
    linked = vault.configured(cfg, ("secret_key", "webhook_secret"))
    result = {"configured": linked, "webhook": CALLBACK, "events": list(EVENTS), "destination": "disconnected"}
    if not linked:
        return result
    api = service(vault.get_secret(cfg, "secret_key"))
    prices = catalogue(api)
    result["destination"] = destination_health(api, cfg)
    try:
        result["tax"] = tax_check(api, prices)
    except HTTPException:
        result["tax"] = {"status": "unavailable", "eligible": False}
    result["received"] = [row.detail for row in db.query(AuditLog).filter_by(
        action="stripe.sandbox_event", target_type="stripe_sandbox").order_by(AuditLog.id.desc()).limit(6)]
    return result


@router.post("/checkout")
def checkout(body: Run, db: Session = Depends(get_db), user: User = Depends(owner)):
    cfg = config(db)
    if not vault.configured(cfg, ("secret_key", "webhook_secret")):
        raise HTTPException(409, "Connect the sandbox first.")
    api = service(vault.get_secret(cfg, "secret_key"))
    prices = catalogue(api)
    if destination_health(api, cfg) != "enabled":
        raise HTTPException(409, "Check status and repair the Stripe sandbox webhook before starting another test.")
    if body.tax and not tax_check(api, prices)["eligible"]:
        raise HTTPException(409, "Review tax settings, registrations and both product tax classifications first.")
    price = prices[body.kind]
    seat = body.kind == "seat"
    tag = {"bvtech_pilot": LABEL, "scenario": body.kind}
    params = {
        "mode": "subscription" if seat else "payment", "ui_mode": "hosted_page",
        "origin_context": "web", "integration_identifier": "hosted_web_0001",
        "success_url": RETURN, "cancel_url": RETURN, "metadata": tag,
        "billing_address_collection": "required", "automatic_tax": {"enabled": body.tax},
        "line_items": [{"price": price["id"], "quantity": 3 if seat else 1}],
    }
    if seat:
        params["subscription_data"] = {"metadata": tag}
    else:
        params["invoice_creation"] = {"enabled": True, "invoice_data": {"metadata": tag}}
    day = datetime.now(timezone.utc).date().isoformat()
    token = f"pilot-{price['id']}-{day}-{int(body.tax)}"
    session = call(api.checkout.sessions.create, params, {"idempotency_key": token})
    link = session.get("url") or ""
    if (session.get("livemode") is not False or not session.get("id", "").startswith("cs_test_")
            or not link.startswith("https://checkout.stripe.com/")):
        raise HTTPException(409, "Check today's test session in Stripe before restarting.")
    audit.record(db, action="stripe.sandbox_checkout", actor_user_id=user.id,
                 target_type="stripe_sandbox", detail=session["id"])
    return {"url": link, "test": True}


@router.post("/webhook")
async def webhook(request: Request, db: Session = Depends(get_db)):
    """A separate test event receipt log, never an invoice, seat, or service authorization."""
    cfg = config(db)
    signing = vault.get_secret(cfg, "webhook_secret")
    if not signing or stripe_pay.key_mode(vault.get_secret(cfg, "secret_key")) != "test":
        raise HTTPException(503, "Sandbox is disconnected.")
    try:
        event = stripe_pay.verify_webhook(await request.body(), request.headers.get("stripe-signature", ""), signing)
    except stripe_pay.StripeError:
        raise HTTPException(400, "Invalid sandbox signature.") from None
    eid, topic = event.get("id"), event.get("type")
    if event.get("livemode") is not False or not isinstance(eid, str) or not eid.startswith("evt_"):
        raise HTTPException(400, "Expected a test event.")
    obj = event["data"]["object"]
    meta = obj.get("metadata") or {}
    sub = ((obj.get("parent") or {}).get("subscription_details") or {}).get("metadata") or {}
    if topic not in EVENTS or LABEL not in (meta.get("bvtech_pilot"), sub.get("bvtech_pilot")):
        return {"ignored": True}
    # Serialize sandbox receipts on the dedicated singleton for concurrent webhook retries.
    db.query(IntegrationConnection).filter_by(provider=PROVIDER, client_id=None).with_for_update().first()
    fingerprint = hashlib.sha256(eid.encode()).hexdigest()
    if db.query(AuditLog.id).filter_by(action="stripe.sandbox_event", target_id=fingerprint).first():
        return {"duplicate": True}
    audit.record(db, action="stripe.sandbox_event", target_type="stripe_sandbox",
                 target_id=fingerprint, detail=topic)
    return {"received": True}
