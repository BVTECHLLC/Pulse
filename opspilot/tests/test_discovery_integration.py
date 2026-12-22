"""Exercise production discovery ordering with real local transactions and no network."""
from datetime import datetime, timezone
import io
import json
import os
import unittest
from contextlib import redirect_stdout
from unittest.mock import Mock, patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.services import (business_intake, civic_observers, observer_research, procurement,
                          prospecting, scheduler, trade_sources)

NOW = datetime(2026, 12, 22, 16, tzinfo=timezone.utc)
PRIVATE = "https://private.example/entry?email=hidden@example.org"


class IntegratedDiscovery(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        self.enterContext(patch.dict(os.environ, {"PULSE_PROSPECT":"on", "PULSE_TRADE_SOURCES":"on"}))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        session = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        # Exercise the server-only scheduler branch while keeping actual SQLite
        # reads, commits, rollbacks and reservations. Only the SQL lock is a stub.
        session.connection().connection.driver_connection.create_function(
            "pg_advisory_xact_lock", 1, lambda key: 1)
        self.db = Mock(wraps=session)
        self.db.get_bind.return_value = Mock()
        self.db.get_bind.return_value.dialect.name = "postgresql"
        self.business = self.enterContext(patch.object(business_intake, "automate",
            return_value={"ran": True, "found": 2, "url": PRIVATE}))
        for module in (civic_observers, observer_research):
            self.enterContext(patch.object(module, "discover_daily",
                return_value={"ran": True, "matched": 1, "sources": [PRIVATE]}))
        self.procure = self.enterContext(patch.object(procurement, "refresh"))
        self.pages = self.enterContext(patch.object(prospecting, "PublicPages")).return_value
        self.output = self.enterContext(redirect_stdout(io.StringIO()))

    def test_real_trade_batch_survives_map_and_procurement_failures(self):
        self.business.side_effect = RuntimeError(PRIVATE)
        self.procure.side_effect = RuntimeError(PRIVATE)
        self.pages.return_value = ("<p>Capital Site Construction subcontractor application</p>"
                                   "<a href='" + PRIVATE + "'>details</a>")
        result = scheduler._discover(self.db, NOW)
        self.assertEqual(result["prospect_discovery"]["reason"], "unavailable")
        self.assertEqual(result["observer_research"]["matched"], 1)
        self.assertEqual(result["trade_programs"]["available"], 1)
        self.assertEqual(trade_sources.snapshot(self.db, NOW)["checked"], 3)
        self.assertFalse(scheduler._discover(self.db, NOW)["trade_programs"]["ran"])
        self.assertEqual(self.pages.call_count, 3)
        self.assertEqual(self.db.query(prospecting.CrmContact).count(), 0)
        self.assertNotIn("https://", scheduler._encode(result) + self.output.getvalue())

    def test_trade_error_keeps_other_receipts_and_private_details_out_of_logs(self):
        with patch.object(trade_sources, "run", side_effect=RuntimeError(PRIVATE)):
            result = scheduler._discover(self.db, NOW)
        self.procure.assert_called_once_with(self.db, NOW)
        self.assertEqual(result["trade_programs"], {"ran": False, "reason": "unavailable"})
        self.assertEqual(result["prospect_discovery"]["found"], 2)
        self.assertEqual(result["observer_discovery"]["matched"], 1)
        self.assertNotIn("private.example", json.dumps(result) + self.output.getvalue())
