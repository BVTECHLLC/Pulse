"""Offline BVTech LLC pilot. Exercise actual Pulse routes and the notice worker.

Use an isolated client domain, in-memory ledger and fake identities. No live
login, captcha, Stripe, calendar service, email delivery or public review.
Run from opspilot with python -m unittest discover -s tests -p 'test_public_bvtech_journey.py'.
"""
import base64
import hashlib
import hmac
import io
import json
import time
import unittest
from datetime import timedelta
from email import policy
from email.parser import BytesParser
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from icalendar import Calendar
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import (
    agent, invoices, library, onboarding, payments, posture, resources, service_windows, signup, tickets,
)
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import AuditLog, Client, LibraryDoc, Role, ServiceNotice, SignupRequest, SupportTicket, User
from app.services import client_service as svc, m365, secure_config, stripe_pay, suppression


class BVTechJourney(unittest.TestCase):
    def setUp(self):
        for target in ("socket.socket.connect", "socket.socket.connect_ex", "socket.getaddrinfo"):
            self.enterContext(patch(target, side_effect=AssertionError("Offline pilot")))
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, expire_on_commit=False, autoflush=False))
        self.tech = User(email="technician@provider.example.org", role=Role.TECH, password_hash="fixture")
        self.db.add(self.tech)
        self.db.commit()
        svc.library.seed(self.db)
        app = FastAPI()
        for module in (signup, resources, service_windows, library, onboarding,
                       invoices, tickets, payments, agent, posture):
            app.include_router(module.router)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[current_user] = lambda: self.actor
        self.client = self.enterContext(TestClient(app))
        self.enterContext(patch.object(signup.captcha, "guard", return_value=(True, "")))
        self.smtp = self.enterContext(patch.object(signup.email, "send", return_value=True))
        for key, value in {"SMTP_HOST": None, "PUBLIC_BASE_URL": "https://portal.bvtech.org",
                           "SUPPORT_EMAIL": "help@bvtech.org"}.items():
            self.enterContext(patch.object(svc.get_settings(), key, value))
        self.clock = self.enterContext(patch.object(svc, "now", return_value=svc.now()))
        secure_config.upsert_platform(self.db, "m365_mailbox", "Pilot", "mail", {
            "tenant_id": "offline", "client_id": "offline", "client_secret": "offline",
            "mailbox": "pilot@bvtech.org"})
        self.mail = self.enterContext(patch.object(m365.GraphClient, "_post_mime"))
        self.enterContext(patch.object(m365.GraphClient, "_post", side_effect=AssertionError("Expected MIME")))
        self.delivery = self.enterContext(patch.object(svc, "deliver", wraps=svc.deliver))

    @property
    def sent(self):
        return [(entry.args[1].kind, *entry.args[2]) for entry in self.delivery.call_args_list]

    def recipients(self, kind):
        return [dest for category, dest, _, _ in self.sent if category == kind]

    def call(self, actor, method, path, data=None, status=200, headers=None):
        self.actor = actor
        response = self.client.request(method, path, json=data, headers=headers)
        self.assertEqual(response.status_code, status, f"{method} {path} as {actor.role if actor else 'guest'}")
        if response.headers.get("content-type", "").startswith("application/json"):
            return response.json()
        return response.content

    def mime(self, post):
        message = BytesParser(policy=policy.default).parsebytes(base64.b64decode(post.args[1]))
        self.assertEqual(message["X-BVTech-Signature"], "bvtech-v2")
        return message

    def test_signup_queue_and_safe_staff_notice(self):
        path = "/api/signup-requests"
        # Older open requests must survive the 200-row cap even after a large closed batch.
        states = ["new", "contacted", "new", "contacted", "new"] + ["approved"] * 201
        for i, state in enumerate(states, 1):
            self.db.add(SignupRequest(id=i, name="Pilot", email=f"user{i}@example.org", status=state,
                                      created_at=svc.now() + timedelta(seconds=i)))
        for target, detail in [(1, "staff=accepted"), (1, "confirmation=accepted staff=uncertain"),
                               (2, "confirmation=disabled staff=accepted"), (3, "staff=disabled"),
                               (4, "confirmation=accepted staff=sensitive_fixture")]:
            self.db.add(AuditLog(action="signup.notifications", target_type="signup_request",
                                 target_id=str(target), detail=detail, ts=svc.now()))
        self.db.add(AuditLog(action="signup.notifications", target_type="other",
                             target_id="1", detail="staff=disabled"))
        self.db.commit()
        queries = []

        def record_query(conn, cursor, statement, *args):
            queries.append(statement)

        event.listen(self.db.bind, "before_cursor_execute", record_query)
        try:
            rows = self.call(self.tech, "GET", path)
        finally:
            event.remove(self.db.bind, "before_cursor_execute", record_query)
        self.assertEqual(len(queries), 1)
        self.assertEqual(len(rows), 200)
        self.assertEqual([(r["id"], r["notice"]) for r in rows[:5]],
                         [(5, "unknown"), (4, "unknown"), (3, "disabled"), (2, "accepted"), (1, "uncertain")])
        self.assertNotIn("sensitive_fixture", json.dumps(rows))
        filtered = self.call(self.tech, "GET", path + "?status_filter=contacted")
        self.assertEqual([r["id"] for r in filtered], [4, 2])

    def test_signup_stale_decision_preserves_newer_status(self):
        self.call(None, "POST", "/api/signup", dict(name="Pilot", email="pilot@example.org"), 201)
        lead, = self.call(self.tech, "GET", "/api/signup-requests")
        self.assertEqual(lead["notice"], "accepted")
        path = f"/api/signup-requests/{lead['id']}"
        self.call(self.tech, "PATCH", path, dict(status="contacted", expected_status="new"))
        self.call(self.tech, "PATCH", path, dict(status="rejected", expected_status="new"), 409)
        self.call(self.tech, "PATCH", path, dict(status="rejected", expected_status="invalid"), 400)
        self.call(self.tech, "PATCH", "/api/signup-requests/999", dict(status="approved", expected_status="new"), 404)
        current, = self.call(self.tech, "GET", "/api/signup-requests")
        self.assertEqual(current["status"], "contacted")
        self.assertEqual(self.db.query(AuditLog).filter_by(action="signup.update").count(), 1)
        self.assertEqual(self.call(self.tech, "PATCH", path, {"status": "approved"})["status"], "approved")

    def test_intake_suppression_and_transport_choice(self):
        data = dict(name="Pilot", email="muted@bvtech-pilot.example.org")
        self.assertTrue(suppression.suppress(self.db, data["email"]))
        self.call(None, "POST", "/api/signup", data, 201)
        self.mail.assert_called_once()
        self.assertEqual(str(self.mime(self.mail.call_args)["To"]), svc.get_settings().SUPPORT_EMAIL)
        self.smtp.assert_not_called()
        self.mail.reset_mock()
        with patch.object(svc.get_settings(), "SMTP_HOST", "smtp.example.org"):
            self.mail.side_effect = [TimeoutError("Ambiguous provider result"), None]
            self.call(None, "POST", "/api/signup", dict(data, email="new@bvtech-pilot.example.org"), 201)
            self.assertEqual(self.mail.call_count, 2)
            self.smtp.assert_not_called()
            self.assertEqual(str(self.mime(self.mail.call_args)["To"]), svc.get_settings().SUPPORT_EMAIL)
            events = self.call(self.tech, "GET", "/api/audit")
            self.assertTrue(any(e["action"] == "signup.notifications" and not e["success"]
                                and "confirmation=uncertain staff=accepted" in e["detail"] for e in events))
            secure_config.get_platform(self.db, "m365_mailbox").enabled = False
            self.db.commit()
            self.call(None, "POST", "/api/signup", dict(data, email="smtp@bvtech-pilot.example.org"), 201)
            self.assertEqual(self.mail.call_count, 2)
            self.assertCountEqual([m.args[0] for m in self.smtp.call_args_list],
                                  ["smtp@bvtech-pilot.example.org", svc.get_settings().SUPPORT_EMAIL])

    def onboard(self):
        addr = "admin@bvtech-pilot.example.org"
        self.call(None, "POST", "/api/signup", {
            "name": "Pilot Administrator", "email": addr, "company": "BVTech LLC",
            "message": "Two employees need help getting started on new laptops."
        }, 201)
        self.smtp.assert_not_called()
        confirmation, notice = [self.mime(post) for post in self.mail.call_args_list]
        self.assertEqual(str(confirmation["To"]), addr)
        self.assertIn("received", str(confirmation["Subject"]))
        self.assertEqual(str(notice["To"]), svc.get_settings().SUPPORT_EMAIL)
        self.assertIn("BVTech LLC", notice.get_body(("plain",)).get_content())
        self.assertIn('href="https://portal.bvtech.org/dashboard"', notice.get_body(("html",)).get_content())
        self.mail.reset_mock()
        lead, = self.call(self.tech, "GET", "/api/signup-requests")
        for state in ("contacted", "approved"):
            updated = self.call(self.tech, "PATCH", f"/api/signup-requests/{lead['id']}", {"status": state})
            self.assertEqual(updated["status"], state)
        self.assertEqual(self.db.query(Client).count(), 0)
        request = dict(name=lead["company"], contact_email=lead["email"],
                       contact_name=lead["name"], verified_sso_admin=True)
        result = self.call(self.tech, "POST", "/api/clients/onboard", request, 201)
        self.assertIsNone(result["temp_password"])
        self.assertTrue(result["welcome_queued"] and result["sso_admin"])
        self.assertTrue(result["enroll_token"])
        self.enroll_token = result["enroll_token"]
        self.call(self.tech, "POST", "/api/clients/onboard", request, 409)
        cid = result["client_id"]
        roster = ["alex@bvtech-pilot.example.org", "casey@bvtech-pilot.example.org"]
        path = f"/api/service/team/{cid}"
        self.call(self.tech, "POST", path, dict(approved=False, emails=roster), 409)
        self.call(self.tech, "POST", path, dict(approved=True, emails=roster + [self.tech.email]), 409)
        batch = dict(approved=True, emails=roster + [roster[0].upper()])
        self.assertEqual(self.call(self.tech, "POST", path, batch), {"created": 2, "existing": 0})
        self.assertEqual(self.call(self.tech, "POST", path, batch), {"created": 0, "existing": 2})
        users = {u.email: u for u in self.db.query(User).filter_by(client_id=cid)}
        self.assertCountEqual(users.keys(), [addr, *roster])
        self.assertEqual(users[addr].role, Role.CLIENT_ADMIN)
        for email in roster:
            self.assertEqual(users[email].role, Role.CLIENT_VIEWER)
        self.assertTrue(all(u.is_active and u.provisioned_via == "sso" for u in users.values()))
        return users[addr], [users[email] for email in roster]

    def approve_software(self, admin, employees):
        path = f"/api/service/software/{admin.client_id}"
        plan = dict(approved=True, packages=["Mozilla.Firefox"], admin_packages=["7zip.7zip"],
                    microsoft365=True, company_portal=True)
        self.call(admin, "GET", "/api/service/software/winget.json", status=404)
        self.call(admin, "PUT", path, plan, 403)
        self.call(self.tech, "PUT", path, dict(plan, approved=False), 409)
        self.call(self.tech, "PUT", path, dict(plan, packages=["Unapproved.App"]), 422)
        saved = self.call(self.tech, "PUT", path, plan)
        self.assertEqual(self.call(self.tech, "PUT", path, plan), saved)
        self.call(self.tech, "PUT", path, dict(plan, packages=[]), 409)
        svc.process(self.db)
        svc.process(self.db)
        self.assertCountEqual(self.recipients("welcome"), [u.email for u in [admin, *employees]])
        for kind, _, _, body in self.sent:
            if kind == "welcome":
                self.assertIn("/portal", body)
                self.assertFalse(self.enroll_token in body)

    def verify_materials(self, admin, employees):
        readiness = self.call(self.tech, "GET", "/api/service/readiness")
        self.assertGreater(readiness["catalog"]["total"], 0)
        required = set(svc.ADMIN_DOCS + svc.STAFF_DOCS)
        self.assertFalse(required.intersection(readiness["catalog"]["exceptions"]))
        self.assertEqual(readiness["missing"], [])
        internal = self.db.query(LibraryDoc).filter_by(visibility="internal").first()
        self.assertIsNotNone(internal)
        for person in [admin, *employees]:
            setup = self.call(person, "GET", "/api/service/start")
            self.assertTrue(setup["guides"])
            self.assertCountEqual([link["url"] for link in setup["apps"]],
                                  ["/academy", "https://www.microsoft365.com/", "https://portal.manage.microsoft.com/"])
            packages = ["Mozilla.Firefox"] + (["7zip.7zip"] if person == admin else [])
            software = setup["software"]
            self.assertEqual({p["id"]: p["verified"] for p in software["packages"]},
                             {name: False for name in packages})
            manifest = self.call(person, "GET", software["manifest_url"])
            source, = manifest["Sources"]
            self.assertEqual(source["SourceDetails"]["Name"], "winget")
            self.assertCountEqual(source["Packages"], [{"PackageIdentifier": k} for k in packages])
            expected = svc.STAFF_DOCS + (svc.ADMIN_DOCS if person == admin else [])
            self.assertCountEqual([d["url"] for d in setup["docs"]],
                                  [f"/api/library/{doc}/download" for doc in expected])
            for doc in setup["docs"]:
                self.assertTrue(self.call(person, "GET", doc["url"]).startswith(b"%PDF"), doc["url"])
            self.call(person, "GET", f"/api/library/{internal.doc_id}/download", status=404)
        wizard = self.call(admin, "GET", f"/api/onboarding/{admin.client_id}")
        self.assertEqual(wizard["client"], "BVTech LLC")
        self.assertTrue({"profile", "team"} <= {s["key"] for s in wizard["steps"] if s["done"]})

    def enroll_device(self, employee, number):
        cid = employee.client_id
        poll = f"/api/agent/onboarding/{cid}"
        registration = self.call(None, "POST", "/api/agent/enroll", {
            "enroll_token": self.enroll_token, "hostname": f"PILOT-{number:02d}", "os": "Windows 11"
        })
        device = registration["device_id"]
        headers = {"X-Enroll-Id": registration["enroll_id"], "X-Agent-Key": registration["agent_key"]}
        pending = self.call(self.tech, "GET", poll)
        self.assertEqual(pending["device"]["id"], device)
        self.assertFalse(pending["device"]["checked_in"])
        if number == 1:
            wizard = self.call(self.tech, "GET", f"/api/onboarding/{cid}")
            self.assertFalse(next(s["done"] for s in wizard["steps"] if s["key"] == "telemetry"))
        path = f"/api/service/software/{cid}/devices/{device}"
        assignment = dict(approved=True, user_id=employee.id)
        self.call(self.tech, "PUT", path, assignment, 409)
        metrics = {"cpu_pct": 10, "ram_pct": 45, "disk_pct": 28, "av_status": "on",
                   "patch_status": "current", "platform": "windows", "logged_in_user": employee.email}
        self.call(None, "POST", "/api/agent/checkin", metrics, headers=headers)
        online = self.call(self.tech, "GET", poll)["device"]
        self.assertTrue(online["checked_in"] and online["online"])
        self.call(employee, "PUT", path, assignment, 403)
        self.call(self.tech, "PUT", path, assignment)
        return device, headers

    def verify_software(self, admin, employees):
        inventory = [
            dict(name="Mozilla Firefox (x64 en-US)", version="140.0", publisher="Mozilla"),
            dict(name="7-Zip 25.01 (x64)", version="25.01", publisher="Igor Pavlov"),
        ]
        for number, employee in enumerate([*employees, admin], 1):
            device, headers = self.enroll_device(employee, number)
            if number == 1:
                self.support_request(employee)
            items = inventory if employee == admin else inventory[:1]
            report = self.call(None, "POST", "/api/agent/inventory", {"software": items + items}, headers=headers)
            self.assertEqual(report["stored"], len(items))
            software = self.call(admin, "GET", f"/api/devices/{device}/software")
            self.assertCountEqual([r["name"] for r in software["software"]], [r["name"] for r in items])
            setup = self.call(employee, "GET", "/api/service/start")["software"]
            self.assertEqual([d["hostname"] for d in setup["devices"]], [f"PILOT-{number:02d}"])
            self.assertEqual(len(setup["packages"]), len(items))
            self.assertTrue(all(p["verified"] for p in setup["packages"]))
        team = self.call(self.tech, "GET", f"/api/service/software/{admin.client_id}")
        self.assertEqual(len(team["devices"]), 3)
        for device in team["devices"]:
            self.assertCountEqual(device["expected"], device["verified"])
        snapshot, = self.call(self.tech, "POST", "/api/posture/snapshot")["snapshots"]
        self.assertEqual(snapshot["client_id"], admin.client_id)
        self.assertIsNotNone(snapshot["score"])
        wizard = self.call(admin, "GET", f"/api/onboarding/{admin.client_id}")
        self.assertTrue(wizard["complete"], wizard["next_step"])

    def support_request(self, employee):
        request = dict(subject="Missing application", body="Please check the assigned apps for Pilot 1.",
                       review_reminder=False)
        tid = self.call(employee, "POST", "/api/tickets", request, 201)["id"]
        path = f"/api/tickets/{tid}"
        self.assertEqual(self.call(employee, "GET", path)["client_id"], employee.client_id)
        self.call(self.tech, "POST", path + "/comments", {"body": "Internal handoff", "internal": True}, 201)
        public = {"body": "Please reopen Company Portal and verify the app appears."}
        self.call(self.tech, "POST", path + "/comments", public, 201)
        visible = self.call(employee, "GET", path + "/comments")
        self.assertEqual([r["body"] for r in visible], [public["body"]])
        self.call(self.tech, "PATCH", path, {"status": "resolved"})
        self.assertEqual(self.db.query(ServiceNotice).filter_by(kind="review").count(), 0)

    @patch.object(stripe_pay, "sandbox_enabled", return_value=True, create=True)
    def settle_checkout(self, admin, employee, invoice_id, service, choice, sandbox):
        # Only the transport is mocked. Pulse validates the webhook and writes the ledger.
        signing = "whsec_bvtech_offline_fixture"
        secure_config.upsert_platform(self.db, "stripe", "Stripe", "payments", {
            "secret_key": "sk_test_bvtech_offline_fixture", "webhook_secret": signing})
        path = f"/api/payments/invoices/{invoice_id}"
        session = dict(id="cs_test_bvtech_pilot", url="https://checkout.stripe.com/c/pay/fixture")
        self.assertTrue(self.call(admin, "GET", path + "/options")["stripe"])
        with patch.object(stripe_pay, "_post", return_value=session) as transport:
            self.call(employee, "POST", path + "/checkout", status=403)
            checkout = self.call(admin, "POST", path + "/checkout")
            transport.assert_called_once()
            form = transport.call_args.args[2]
        self.assertEqual(checkout["session_id"], session["id"])
        self.assertEqual(form["line_items[0][price_data][unit_amount]"], "8500")
        self.assertEqual(form["metadata[invoice_id]"], str(invoice_id))
        self.assertIn(f"/invoice/{invoice_id}?checkout=return", form["success_url"])

        def webhook(state, cents, expected=200):
            details = dict(id=checkout["session_id"], mode=form["mode"], payment_status=state,
                           client_reference_id=form["client_reference_id"], amount_total=cents,
                           currency=form["line_items[0][price_data][currency]"],
                           metadata={"invoice_id": form["metadata[invoice_id]"]})
            event = ("checkout.session.completed" if state == "unpaid"
                     else "checkout.session.async_payment_succeeded")
            raw = json.dumps(dict(type=event, livemode=False, data={"object": details})).encode()
            stamp = str(int(time.time()))
            sig = hmac.new(signing.encode(), stamp.encode() + b"." + raw, hashlib.sha256).hexdigest()
            response = self.client.post("/api/payments/webhook", content=raw,
                                        headers={"Stripe-Signature": f"t={stamp},v1={sig}"})
            self.assertEqual(response.status_code, expected)
            return response.json()

        self.assertEqual(webhook("unpaid", 8500)["ignored"], "awaiting_settlement")
        webhook("paid", 1000, 409)
        self.call(admin, "POST", service + "/book", choice, 409)
        self.assertTrue(webhook("paid", 8500)["reconciled"])
        self.assertFalse(webhook("paid", 8500)["reconciled"])
        ledger = self.call(admin, "GET", f"/api/invoices/{invoice_id}/payments")
        self.assertEqual((ledger["balance"], ledger["amount_paid"], len(ledger["payments"])), (0, 85, 1))
        self.call(admin, "POST", path + "/checkout", status=409)

    def paid_appointment(self, admin, employee):
        invoice = self.call(self.tech, "POST", "/api/invoices/generate",
                            {"client_id": admin.client_id, "include_time": False}, 201)
        path = f"/api/invoices/{invoice['id']}"
        service = f"/api/service/invoice/{invoice['id']}"
        item = dict(description="BVTech pilot setup visit", quantity=1, unit_price=85)
        self.assertEqual(self.call(self.tech, "POST", path + "/line-items", item, 201)["invoice_total"], 85)
        self.call(admin, "GET", path, status=404)
        self.assertEqual(self.call(self.tech, "POST", path + "/send")["queued"], 1)

        local = (svc.now().astimezone(svc.CT) + timedelta(days=3)).replace(
            hour=11, minute=0, second=0, microsecond=0)
        while local.weekday() > 4:
            local += timedelta(days=1)
        start = local.astimezone(svc.UTC)
        slots = [(start + timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%S.000Z") for m in (0, 30)]
        worker = dict(calendar="shared-v1", introOpen=slots, slots=slots)

        def calendar_response(url, timeout):
            self.assertEqual(url, "https://bvtech.org/api/book/slots")
            return io.BytesIO(json.dumps(worker).encode())

        self.enterContext(patch.object(service_windows.request, "urlopen", side_effect=calendar_response))
        self.call(self.tech, "POST", service + "/offer", {"slot": local.strftime("%Y-%m-%dT%H:%M")})
        self.assertEqual(self.call(None, "GET", "/api/service/busy"), {"reserved": [start.isoformat()]})
        worker["slots"] = []
        svc.process(self.db)
        choice = dict(slot=start.isoformat(), review=True)
        self.call(employee, "POST", service + "/book", choice, 403)
        self.call(admin, "POST", service + "/book", choice, 409)
        self.settle_checkout(admin, employee, invoice["id"], service, choice)
        worker["introOpen"] = slots[:1]
        self.call(admin, "POST", service + "/book", choice, 409)
        worker["introOpen"] = slots
        booking = self.call(admin, "POST", service + "/book", choice)
        self.assertEqual(self.call(admin, "POST", service + "/book", choice), booking)
        self.assertEqual(self.db.query(SupportTicket).count(), 2)
        event, = Calendar.from_ical(self.call(admin, "GET", service + "/calendar.ics")).walk("VEVENT")
        self.assertEqual(event.decoded("dtstart"), start)
        self.assertEqual(event.decoded("dtend"), start + timedelta(hours=1))
        svc.process(self.db)
        for kind in ("invoice", "options", "paid", "confirmed"):
            self.assertEqual(self.recipients(kind), [admin.email], kind)
        self.assertEqual(self.recipients("dispatch"), [svc.get_settings().SUPPORT_EMAIL])
        self.assertFalse(self.recipients("reminder"))
        self.clock.return_value = start - timedelta(days=1)
        svc.process(self.db)
        self.assertEqual(self.recipients("reminder"), [admin.email])
        self.assertFalse(self.recipients("review"))
        self.clock.return_value = start + timedelta(hours=1)
        return booking["ticket"]

    def review_after_resolution(self, admin, tid):
        path = f"/api/tickets/{tid}"
        self.call(self.tech, "PATCH", path, {"status": "resolved"})
        self.call(self.tech, "PATCH", path, {"status": "open"})
        self.clock.return_value += timedelta(days=1)
        svc.process(self.db)
        self.assertFalse(self.recipients("review"))
        self.call(self.tech, "PATCH", path, {"status": "resolved"})
        self.clock.return_value += timedelta(hours=23, minutes=59)
        svc.process(self.db)
        self.assertFalse(self.recipients("review"))
        self.clock.return_value += timedelta(minutes=1)
        svc.process(self.db)
        svc.process(self.db)
        self.assertEqual(self.recipients("review"), [admin.email])
        body, = [body for kind, _, _, body in self.sent if kind == "review"]
        self.assertIn("https://bvtech.org/review/", body)
        self.assertIn("unsubscribe", body.lower())
        self.assertEqual(len(self.sent), self.mail.call_count)
        for (kind, dest, subject, _), post in zip(self.sent, self.mail.call_args_list):
            message = self.mime(post)
            self.assertEqual(str(message["To"]), dest)
            self.assertEqual(str(message["Subject"]), subject)
            html = message.get_body(("html",)).get_content()
            self.assertFalse(self.enroll_token in html)
            if kind == "welcome":
                self.assertIn('href="https://portal.bvtech.org/portal#client-start"', html)
            if kind == "review":
                self.assertIn('href="https://bvtech.org/review/"', html)
                self.assertIn("https://", message["List-Unsubscribe"])
                self.assertEqual(message["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click")
        self.assertEqual(self.call(self.tech, "GET", "/api/service/readiness")["check"], [])

    def test_bvtech_customer_journey(self):
        admin, employees = self.onboard()
        self.approve_software(admin, employees)
        self.verify_materials(admin, employees)
        self.verify_software(admin, employees)
        tid = self.paid_appointment(admin, employees[1])
        self.review_after_resolution(admin, tid)


if __name__ == "__main__":
    unittest.main()
