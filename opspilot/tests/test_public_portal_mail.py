"""Offline portal mail checks. Inspect Graph MIME locally and prevent all delivery."""
import base64
from datetime import timedelta
from email import policy
from email.parser import BytesParser
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import service_windows
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import AuditLog, Role, User
from app.services import client_service as svc, m365, secure_config


URL = "/api/service/test-portal-mail"
MAILBOX = "help@bvtech.org"


class PortalMailTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(self.db.close)
        self.actor = User(id=10, role=Role.OWNER, email="owner@example.org",
                          is_active=True, password_hash="fixture")
        app = FastAPI()
        app.include_router(service_windows.router)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[current_user] = lambda: self.actor
        self.c = TestClient(app)
        self.addCleanup(self.c.close)
        self.settings = SimpleNamespace(SUPPORT_EMAIL=MAILBOX)
        self.enterContext(patch.object(svc, "get_settings", return_value=self.settings))
        self.smtp = self.enterContext(patch.object(svc.email, "send", side_effect=AssertionError("SMTP")))
        self.http = self.enterContext(patch("urllib.request.urlopen", side_effect=AssertionError("Network")))
        self.post = self.enterContext(patch.object(m365.GraphClient, "_post_mime"))

    def tearDown(self):
        self.smtp.assert_not_called()
        self.http.assert_not_called()

    def configure(self, mailbox=MAILBOX):
        return secure_config.upsert_platform(self.db, "m365_mailbox", "Test", "mail", {
            "tenant_id": "fixture-tenant", "client_id": "fixture-client",
            "client_secret": "fixture-secret", "mailbox": mailbox})

    def test_owner_only_and_no_recipient_overrides(self):
        self.configure()
        for role in (Role.TECH, Role.CLIENT_ADMIN, Role.CLIENT_VIEWER, Role.GUEST):
            self.actor.role = role
            self.assertEqual(self.c.post(URL).status_code, 403)
        self.actor.role = Role.OWNER
        for key in ("to", "from", "cc", "subject", "body"):
            self.assertEqual(self.c.post(URL, json={key:"other@example.org"}).status_code, 400)
        self.assertEqual(self.c.post(URL, params={"to":"other@example.org"}).status_code, 400)
        self.assertEqual(self.db.query(AuditLog).count(), 0)
        self.post.assert_not_called()

    def test_only_configured_bvtech_support_mailbox(self):
        self.assertEqual(self.c.post(URL).status_code, 409)
        for sender in ("other@bvtech.org", "help@bvtech.org,another@bvtech.org", "help@bvtech.org.example.org"):
            self.configure(sender)
            self.assertEqual(self.c.post(URL).status_code, 409)
        self.settings.SUPPORT_EMAIL = "support@example.org"
        self.configure(self.settings.SUPPORT_EMAIL)
        self.assertEqual(self.c.post(URL).status_code, 409)
        self.settings.SUPPORT_EMAIL = MAILBOX
        row = self.configure()
        row.enabled = False
        self.db.commit()
        self.assertEqual(self.c.post(URL).status_code, 409)
        self.post.assert_not_called()

    def test_portal_mime_audit_and_cooldown(self):
        self.configure()
        captured = []

        def inspect_before_send(path, content):
            with Session(self.db.get_bind()) as check:
                event = check.query(AuditLog).filter_by(action="service.portal_mail.attempt").one()
                captured.append((path, event.target_id, BytesParser(policy=policy.default).parsebytes(
                    base64.b64decode(content))))

        self.post.side_effect = inspect_before_send
        response = self.c.post(URL, json={})
        self.assertEqual(response.status_code, 200, response.text)
        path, reference, message = captured[0]
        self.assertRegex(reference, r"^[A-Z0-9]{8,16}$")
        self.assertEqual(response.json(), {"accepted":True, "reference":reference})
        self.assertEqual(path, "/users/help%40bvtech.org/sendMail")
        self.assertEqual(str(message["To"]), MAILBOX)
        self.assertEqual(str(message["From"]), MAILBOX)
        self.assertIsNone(message["Cc"])
        self.assertIsNone(message["Bcc"])
        self.assertEqual(message["Subject"], "BVTech portal mail check " + reference)
        self.assertEqual(message.get_all("X-BVTech-Signature"), ["bvtech-v2"])
        html = message.get_body(preferencelist=("html",)).get_content()
        self.assertEqual(html.count("BVTech Client Portal"), 1)
        self.assertEqual(html.count("data-bvtech-signature="), 1)
        self.assertNotIn("Jordan", html)
        self.assertNotIn("fixture-secret", html)
        self.actor.id += 1
        self.assertEqual(self.c.post(URL).status_code, 429)
        self.post.assert_called_once()
        self.post.side_effect = None
        with patch.object(svc, "now", return_value=svc.now()+timedelta(minutes=6)):
            second = self.c.post(URL)
        self.assertEqual(second.status_code, 200)
        self.assertNotEqual(second.json()["reference"], reference)

    def test_uncertain_delivery_never_retries_or_leaks(self):
        self.configure()
        self.post.side_effect = TimeoutError("fixture-secret")
        r = self.c.post(URL)
        self.assertEqual(r.status_code, 502)
        self.assertNotIn("fixture-secret", r.text)
        self.assertEqual(self.c.post(URL).status_code, 429)
        self.post.assert_called_once()
        rows = self.db.query(AuditLog).order_by(AuditLog.id).all()
        self.assertEqual([r.action for r in rows], ["service.portal_mail.attempt", "service.portal_mail.uncertain"])
        self.assertFalse(rows[-1].success)
        self.assertTrue(all("fixture-secret" not in (r.detail or "") for r in rows))
