"""Exercise a cold restore using only synthetic records and temporary SQLite files.

Runs in the public CI suite. No production snapshots, provider requests, agent
commands or dispatch. An actual host recovery still needs its own restore test.
"""
import secrets
import sqlite3
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import Base
from app.core.deps import assert_client_access
from app.models import (Client, Invoice, InvoiceStatus, Payment, Role,
                        ServiceNotice, SupportTicket, User)
from app.services import billing_payments as ledger, secure_config, suppression


class RecoveryDrill(unittest.TestCase):
    def setUp(self):
        for op in ("socket.socket.connect", "socket.socket.connect_ex", "socket.getaddrinfo"):
            self.enterContext(patch(op, side_effect=AssertionError("Offline recovery only")))
        self.enterContext(patch.object(get_settings(), "SECRET_KEY", secrets.token_urlsafe(48)))
        folder = Path(self.enterContext(TemporaryDirectory()))
        self.primary = folder / "test.db"
        self.snapshot = folder / "snapshot.db"
        self.restored = folder / "restored.db"
        self.probe = secrets.token_urlsafe(32)
        engine = self.database(self.primary)
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            db.add_all([Client(id=1, name="First"), Client(id=2, name="Second")])
            db.flush()
            db.add(User(id=1, email="employee@example.org", role=Role.CLIENT_VIEWER,
                        password_hash="fixture", client_id=1))
            invoice = Invoice(id=5, number="DEMO-5", client_id=1, status=InvoiceStatus.SENT,
                              subtotal=85, total=85, currency="USD")
            db.add(invoice)
            db.flush()
            db.add(SupportTicket(id=7, client_id=1, subject="First visit", created_by_user_id=1))
            db.add(ServiceNotice(key="demo-sent", user_id=1, client_id=1, source_id=7,
                                 kind="review", state="sent"))
            ledger.record_payment(db, invoice, 30, "card", reference="demo-receipt")
            self.assertTrue(suppression.suppress(db, "early@example.org"))
            secure_config.upsert_platform(db, "recovery_probe", "Synthetic", "test",
                                          {"client_secret": self.probe})
        engine.dispose()
        self.copy(self.primary, self.snapshot)
        # A newer opt-out must survive even if a restore uses an older snapshot.
        with Session(engine) as db:
            self.assertTrue(suppression.suppress(db, "later@example.org"))
        engine.dispose()
        self.copy(self.snapshot, self.restored)

    def database(self, path):
        engine = create_engine(f"sqlite:///{path}")
        self.addCleanup(engine.dispose)
        return engine

    def copy(self, source, target):
        self.assertFalse(target.exists())
        with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as src, \
                closing(sqlite3.connect(target)) as dst:
            src.backup(dst)
            self.assertEqual(dst.execute("PRAGMA integrity_check").fetchall(), [("ok",)])
            self.assertEqual(dst.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_receipts_balances_and_scope_survive_cold_restore(self):
        with Session(self.database(self.restored)) as db:
            actor = db.get(User, 1)
            ticket = db.get(SupportTicket, 7)
            self.assertEqual(ticket.created_by_user_id, actor.id)
            self.assertEqual(ticket.subject, "First visit")
            assert_client_access(actor, ticket.client_id)
            with self.assertRaises(HTTPException) as denied:
                assert_client_access(actor, db.get(Client, 2).id)
            self.assertEqual(denied.exception.status_code, 403)
            inv = db.get(Invoice, 5)
            self.assertEqual(inv.client_id, actor.client_id)
            self.assertIsNone(ledger.reconcile_from_external(db, inv, 30, "card", "demo-receipt"))
            self.assertEqual(db.query(Payment).count(), 1)
            self.assertEqual(ledger.balance(inv, ledger.amount_paid(db, inv.id)), 55)
            self.assertEqual(inv.status, InvoiceStatus.SENT)
            self.assertEqual(db.query(ServiceNotice).one().state, "sent")

    def test_restore_requires_matching_vault_and_later_opt_outs(self):
        with Session(self.database(self.primary)) as latest, Session(self.database(self.restored)) as db:
            cfg = secure_config.get_platform(db, "recovery_probe").config
            self.assertNotIn(self.probe, str(cfg))
            with patch.object(get_settings(), "SECRET_KEY", secrets.token_urlsafe(48)):
                self.assertFalse(secure_config.get_secret(cfg, "client_secret"))
            self.assertEqual(secure_config.get_secret(cfg, "client_secret"), self.probe)
            self.assertTrue(suppression.is_suppressed(db, "EARLY@example.org"))
            self.assertFalse(suppression.is_suppressed(db, "later@example.org"))
            # Rehearse a conservative, additive reconciliation only on this disposable copy.
            for row in suppression.all_entries(latest):
                self.assertTrue(suppression.suppress(db, row["email"], "restore-test"))
            self.assertTrue(suppression.is_suppressed(db, "later@example.org"))
            self.assertEqual(suppression.count(db), 2)
        with Session(self.database(self.snapshot)) as original:
            self.assertEqual(suppression.count(original), 1)
