"""Inspect the two owner-only client previews and provider failures entirely offline."""
import base64
from email import policy
from email.parser import BytesParser
from unittest import TestCase
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import service_windows
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import AuditLog, Role, ServiceNotice, User
from app.services import client_service as svc, m365, secure_config

PREVIEW = "/api/service/test-client-mail"
SINGLE = "/api/service/test-portal-mail"
MAILBOX = "help@bvtech.org"


class PreviewMail(TestCase):
    def setUp(self):
        for name in ("socket.socket.connect", "socket.socket.connect_ex", "socket.getaddrinfo"):
            self.enterContext(patch(name, side_effect=AssertionError("offline only")))
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, expire_on_commit=False, autoflush=False))
        self.actor = User(id=1, email="pilot@example.org", password_hash="fixture",
                          is_active=True, role=Role.OWNER)
        app = FastAPI()
        app.include_router(service_windows.router)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[current_user] = lambda: self.actor
        self.client = self.enterContext(TestClient(app))
        self.settings = self.enterContext(patch.object(svc, "get_settings"))
        self.settings.return_value.SUPPORT_EMAIL = MAILBOX
        self.configure(MAILBOX)
        self.post = self.enterContext(patch.object(m365.GraphClient, "_post_mime"))
        self.smtp = self.enterContext(patch.object(svc.email, "send", side_effect=AssertionError("SMTP")))
        self.link = self.enterContext(patch.object(svc.suppression, "token_for",
                                                   side_effect=AssertionError("No opt-out tokens")))

    def configure(self, mailbox):
        secure_config.upsert_platform(self.db, "m365_mailbox", "Test", "mail", {
            "tenant_id": "fixture", "client_id": "fixture",
            "client_secret": "fixture-secret", "mailbox": mailbox})

    def tearDown(self):
        self.link.assert_not_called()
        self.smtp.assert_not_called()
        self.assertEqual(self.db.query(ServiceNotice).count(), 0)

    def test_only_owner_fixed_sender_and_no_arguments(self):
        for role in (Role.TECH, Role.CLIENT_ADMIN, Role.CLIENT_VIEWER, Role.GUEST):
            self.actor.role = role
            self.assertEqual(self.client.post(PREVIEW).status_code, 403)
        self.actor.role = Role.OWNER
        for payload in (b"null", b'{"to":"other@example.org"}', b'{"subject":"test"}', b'[]'):
            self.assertEqual(self.client.post(PREVIEW, content=payload).status_code, 400)
        self.assertEqual(self.client.post(PREVIEW, params={"body": "test"}).status_code, 400)
        self.settings.return_value.SUPPORT_EMAIL = "other@bvtech.org"
        self.configure("other@bvtech.org")
        self.assertEqual(self.client.post(PREVIEW).status_code, 409)
        self.assertEqual(self.db.query(AuditLog).count(), 0)
        self.post.assert_not_called()

    def test_order_copy_and_shared_cooldown(self):
        result = self.client.post(PREVIEW, json={})
        self.assertEqual(result.status_code, 200, result.text)
        reference = result.json()["reference"]
        self.assertRegex(reference, r"^[A-F0-9]{12}$")
        self.assertEqual(result.json(), {"accepted": True, "reference": reference})
        self.assertEqual(self.post.call_count, 2)
        copies = [svc.welcome_copy("https://portal.bvtech.org"), svc.review_copy()]
        links = ["https://portal.bvtech.org/portal#client-start", "https://bvtech.org/review/"]
        for call, (subject, copy), link in zip(self.post.call_args_list, copies, links):
            path, raw = call.args
            self.assertEqual(path, "/users/help%40bvtech.org/sendMail")
            msg = BytesParser(policy=policy.default).parsebytes(base64.b64decode(raw))
            self.assertEqual(msg["To"], MAILBOX)
            self.assertEqual(msg["From"], MAILBOX)
            self.assertEqual(msg["Subject"], f"Internal preview {reference} · {subject}")
            self.assertEqual(msg.get_all("X-BVTech-Signature"), ["bvtech-v2"])
            for key in ("Cc", "Bcc", "List-Unsubscribe", "List-Unsubscribe-Post"):
                self.assertIsNone(msg[key])
            text = msg.get_body(("plain",)).get_content().replace("\r\n", "\n")
            html = msg.get_body(("html",)).get_content()
            self.assertIn("Never post a self-review", text)
            self.assertIn(copy, text)
            self.assertIn(f'href="{link}"', html)
            self.assertEqual(html.count("data-bvtech-signature="), 1)
            for value in ("optout/", "unsubscribe", "fixture-secret", "pilot@example.org"):
                self.assertNotIn(value, (text + html).lower())
        self.assertEqual(self.client.post(SINGLE).status_code, 429)
        self.assertEqual(self.client.post(PREVIEW).status_code, 429)
        rows = self.db.query(AuditLog).order_by(AuditLog.id).all()
        self.assertEqual([(r.action, r.target_id) for r in rows], [
            ("service.portal_mail.attempt", reference), ("service.portal_mail.accepted", reference)])

    def test_sending_a_single_check_also_rate_limits_preview(self):
        self.assertEqual(self.client.post(SINGLE).status_code, 200)
        self.assertEqual(self.client.post(PREVIEW).status_code, 429)
        self.post.assert_called_once()

    def check_failure(self, count):
        self.post.side_effect = [None] * count + [TimeoutError("fixture-secret")]
        response = self.client.post(PREVIEW)
        self.assertEqual(response.status_code, 502)
        event = self.db.query(AuditLog).filter_by(action="service.portal_mail.uncertain").one()
        self.assertFalse(event.success)
        self.assertEqual(event.detail, f"accepted={count} expected=2")
        self.assertIn(event.target_id, response.json()["detail"])
        self.assertNotIn("fixture-secret", response.text)
        self.assertEqual(self.client.post(PREVIEW).status_code, 429)
        self.assertEqual(self.post.call_count, count + 1)

    def test_uncertain_first_attempt_does_not_send_review(self):
        self.check_failure(0)

    def test_uncertain_second_attempt_never_repeats_welcome(self):
        self.check_failure(1)
