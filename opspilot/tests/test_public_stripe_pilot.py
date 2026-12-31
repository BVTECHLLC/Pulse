"""Dedicated Stripe sandbox tests. No external requests or real credentials."""
import hashlib
import hmac
import json
import time
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import payments, stripe_pilot as pilot
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import (AuditLog, Client, Invoice, InvoiceStatus, License, Payment, Role,
                        ServiceNotice, ServiceWindow, SupportTicket, User)
from app.services import secure_config, stripe_pay

ROOT = "/api/payments/sandbox"
KEY = "sk_test_only_offline"
SECRET = "whsec_offline_pilot"


class StripePilot(unittest.TestCase):
    def setUp(self):
        for target in ("socket.getaddrinfo", "socket.socket.connect", "socket.socket.connect_ex"):
            self.enterContext(patch(target, side_effect=AssertionError("Offline tests")))
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, expire_on_commit=False, autoflush=False))
        self.actor = User(email="owner@example.org", password_hash="fixture", role=Role.OWNER)
        self.db.add_all([self.actor, Client(id=1, name="BVTech LLC"),
                         Invoice(id=1, client_id=1, status=InvoiceStatus.SENT, total=85, currency="USD")])
        self.db.commit()
        app = FastAPI()
        app.include_router(payments.router)
        app.dependency_overrides[current_user] = lambda: self.actor
        app.dependency_overrides[get_db] = lambda: self.db
        self.c = self.enterContext(TestClient(app))
        self.sdk = self.enterContext(patch.object(pilot.stripe, "StripeClient"))
        self.api = self.sdk.return_value.v1
        self.prices = [
            dict(id="price_" + kind, lookup_key=lookup, active=True, livemode=False,
                 currency="usd", unit_amount=8500, metadata={"bvtech_pilot": pilot.LABEL},
                 product=dict(active=True, livemode=False, tax_code="txcd_fixture"),
                 tax_behavior="exclusive",
                 recurring=dict(interval="month", interval_count=1) if kind == "seat" else None)
            for kind, lookup in pilot.PLANS.items()]
        self.api.prices.list.return_value.to_dict.return_value = {"data": self.prices}
        self.endpoints = self.api.webhook_endpoints
        self.endpoints.list.return_value.to_dict.return_value = {"data": [], "has_more": False}
        self.endpoint = dict(id="we_offline", url=pilot.CALLBACK, status="enabled", livemode=False,
                             enabled_events=list(pilot.EVENTS))
        self.endpoints.create.return_value.to_dict.return_value = dict(self.endpoint, secret=SECRET)
        self.create = self.api.checkout.sessions.create
        self.create.return_value.to_dict.return_value = dict(
            id="cs_test_offline", url="https://checkout.stripe.com/c/pay/fixture", livemode=False)
        self.tax = self.api.tax.settings.retrieve
        self.tax.return_value.to_dict.return_value = {"status": "active"}
        self.registrations = [{"status": "active", "livemode": False}]
        self.api.tax.registrations.list.return_value.to_dict.return_value = {"data": self.registrations}

    def post(self, path, data, status=200):
        result = self.c.post(ROOT + path, json=data)
        self.assertEqual(result.status_code, status, path)
        self.assertNotIn(KEY, result.text)
        self.assertNotIn(SECRET, result.text)
        return result.json()

    def connect(self):
        reply = self.post("/connect", {"secret_key": KEY})
        self.endpoints.list.return_value.to_dict.return_value["data"] = [self.endpoint]
        self.assertEqual(reply, {"configured": True, "webhook": pilot.CALLBACK})
        self.assertIsNone(secure_config.get_platform(self.db, "stripe"))
        self.assertNotIn(SECRET, json.dumps(pilot.config(self.db)))
        self.assertNotIn(KEY, json.dumps(pilot.config(self.db)))

    def test_recheck_destination_before_checkout_even_after_successful_setup(self):
        self.connect()
        listing = self.endpoints.list.return_value.to_dict.return_value
        endpoint = self.endpoint
        self.assertEqual(self.c.get(ROOT + "/status").json()["destination"], "enabled")
        for rows, reason in [
            ([], "missing"), ([dict(endpoint, url="https://example.org")], "missing"),
            ([dict(endpoint, livemode=True)], "missing"),
            ([dict(endpoint, status="disabled")], "disabled"),
            ([dict(endpoint, id="we_replaced")], "changed"),
            ([dict(endpoint, enabled_events=list(pilot.EVENTS[:-1]))], "incomplete"),
            ([endpoint, endpoint], "ambiguous"),
        ]:
            listing["data"] = rows
            state = self.c.get(ROOT + "/status").json()
            self.assertTrue(state["configured"])
            self.assertEqual(state["destination"], reason)
            self.post("/checkout", {"kind": "appointment"}, 409)
        listing.update(data=[endpoint], has_more=True)
        self.post("/checkout", {"kind": "seat"}, 409)
        self.create.assert_not_called()
        self.endpoints.create.assert_called_once()

    def test_restricted_key_error_does_not_leak_credentials(self):
        for error in [pilot.stripe.AuthenticationError, pilot.stripe.PermissionError]:
            self.api.prices.list.side_effect = error("fixture " + KEY)
            self.post("/connect", {"secret_key": KEY}, 502)
        self.endpoints.create.assert_not_called()

    def test_owner_boundary_and_key_modes(self):
        for role in (Role.TECH, Role.CLIENT_ADMIN, Role.CLIENT_VIEWER, Role.GUEST):
            self.actor.role = role
            self.assertEqual(self.c.get(ROOT + "/status").status_code, 403)
            self.post("/connect", {"secret_key": KEY}, 403)
            self.post("/checkout", {"kind": "seat"}, 403)
        self.actor.role = Role.OWNER
        self.post("/checkout", {"kind": "appointment"}, 409)
        for key in ("sk_live_not_a_key", "rk_live_not_a_key", "pk_test_not_a_key"):
            self.post("/connect", {"secret_key": key}, 400)
        self.sdk.assert_not_called()
        self.assertFalse(self.c.get(ROOT + "/status").json()["configured"])

    def test_destination_reuse_and_ambiguity(self):
        self.connect()
        self.assertEqual(self.sdk.call_args.kwargs["stripe_version"], stripe_pay.API_VERSION)
        settings, opts = self.endpoints.create.call_args.args
        self.assertEqual(settings["url"], "https://portal.bvtech.org" + ROOT + "/webhook")
        self.assertCountEqual(settings["enabled_events"], pilot.EVENTS)
        self.assertTrue(opts["idempotency_key"])
        listing = self.endpoints.list.return_value.to_dict.return_value
        listing["data"] = [self.endpoint]
        self.connect()
        self.endpoints.create.assert_called_once()
        for candidates in ([self.endpoint, self.endpoint], [dict(self.endpoint, status="disabled")],
                           [dict(self.endpoint, enabled_events=[])], [dict(self.endpoint, id="we_changed")]):
            listing["data"] = candidates
            self.post("/connect", {"secret_key": KEY}, 409)
        listing.update(data=[], has_more=True)
        self.post("/connect", {"secret_key": KEY}, 409)
        self.endpoints.create.assert_called_once()
        self.assertEqual(pilot.config(self.db)["endpoint"], "we_offline")

    def test_unverified_prices_block_provisioning(self):
        base = self.prices[1]
        for change in (dict(unit_amount=1), dict(livemode=True), dict(metadata={}), dict(currency="eur"),
                       dict(product={"active": False}), dict(recurring={"interval": "year", "interval_count": 1})):
            self.prices[1] = dict(base, **change)
            self.post("/connect", {"secret_key": KEY}, 409)
        self.endpoints.create.assert_not_called()
        self.assertFalse(pilot.config(self.db))

    def test_hosted_checkout_and_tax_controls(self):
        self.connect()
        self.post("/checkout", {"kind": "appointment", "tax": "false"}, 422)
        self.post("/checkout", {"kind": "appointment", "quantity": 20}, 422)
        for kind, mode, quantity in [("appointment", "payment", 1), ("seat", "subscription", 3)]:
            request = {"kind": kind, "tax": kind == "seat"}
            self.assertTrue(self.post("/checkout", request)["test"])
            params, opts = self.create.call_args.args
            self.assertEqual(params["mode"], mode)
            self.assertEqual(params["automatic_tax"]["enabled"], request["tax"])
            self.assertEqual(params["line_items"], [{"price": "price_" + kind, "quantity": quantity}])
            self.assertEqual(params["billing_address_collection"], "required")
            self.assertEqual(params["success_url"], pilot.RETURN)
            self.assertEqual(params["metadata"], {"bvtech_pilot": pilot.LABEL, "scenario": kind})
            self.post("/checkout", request)
            self.assertEqual(opts["idempotency_key"], self.create.call_args.args[1]["idempotency_key"])
        self.create.return_value.to_dict.return_value["livemode"] = True
        self.post("/checkout", {"kind": "appointment"}, 409)

    def test_tax_requested_fails_closed(self):
        self.connect()
        request = {"kind": "appointment", "tax": True}
        self.tax.return_value.to_dict.return_value["status"] = "pending"
        self.post("/checkout", request, 409)
        self.tax.return_value.to_dict.return_value["status"] = "active"
        self.registrations[0]["livemode"] = True
        self.post("/checkout", request, 409)
        self.registrations[0]["livemode"] = False
        self.prices[1]["product"].pop("tax_code")
        self.post("/checkout", request, 409)
        self.tax.side_effect = pilot.stripe.StripeError("synthetic failure " + KEY)
        self.post("/checkout", request, 502)
        self.assertFalse(self.c.get(ROOT + "/status").json()["tax"]["eligible"])
        self.create.assert_not_called()

    def webhook(self, event, secret=SECRET, path=ROOT + "/webhook"):
        raw = json.dumps(event).encode()
        stamp = str(int(time.time()))
        signature = hmac.new(secret.encode(), stamp.encode() + b"." + raw, hashlib.sha256).hexdigest()
        return self.c.post(path, content=raw, headers={"Stripe-Signature": f"t={stamp},v1={signature}"})

    def test_signed_receipts_never_authorize_customer_service(self):
        meta = {"bvtech_pilot": pilot.LABEL, "invoice_id": "1"}
        obj = dict(id="cs_test_receipt", mode="payment", client_reference_id="1", metadata=meta,
                   payment_status="paid", amount_total=8500, currency="usd")
        event = dict(id="evt_pilot", livemode=False, type="checkout.session.completed", data={"object": obj})
        self.assertEqual(self.webhook(event).status_code, 503)
        self.connect()
        self.assertEqual(self.webhook(event, secret="whsec_unrelated_fixture").status_code, 400)
        self.assertEqual(self.webhook(dict(event, livemode=True)).status_code, 400)
        self.assertEqual(self.webhook(dict(event, type="customer.created")).json(), {"ignored": True})
        other = dict(event, data={"object": dict(obj, metadata={})})
        self.assertEqual(self.webhook(other).json(), {"ignored": True})
        self.assertEqual(self.webhook(event).json(), {"received": True})
        self.assertEqual(self.webhook(event).json(), {"duplicate": True})
        invoice = dict(event, id="evt_invoice", type="invoice.paid", data={"object": {
            "parent": {"subscription_details": {"metadata": meta}}}})
        self.assertEqual(self.webhook(invoice).json(), {"received": True})
        self.assertEqual(self.webhook(event, path="/api/payments/webhook").status_code, 503)
        self.assertEqual(self.db.query(AuditLog).filter_by(action="stripe.sandbox_event").count(), 2)
        status = self.c.get(ROOT + "/status").json()
        self.assertEqual(status["received"], ["invoice.paid", "checkout.session.completed"])
        self.db.expire_all()
        self.assertEqual(self.db.get(Invoice, 1).status, InvoiceStatus.SENT)
        for model in (Payment, License, ServiceNotice, ServiceWindow, SupportTicket):
            self.assertEqual(self.db.query(model).count(), 0, model.__name__)

    def configure_live_fixture(self):
        """The SDK, transport and network are all isolated by this fixture."""
        self.key = "rk_live_offline_fixture"
        self.live_path = "/api/payments/invoices/1"
        self.live_status = "/api/payments/live-status"
        self.live_hook = "/api/payments/webhook"
        self.live_endpoint = dict(self.endpoint, url=payments._callback(), livemode=True,
                                  enabled_events=list(stripe_pay.PAID_EVENTS))
        self.listing = self.endpoints.list.return_value.to_dict.return_value
        self.listing["data"] = [self.live_endpoint]
        secure_config.upsert_platform(self.db, "stripe", "Stripe", "Payments",
                                      {"secret_key": self.key, "webhook_secret": SECRET})
        self.session = dict(id="cs_live_offline_fixture", url="https://checkout.stripe.com/c/pay/mock")
        self.transport = self.enterContext(patch.object(stripe_pay, "_post", return_value=self.session))

    def live_event(self, topic, state="unpaid", cents=8500, code=200, **overrides):
        obj = dict(id=self.session["id"], mode="payment", client_reference_id="1", payment_status=state,
                   currency="usd", amount_total=cents, metadata={"invoice_id": "1", "pulse_client": "1"})
        obj.update(overrides)
        reply = self.webhook(dict(type=topic, livemode=True, data={"object": obj}), path=self.live_hook)
        self.assertEqual(reply.status_code, code, reply.text)
        return reply.json()

    def test_live_preflight_read_only_and_owner_scoped(self):
        self.configure_live_fixture()
        for role in (Role.TECH, Role.CLIENT_ADMIN, Role.CLIENT_VIEWER):
            self.actor.role = role
            self.assertEqual(self.c.get(self.live_status).status_code, 403)
        self.sdk.assert_not_called()
        self.actor.role = Role.OWNER
        reply = self.c.get(self.live_status)
        self.assertEqual(reply.json()["destination"], "enabled")
        self.assertTrue(reply.json()["checkout_available"])
        self.assertNotIn(self.key, reply.text)
        self.assertNotIn(SECRET, reply.text)
        self.assertNotIn("we_offline", reply.text)
        self.endpoints.create.assert_not_called()
        self.transport.assert_not_called()
        self.assertEqual(self.db.query(Payment).count(), 0)

    def test_live_preflight_rechecks_before_creating_checkout(self):
        self.configure_live_fixture()
        endpoint = self.live_endpoint
        options = self.live_path + "/options"
        checkout = self.live_path + "/checkout"
        self.assertTrue(self.c.get(options).json()["stripe"])
        for rows, match in [
            ([], "missing"), ([dict(endpoint, livemode=False)], "missing"),
            ([dict(endpoint, url=pilot.CALLBACK)], "missing"), ([endpoint, endpoint], "ambiguous"),
            ([dict(endpoint, status="disabled")], "disabled"),
            ([dict(endpoint, enabled_events=["checkout.session.completed"])], "incomplete"),
        ]:
            self.listing["data"] = rows
            self.assertEqual(self.c.get(self.live_status).json()["destination"], match)
            self.assertFalse(self.c.get(options).json()["stripe"])
            self.assertEqual(self.c.post(checkout).status_code, 503)
        self.listing.update(data=[endpoint], has_more=True)
        self.assertEqual(self.c.post(checkout).status_code, 503)
        self.listing.update(data=[dict(endpoint, enabled_events=["*"])], has_more=False)
        self.assertTrue(self.c.get(options).json()["stripe"])
        for exc, reason in [(pilot.stripe.PermissionError, "permissions"),
                            (pilot.stripe.AuthenticationError, "invalid_key"),
                            (pilot.stripe.APIConnectionError, "unavailable")]:
            self.endpoints.list.side_effect = exc("fixture " + self.key)
            reply = self.c.get(self.live_status)
            self.assertEqual(reply.json()["destination"], reason)
            self.assertNotIn(self.key, reply.text)
            self.assertEqual(self.c.post(checkout).status_code, 503)
        self.transport.assert_not_called()

    def test_pending_locks_out_new_attempts_until_one_signed_success(self):
        self.configure_live_fixture()
        checkout = self.live_path + "/checkout"
        self.assertEqual(self.c.post(checkout).status_code, 200)
        self.live_event("checkout.session.completed", code=409, id="cs_live_unrelated")
        self.live_event("checkout.session.completed", code=400, currency="eur")
        self.assertFalse(self.db.query(AuditLog).filter_by(action="stripe.pending").count())
        for _ in range(2):
            self.live_event("checkout.session.completed")
        self.assertEqual(self.db.query(AuditLog).filter_by(action="stripe.pending").count(), 1)
        options = self.c.get(self.live_path + "/options").json()
        self.assertEqual(options["settlement"], "pending")
        self.assertFalse(options["stripe"] or options["can_bill"] or options["options"])
        self.assertEqual(self.c.post(checkout).status_code, 409)
        self.assertEqual(self.db.query(Payment).count(), 0)
        self.assertEqual(self.db.get(Invoice, 1).status, InvoiceStatus.SENT)
        self.transport.assert_called_once()
        # A new provider configuration failure cannot strand a signed delivery.
        self.listing["data"] = []
        self.assertTrue(self.live_event("checkout.session.async_payment_succeeded", "paid")["reconciled"])
        self.assertFalse(self.live_event("checkout.session.completed", "paid")["reconciled"])
        self.assertFalse(self.live_event("checkout.session.async_payment_failed")["reconciled"])
        self.assertEqual(self.db.query(Payment).count(), 1)
        self.assertEqual(self.db.get(Invoice, 1).status, InvoiceStatus.PAID)
        self.assertEqual(self.c.get(self.live_path + "/options").json()["balance"], 0)

    def test_failed_delayed_payment_requires_confirmed_unpaid_session_to_retry(self):
        self.configure_live_fixture()
        checkout = self.live_path + "/checkout"
        self.assertEqual(self.c.post(checkout).status_code, 200)
        self.live_event("checkout.session.async_payment_failed", "paid", code=400)
        for _ in range(2):
            self.live_event("checkout.session.async_payment_failed")
        self.live_event("checkout.session.completed")
        self.assertEqual(self.c.get(self.live_path + "/options").json()["settlement"], "failed")
        self.assertEqual(self.db.query(AuditLog).filter_by(action="stripe.failed").count(), 1)
        old = dict(id=self.session["id"], status="complete", payment_status="paid",
                   client_reference_id="1", currency="usd")
        self.transport.return_value = dict(self.session, id="cs_live_retry")
        with patch.object(stripe_pay, "existing_session", return_value=old):
            self.assertEqual(self.c.post(checkout).status_code, 502)
            self.transport.assert_called_once()
            old["payment_status"] = "unpaid"
            reply = self.c.post(checkout)
        self.assertEqual(reply.json()["session_id"], "cs_live_retry")
        self.assertEqual(self.transport.call_args.args[2]["metadata[previous]"], self.session["id"])
        self.assertIsNone(self.c.get(self.live_path + "/options").json()["settlement"])
        self.assertEqual(self.db.query(Payment).count(), 0)

    def test_balance_mismatch_requires_review_before_collecting_again(self):
        self.configure_live_fixture()
        checkout = self.live_path + "/checkout"
        self.assertEqual(self.c.post(checkout).status_code, 200)
        self.live_event("checkout.session.completed", "paid", cents=8400, code=409)
        options = self.c.get(self.live_path + "/options").json()
        self.assertEqual(options["settlement"], "review")
        self.assertFalse(options["can_bill"] or options["options"])
        self.assertEqual(self.c.post(checkout).status_code, 409)
        self.transport.assert_called_once()
        self.assertEqual(self.db.query(Payment).count(), 0)
