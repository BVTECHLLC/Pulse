"""Owner-only outreach reporting, tested against a fresh private SQLite database."""
from datetime import datetime, timedelta, timezone
import json
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import campaigns, public_tools
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import CrmActivity, CrmContact, Role
from app.services import civic_observers, outbound, outreach_board as board
from app.services import outreach_guard as guard, prospecting, suppression


ROOT = "/api/campaigns/outbound/"
NOW = datetime(2026, 12, 21, 6, 30, tzinfo=timezone.utc)  # 00:30 Central


class OutreachBoardTests(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        self.app = FastAPI()
        self.app.include_router(campaigns.router)
        self.app.include_router(public_tools.router)
        self.app.dependency_overrides[get_db] = lambda: self.db
        self.client = self.enterContext(TestClient(self.app))
        self.transport = self.enterContext(patch.object(outbound, "_graph_and_mailbox"))
        self.clients = self.enterContext(patch.object(prospecting, "discover_daily"))
        self.observers = self.enterContext(patch.object(civic_observers, "discover_daily"))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("Offline")))

    def tearDown(self):
        self.transport.assert_not_called()
        self.clients.assert_not_called()
        self.observers.assert_not_called()

    def role(self, role):
        self.app.dependency_overrides[current_user] = lambda: SimpleNamespace(role=role, id=1)

    def contact(self, addr, company="Business", market="austin", **kwargs):
        kwargs.setdefault("notes", "Private notes")
        contact = CrmContact(email=addr, name="Private name",
                             company=company, market=market, **kwargs)
        self.db.add(contact)
        self.db.flush()
        return contact.id

    def event(self, contact_id, kind, when=NOW, campaign="bvtech_acq"):
        self.db.add(CrmActivity(contact_id=contact_id, created_at=when, body="Private body",
            subject="Private subject", type="note" if kind == "unconfirmed" else "email",
            direction="outbound" if kind in {"sent", "unconfirmed"} else "inbound",
            meta={"kind": kind, "campaign": campaign}))

    def test_board_search_hold_publications_require_owner(self):
        contact_id = self.contact("office@staff.example")
        self.db.commit()
        for role in (None, Role.TECH, Role.CLIENT_ADMIN, Role.CLIENT_VIEWER, Role.GUEST):
            if role:
                self.role(role)
            for verb, path, params in (("GET", "board", None), ("GET", "publications", None),
                    ("GET", "review", None), ("POST", "directory", {}),
                    ("POST", f"hold/{contact_id}", {"email": "office@staff.example"})):
                with self.subTest(role=role, path=path):
                    response = self.client.request(verb, ROOT + path, json=params)
                    self.assertEqual(response.status_code, 403 if role else 401)
                    self.assertNotIn("office@staff.example", response.text)
        self.assertFalse(suppression.is_suppressed(self.db, "office@staff.example"))
        self.role(Role.OWNER)
        for path in ("board", "publications", "review"):
            response = self.client.get(ROOT + path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers["cache-control"], "private, no-store")
        self.assertFalse(self.db.query(CrmActivity).count())

    def test_unique_mailboxes_activity_counts_and_central_calendar(self):
        main = self.contact(" Operations@First.Example ", status="review", tags=["outreach:approved"])
        alias = self.contact("operations@first.example", tags=["email:opt_in"])
        self.event(main, "sent", NOW - timedelta(hours=1))
        self.event(alias, "sent")
        self.event(alias, "reply")
        self.contact("team@first.example", status="review")
        self.contact("hello@second.example", status="review", market="houston")
        self.contact("desk@third.example", tags=["outreach:approved"], market="houston")
        uncertain = self.contact("office@fourth.example", tags=["outreach:approved"])
        self.event(uncertain, "unconfirmed")
        self.db.commit()
        snap = board.snapshot(self.db, NOW)
        counts = snap["counts"]
        self.assertEqual(counts["total"], 5)
        for flag in ("sent", "reply", "approved", "review", "unconfirmed", "opt_in"):
            self.assertEqual(counts[flag], 1, flag)
        self.assertEqual(counts["prior"], 2)
        self.assertEqual(len(snap["days"]), 14)
        self.assertEqual(snap["days"][-2], {"date": "2026-12-20", "sent": 1})
        self.assertEqual(snap["days"][-1], {"date": "2026-12-21", "sent": 1, "reply": 1})
        self.assertEqual({m["id"]: m["total"] for m in snap["markets"]}, {"austin": 3, "houston": 2})
        self.assertNotIn("@first.example", json.dumps(snap))
        self.role(Role.OWNER)
        result = self.client.post(ROOT+"directory", json={"term":"OPERATIONS", "market":"austin", "kind":"sent"})
        self.assertEqual(result.headers["cache-control"], "private, no-store")
        self.assertNotIn("Private", result.text)
        self.assertEqual(result.json()["total"], 1)
        self.assertEqual(result.json()["rows"][0]["touches"], 2)
        for bad in ({"kind":"anything"}, {"offset":-1}, {"term":"a"*255}):
            self.assertEqual(self.client.post(ROOT+"directory", json=bad).status_code, 400)

    def test_real_optout_and_bounce_override_consent_and_omit_test_data(self):
        target = "office@declined.example"
        self.contact(target, tags=["email:opt_in", "outreach:approved"])
        self.contact("ops@declined.example", status="review")
        for addr in ("qa@fake.test", "QA@FAKE.INVALID"):
            self.event(self.contact(addr), "sent")
            suppression.suppress(self.db, addr, "public_unsubscribe")
        self.db.commit()
        token = suppression.token_for(target)
        for _ in range(2):
            result = self.client.post("/api/public-tools/unsubscribe", json={"token":token},
                                      headers={"Origin":"https://bvtech.org"})
            self.assertEqual(result.status_code, 200)
            self.assertTrue(result.json()["ok"])
            self.assertNotIn(target, result.text)
        suppression.suppress(self.db, "post@failed.example", "m365_bounce")
        snap = board.snapshot(self.db)
        self.assertEqual(snap["counts"]["total"], 3)
        for key in ("sent","review","opt_in","approved"):
            self.assertEqual(snap["counts"][key], 0)
        self.assertEqual(snap["counts"]["opt_out"], 1)
        self.assertEqual(snap["counts"]["bounce"], 1)
        self.assertEqual(snap["counts"]["blocked"], 2)
        self.assertEqual(sum(day.get("opt_out", 0) for day in snap["days"]), 1)
        self.assertEqual(board.directory(self.db, kind="opt_out")["rows"][0]["email"], target)
        with self.assertRaises(RuntimeError):
            guard.check_optout(self.db, [target])

    def test_owner_hold_is_idempotent_and_does_not_count_as_recipient_optout(self):
        target = "team@hold.example"
        cid = self.contact(target, tags=["email:opt_in"])
        self.db.commit()
        self.role(Role.OWNER)
        url = ROOT + f"hold/{cid}"
        self.assertEqual(self.client.post(url, json={"email":"stale@hold.example"}).status_code, 409)
        self.assertFalse(suppression.is_suppressed(self.db, target))
        for _ in range(2):
            self.assertTrue(self.client.post(url, json={"email":target.upper()}).json()["ok"])
        self.assertEqual(self.db.query(CrmActivity).count(), 1)
        self.assertTrue(suppression.is_suppressed(self.db, target))
        counts = self.client.get(ROOT+"board").json()["counts"]
        self.assertEqual((counts["blocked"], counts["opt_out"], counts["opt_in"]), (1,0,0))

    def test_observer_and_legacy_civic_contacts_are_separate(self):
        civic_observers.add_permission(self.db, dict(
            organization="Sample Civic Association", email="office@fixturecivic.org",
            source_url="https://fixturecivic.org/contact", consent_ref="receipt-123",
            consent_date="2020-01-01", scope="public_trial_observation",
            independent_organization=True, public_channel_verified=True, opted_in=True))
        old = self.contact("office@private.example", tags=["campaign:court_support"])
        self.event(old, "sent", campaign="court_support")
        self.contact("desk@ministry.example", tags=["Church"])
        self.db.commit()
        suppression.suppress(self.db, "office@private.example", "m365_stop")
        suppression.suppress(self.db, "office@fixturecivic.org", "public_unsubscribe")
        self.assertEqual(board.directory(self.db)["total"], 0)
        snapshot = board.snapshot(self.db, NOW)
        self.assertEqual(snapshot["counts"]["total"], 0)
        self.assertEqual(snapshot["historical"], {"sent":1, "blocked":2})
        self.assertNotIn("private.example", json.dumps(snapshot))
        self.assertNotIn("fixturecivic.org", json.dumps(snapshot))

    def test_legacy_civic_history_cannot_inflate_sales_or_count_test_messages(self):
        # The campaign identifier may exist only on a later activity. Another
        # CRM row with the same address must be private regardless of ordering.
        first = self.contact("operations@mixed.example")
        duplicate = self.contact(" OPERATIONS@MIXED.EXAMPLE ")
        self.event(first, "sent")
        self.event(first, "reply")
        self.event(duplicate, "sent", campaign="court_support")
        for addr in ("qa@fixture.test", "qa@fixture.invalid"):
            self.event(self.contact(addr), "sent", campaign="court_support")
        self.db.commit()
        snap = board.snapshot(self.db, NOW)
        self.assertEqual(snap["counts"]["total"], 0)
        self.assertEqual(snap["historical"], {"sent": 1})
        self.assertFalse(any(d.get("sent") or d.get("reply") for d in snap["days"]))
        self.assertEqual(board.directory(self.db)["total"], 0)

    def test_review_excludes_test_addresses_even_with_matching_source_urls(self):
        for domain in ("dummy.test", "test.invalid", "fixturecompany.org"):
            self.contact("office@" + domain, status="review", source="scrape", score=91,
                         tags=["Law Firms"], notes=json.dumps({
                             "listing_provider": "OpenStreetMap",
                             "mailbox_url": "https://" + domain + "/contact"}))
        self.db.commit()
        self.role(Role.OWNER)
        rows = self.client.get(ROOT+"review").json()["business"]["rows"]
        self.assertEqual([r["email"] for r in rows], ["office@fixturecompany.org"])

    def test_unconfirmed_reservation_and_unavailable_history_do_not_show_as_approved(self):
        address = "mail@uncertain.example"
        self.contact(address, tags=["outreach:approved"])
        self.db.commit()
        guard._save(self.db, {"prior": {guard.fingerprint(address): "reserved"},
                              "domains": {guard.domain_key(address): True}, "attempts": []})
        counts = board.snapshot(self.db, NOW)["counts"]
        self.assertEqual((counts["approved"], counts["unconfirmed"], counts["sent"]), (0,1,0))
        with patch.object(guard, "_read", side_effect=ValueError("private failure")):
            snap = board.snapshot(self.db, NOW)
            self.assertEqual(snap["counts"]["approved"], 0)
            self.assertFalse(snap["guard"]["ready"])
            self.assertNotIn("private failure", json.dumps(snap))
