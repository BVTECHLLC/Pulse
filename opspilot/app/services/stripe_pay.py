"""v0.57 Stripe payments — let clients pay an invoice online, auto-reconcile.

Creates a Stripe Checkout Session for a Pulse invoice and verifies inbound
webhooks (HMAC, per Stripe's scheme) to mark the invoice paid. stdlib HTTP; the
`_post` call is overridden in tests so session construction + webhook
verification are validated offline.
"""
from __future__ import annotations

import hashlib
import hmac
import json
from decimal import Decimal
import time
from urllib import error, parse
from urllib import request as urlrequest

API = "https://api.stripe.com/v1"
API_VERSION = "2026-12-16.endive"


def sandbox_enabled():
    """The real ledger accepts live keys only. Permit fixture ledgers in disposable CI."""
    from ..core.config import get_settings
    settings = get_settings()
    return settings.ENV == "test" and settings.DATABASE_URL in ("sqlite://", "sqlite:///:memory:")


def key_mode(key):
    if isinstance(key, str):
        if key.startswith(("rk_live_", "sk_live_")):
            return "live"
        if key.startswith(("rk_test_", "sk_test_")):
            return "test"
    return "missing"


def ledger_ready(conn):
    from . import secure_config
    cfg = conn.config if conn and conn.enabled else {}
    mode = key_mode(secure_config.get_secret(cfg, "secret_key"))
    signing = secure_config.get_secret(cfg, "webhook_secret") or ""
    return (mode == "live" or (mode == "test" and sandbox_enabled())) and signing.startswith("whsec_")



class StripeError(Exception):
    pass


def _post(secret_key: str, path: str, form: dict) -> dict:
    body = parse.urlencode(form).encode()
    # Same invoice and remaining balance share a Checkout Session during
    # its lifetime, including double clicks and retries from another browser.
    headers = {}
    if path == "checkout/sessions":
        headers["Idempotency-Key"] = "pulse-invoice-" + hashlib.sha256(body).hexdigest()
    req = urlrequest.Request(f"{API}/{path}", data=body, method="POST", headers={
        **headers, "Stripe-Version": API_VERSION, "Authorization": f"Bearer {secret_key}",
        "Content-Type": "application/x-www-form-urlencoded"})
    try:
        with urlrequest.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode())
    except error.HTTPError as e:
        raise StripeError(f"Stripe HTTP {e.code}") from None
    except Exception as e:  # noqa: BLE001
        raise StripeError("Stripe request failed") from None


def checkout_session_form(invoice, success_url: str, cancel_url: str,
                          amount: float | None = None) -> dict:
    """Build the form for a one-line Checkout Session. Charges `amount` (the
    remaining balance) when given, else the full invoice total."""
    charge = float(amount) if amount is not None else float(invoice.total or 0)
    if (invoice.currency or "USD").upper() != "USD":
        raise StripeError("Card checkout currently supports USD invoices only")
    amount_cents = int(Decimal(str(round(charge, 2))) * 100)
    if amount_cents <= 0:
        raise StripeError("amount to charge must be greater than zero")
    label = f"Invoice {invoice.number or invoice.id}"
    return {
        "mode": "payment",
        "integration_identifier": "hosted_web_0001",
        "origin_context": "web",
        "billing_address_collection": "required",
        "metadata[pulse_client]": str(invoice.client_id),
        "success_url": success_url,
        "cancel_url": cancel_url,
        "client_reference_id": str(invoice.id),
        "metadata[invoice_id]": str(invoice.id),
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": (invoice.currency or "usd").lower(),
        "line_items[0][price_data][unit_amount]": str(amount_cents),
        "line_items[0][price_data][product_data][name]": label,
    }


def existing_session(secret_key, session_id):
    req = urlrequest.Request(f"{API}/checkout/sessions/{parse.quote(session_id, safe='')}",
                            headers={"Authorization": f"Bearer {secret_key}"})
    try:
        with urlrequest.urlopen(req, timeout=10) as response:
            return json.loads(response.read())
    except Exception as exc:
        raise StripeError("Could not confirm previous checkout") from exc


def create_checkout(secret_key: str, invoice, success_url: str, cancel_url: str,
                    amount: float | None = None, previous: str | None = None) -> dict:
    form = checkout_session_form(invoice, success_url, cancel_url, amount=amount)
    if previous:
        old = existing_session(secret_key, previous)
        if old.get("status") == "open":
            if (old.get("amount_total") != int(form["line_items[0][price_data][unit_amount]"])
                    or old.get("currency") != "usd" or old.get("client_reference_id") != str(invoice.id)):
                raise StripeError("Existing session balance changed")
            return {"id": old["id"], "url": old.get("url")}
        if old.get("status") != "expired":
            raise StripeError("Awaiting reconciliation")
        form["metadata[previous]"] = previous
    res = _post(secret_key, "checkout/sessions", form)
    return {"id": res.get("id"), "url": res.get("url")}


def verify_webhook(payload: bytes, sig_header: str, signing_secret: str,
                   tolerance: int = 300, now: int | None = None) -> dict:
    """Verify a Stripe webhook signature and return the parsed event.

    Stripe-Signature looks like `t=<ts>,v1=<hex>`; the signed payload is
    `<ts>.<raw body>` HMAC-SHA256'd with the signing secret. Raises on mismatch.
    """
    if not sig_header or not signing_secret:
        raise StripeError("missing signature or signing secret")
    parts = dict(p.split("=", 1) for p in sig_header.split(",") if "=" in p)
    ts = parts.get("t")
    sent = parts.get("v1")
    if not ts or not sent:
        raise StripeError("malformed Stripe-Signature header")
    body = payload if isinstance(payload, (bytes, bytearray)) else str(payload).encode()
    signed = f"{ts}.".encode() + body
    expected = hmac.new(signing_secret.encode(), signed, hashlib.sha256).hexdigest()
    if not ts.isdigit() or len(ts) > 12 or not any(
            hmac.compare_digest(expected, part[3:]) for part in sig_header.split(",")
            if part.startswith("v1=") and part.isascii()):
        raise StripeError("signature mismatch")
    cur = now if now is not None else int(time.time())
    if abs(cur - int(ts)) > tolerance:
        raise StripeError("timestamp outside tolerance")
    try:
        event = json.loads(body.decode())
        if not isinstance(event, dict) or not isinstance(event.get("data"), dict):
            raise ValueError
        if not isinstance(event["data"].get("object"), dict):
            raise ValueError
        return event
    except ValueError:
        raise StripeError("invalid event") from None


def invoice_id_from_event(event: dict) -> int | None:
    """Pull our invoice id out of a checkout.session.completed / paid event."""
    obj = (event.get("data") or {}).get("object") or {}
    meta = obj.get("metadata") or {}
    raw = meta.get("invoice_id") or obj.get("client_reference_id")
    try:
        return int(raw) if raw is not None else None
    except (TypeError, ValueError):
        return None
