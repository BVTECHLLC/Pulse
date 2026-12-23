"""In-memory invitation, access, opt-out and reservation checks. No outbound I/O."""
from datetime import datetime, timedelta, timezone
import os
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import civic_observers as routes
from app.core.db import Base, get_db
from app.core.deps import current_user
from app.models import CrmContact, Role
from app.services import civic_observers as civic, deliverability, observer_delivery as delivery
from app.services import outbound, outreach_guard as guard, secure_config, suppression
from app.services import observer_board as board, observer_research as research, observer_responses as responses
from app.services import outreach_board as business
import json


class Invitations(TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_OUTBOUND": "live",
                                                 "PULSE_OBSERVER_DELIVERY": "auto"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("Offline")))
        engine = create_engine("sqlite://", poolclass=StaticPool,
                               connect_args={"check_same_thread": False})
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        self.now = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)
        self.clock = self.enterContext(patch.object(guard, "_now", side_effect=lambda: self.now))
        self.graph = MagicMock()
        self.graph._get.return_value = {"value": []}
        self.transport = self.enterContext(patch.object(outbound, "_graph_and_mailbox",
                                          return_value=(self.graph, delivery.MAILBOX)))
        self.mx = self.enterContext(patch.object(deliverability, "_MX_FN", return_value=True))
        secure_config.upsert_platform(self.db, "m365_mailbox", "Mailbox", "System",
                                      {"mailbox": delivery.MAILBOX})
        guard._save(self.db, {"attempts": [], "mailbox": delivery.MAILBOX, "domains": {},
                              "prior": {guard.fingerprint("unrelated@example.test"): "prior_contact"},
                              "checked": self.now.isoformat()})
        self.entry = self.permission("first")

    def permission(self, name):
        row = dict(email=f"office@{name}civic.org", source_url=f"https://{name}civic.org/contact",
                   organization=name + " Civic Association", consent_ref="ref-" + name,
                   scope="public_trial_observation", consent_date="2026-01-01",
                   independent_organization=True, public_channel_verified=True, opted_in=True)
        civic.add_permission(self.db, row)
        return {"email": row["email"], "consent_ref": row["consent_ref"], "confirmed": True}

    def queue(self, entry=None):
        return delivery.schedule(self.db, **(entry or self.entry))

    def test_permission_not_authority_and_no_network_from_reads_or_actions(self):
        self.assertEqual(delivery.status(self.db)["items"], [])
        self.assertEqual(delivery.tick(self.db)["reason"], "empty")
        for changes in ({"email": "info@firstcivic.org"}, {"consent_ref": "other"},
                        {"confirmed": False}):
            with self.assertRaises(civic.DirectoryError):
                self.queue({**self.entry, **changes})
            self.db.rollback()
        row = self.queue()["items"][0]
        with self.assertRaises(civic.DirectoryError):
            self.queue()
        self.db.rollback()
        self.assertEqual(delivery.cancel(self.db, id=row["id"])["queued"], 0)
        self.assertEqual(delivery.tick(self.db)["reason"], "empty")
        self.transport.assert_not_called()
        self.mx.assert_not_called()

    def test_one_personal_plain_message_and_shared_budget(self):
        self.queue()
        self.queue(self.permission("second"))
        self.assertEqual(delivery.tick(self.db)["accepted"], 1)
        call = self.graph.send_mail.call_args
        self.assertEqual(call.args[0:3], (delivery.MAILBOX, [self.entry["email"]], civic.SUBJECT))
        self.assertEqual(set(call.kwargs), {"html", "headers"})
        self.assertFalse(call.kwargs["html"])
        self.assertEqual(call.kwargs["headers"]["X-BVTech-Signature"], "bvtech-v2")
        self.assertEqual(call.kwargs["headers"]["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click")
        body, token = call.args[3].split("https://bvtech.org/optout/#e=")
        self.assertIn("Jordan Polasek", body)
        self.assertIn("reply STOP", body)
        self.assertNotRegex(body.lower(), r"bvtech|lawsuit|prosecut|private|defendant|guilt")
        self.assertEqual(suppression.email_from_token(token), self.entry["email"])
        self.assertEqual(delivery.tick(self.db)["reason"], "daily_limit")
        self.assertEqual(guard.status(self.db)["reason"], "send_spacing")
        self.assertIn(guard.domain_key(self.entry["email"]), guard.domain_holds(self.db))
        self.assertEqual(len(guard._read(self.db)["attempts"]), 1)
        self.assertEqual(delivery.status(self.db)["accepted"], 1)
        self.assertFalse(self.db.query(CrmContact).count())
        self.assertEqual(delivery.private_addresses(self.db), {"office@firstcivic.org", "office@secondcivic.org"})
        config = secure_config.get_platform(self.db, delivery.PROVIDER).config
        self.assertTrue(config[delivery.FIELD].startswith("enc::"))
        self.assertNotIn(self.entry["email"], str(config))
        self.now += timedelta(hours=23)
        self.assertEqual(delivery.tick(self.db)["reason"], "daily_limit")
        self.now += timedelta(hours=1)
        self.assertEqual(delivery.tick(self.db)["accepted"], 1)
        self.assertEqual(self.graph.send_mail.call_count, 2)
        self.assertEqual(delivery.tick(self.db)["reason"], "empty")

    def test_revoke_regrant_never_resurrects_a_queued_invitation(self):
        self.queue()
        delivery.revoke(self.db, self.entry["email"])
        # A withdrawal is now an organization-wide hold, including all aliases.
        with self.assertRaises(civic.DirectoryError):
            self.permission("first")
        self.db.rollback()
        self.assertEqual(delivery.automate(self.db, self.now)["reason"], "empty")
        self.assertEqual(delivery.tick(self.db)["reason"], "empty")
        self.assertEqual(delivery.status(self.db)["items"][0]["status"], "cancelled")
        self.graph.send_mail.assert_not_called()

    def test_optout_between_mx_and_reservation_wins(self):
        self.queue()
        def opt_out(_):
            suppression.suppress(self.db, "hello@firstcivic.org")
            return True
        self.mx.side_effect = opt_out
        self.assertEqual(delivery.tick(self.db)["reason"], "permission_or_history_changed")
        self.assertEqual(delivery.status(self.db)["items"][0]["status"], "held")
        self.assertEqual(guard._read(self.db)["attempts"], [])
        self.graph.send_mail.assert_not_called()

    def test_optout_after_reservation_prevents_graph_submission(self):
        self.queue()
        save = guard._save
        def concurrent_stop(db, state):
            save(db, state)
            suppression.suppress(db, "info@firstcivic.org")
        with patch.object(guard, "_save", side_effect=concurrent_stop):
            self.assertEqual(delivery.tick(self.db)["reason"], "permission_or_mailbox_changed")
        self.assertEqual(delivery.status(self.db)["items"][0]["status"], "held")
        self.graph.send_mail.assert_not_called()

    def test_unreadable_queue_does_not_block_permission_withdrawal(self):
        self.queue()
        conn = secure_config.get_platform(self.db, delivery.PROVIDER)
        conn.config = {delivery.FIELD: "enc::damaged"}
        self.db.commit()
        self.assertFalse(delivery.revoke(self.db, self.entry["email"])["organizations"])
        self.assertFalse(conn.enabled)

    def test_changed_copy_and_permission_require_new_decisions(self):
        self.queue()
        with patch.object(civic, "BODY", "Changed body"):
            self.assertEqual(delivery.tick(self.db)["reason"], "permission_or_history_changed")
        self.queue()
        civic.revoke_permission(self.db, self.entry["email"])
        self.assertEqual(delivery.tick(self.db)["reason"], "permission_or_history_changed")
        self.graph.send_mail.assert_not_called()

    def test_off_test_wrong_identity_and_shared_budget(self):
        self.queue()
        for key, value in (("PULSE_OUTBOUND", "test"), ("PULSE_OUTBOUND", "off"),
                           ("PULSE_OBSERVER_DELIVERY", "off")):
            with patch.dict(os.environ, {key: value}):
                self.assertFalse(delivery.tick(self.db)["ran"])
        self.transport.assert_not_called()
        self.transport.return_value = self.graph, "wrong@bvtech.org"
        self.assertEqual(delivery.tick(self.db)["reason"], "no_transport")
        self.transport.return_value = self.graph, delivery.MAILBOX
        state = guard._read(self.db)
        state["attempts"] = [self.now.isoformat()] * guard.DAILY
        guard._save(self.db, state)
        self.assertEqual(delivery.tick(self.db)["reason"], "daily_limit")
        self.mx.assert_not_called()
        self.graph.send_mail.assert_not_called()

    def test_failed_scan_dns_and_stale_mx_hold(self):
        self.queue()
        self.now += timedelta(minutes=21)
        self.graph._get.return_value = {"error": "bad scan"}
        self.assertEqual(delivery.tick(self.db)["reason"], "incomplete_history")
        self.mx.assert_not_called()
        self.graph._get.return_value = {"value": []}
        self.mx.return_value = None
        self.assertEqual(delivery.tick(self.db)["reason"], "dns_unavailable")
        self.assertEqual(delivery.tick(self.db)["reason"], "empty")
        self.now += timedelta(hours=1)
        self.mx.return_value = False
        self.assertEqual(delivery.tick(self.db)["reason"], "mail_domain_unverified")
        self.graph.send_mail.assert_not_called()
        self.assertEqual(delivery.status(self.db)["queued"], 0)

    def test_uncertain_delivery_or_lost_receipt_is_not_replayed(self):
        self.queue()
        self.graph.send_mail.side_effect = TimeoutError("private")
        self.assertEqual(delivery.tick(self.db)["reason"], "provider_unconfirmed")
        self.assertEqual(delivery.status(self.db)["uncertain"], 1)
        self.assertNotIn("private", str(delivery.status(self.db)))
        self.now += timedelta(days=2)
        self.assertEqual(delivery.tick(self.db)["reason"], "empty")
        self.graph.send_mail.assert_called_once()
        self.queue(self.permission("second"))
        self.graph.send_mail.side_effect = None
        with patch.object(delivery, "_receipt", side_effect=RuntimeError("lost commit")):
            self.assertEqual(delivery.tick(self.db)["reason"], "unavailable")
        self.now += timedelta(days=2)
        self.assertEqual(delivery.tick(self.db)["reason"], "empty")
        self.assertEqual(self.graph.send_mail.call_count, 2)
        self.assertEqual(delivery.status(self.db)["uncertain"], 2)

    def test_no_transport_on_reservation_commit_failure(self):
        self.queue()
        with patch.object(guard, "_save", side_effect=RuntimeError("write failed")):
            self.assertEqual(delivery.tick(self.db)["reason"], "unavailable")
        self.assertEqual(delivery.status(self.db)["queued"], 1)
        self.assertEqual(guard._read(self.db)["attempts"], [])
        self.graph.send_mail.assert_not_called()

    def test_endpoints_are_owner_only_uncached_and_strict(self):
        app = FastAPI()
        app.include_router(routes.router)
        user = SimpleNamespace(id=1, email="owner@example.test", role=Role.TECH)
        app.dependency_overrides[current_user] = lambda: user
        app.dependency_overrides[get_db] = lambda: self.db
        client = self.enterContext(TestClient(app))
        path = "/outbound/review/observers"
        self.assertEqual(client.get(path + "/delivery").status_code, 403)
        self.assertEqual(client.post(path + "/schedule", json=self.entry).status_code, 403)
        self.assertEqual(client.post(path + "/cancel", json={"id": "a"*32}).status_code, 403)
        self.assertEqual(client.get(path + "/board").status_code, 403)
        self.assertEqual(client.post(path + "/automation", json={"active": True}).status_code, 403)
        self.assertEqual(client.post(path + "/hold", json={"id":"f"*64}).status_code, 403)
        user.role = Role.OWNER
        reply = client.get(path + "/board")
        self.assertEqual(reply.status_code, 200)
        self.assertIn("no-store", reply.headers["cache-control"])
        self.assertTrue(reply.json()["active"])
        self.assertEqual(client.post(path + "/automation", json={"active": "yes"}).status_code, 422)
        self.assertEqual(client.post(path + "/hold", json={"id":"invalid"}).status_code, 422)
        self.assertEqual(client.post(path + "/automation", json={"active": False}).status_code, 200)
        self.assertEqual(delivery.automate(self.db,self.now)["reason"], "observer_paused")
        self.assertFalse(client.get(path + "/board").json()["active"])
        self.assertEqual(client.post(path + "/automation", json={"active": True}).status_code, 200)
        self.assertIn("no-store", client.get(path + "/delivery").headers["cache-control"])
        for changes in ({"confirmed": 1}, {"cc": ["extra@example.test"]}, {"body": "override"}):
            self.assertEqual(client.post(path + "/schedule", json={**self.entry, **changes}).status_code, 422)
        result = client.post(path + "/schedule", json=self.entry)
        self.assertEqual(result.status_code, 200)
        self.assertIn("no-store", result.headers["cache-control"])
        row = result.json()["items"][0]
        self.assertEqual(client.post(path + "/cancel", json={"id": row["id"]}).json()["queued"], 0)
        self.transport.assert_not_called()

    def test_automatic_day_history_response_and_dnd(self):
        self.assertTrue(board.snapshot(self.db)["active"])
        self.assertEqual(delivery.automate(self.db,self.now)["accepted"], 1)
        self.assertTrue(delivery.business_first(self.db))
        self.assertEqual(delivery.automate(self.db,self.now)["reason"], "empty")
        self.assertEqual(board.snapshot(self.db)["counts"]["uncertain"], 1)
        def mail(db=None):
            return {"complete":True,"checked_at":self.now.isoformat(),"addresses":{}}
        with patch.object(responses,"snapshot",side_effect=mail):
            self.assertEqual(board.snapshot(self.db)["counts"]["waiting"], 1)
            self.now += timedelta(days=7)
            self.assertEqual(board.snapshot(self.db)["counts"]["no_response"], 1)
        self.assertEqual(board.snapshot(self.db)["counts"]["no_response"], 0)
        reply = mail()
        reply["addresses"][self.entry["email"]] = {"reply_at":self.now.isoformat()}
        with patch.object(responses,"snapshot",return_value=reply):
            result = board.snapshot(self.db)
            self.assertEqual(result["counts"]["responded"], 1)
            self.assertEqual(result["counts"]["contacted"], 1)
            board.block(self.db, result["rows"][0]["id"])
            self.assertEqual(board.snapshot(self.db)["counts"]["blocked"], 1)
            self.assertTrue(suppression.is_suppressed(self.db,self.entry["email"]))
        self.assertEqual(business.snapshot(self.db)["counts"]["total"], 0)
        self.graph.send_mail.assert_called_once()

    def source(self, status="intake"):
        row = dict(organization="Seguin Court Watch Alliance", city="Seguin",
                   category="Justice programs", lat=29.5688,lng=-97.9647,
                   source_url="https://samplewatch.org/", status=status, evidence="First party",
                   checked_at=self.now.isoformat(), expires_at=(self.now+timedelta(days=1)).isoformat())
        if status == "intake":
            row["email"]="courtwatch@samplewatch.org"
        secure_config.upsert_platform(self.db,research.PROVIDER,"Sources","System", {
            research._FIELD: json.dumps({"status":"complete", "checked_at":self.now.isoformat(),
                                         "sources":[row]})})
        return row

    def test_no_owner_queue_needed_current_first_party_request_exactly_once(self):
        delivery.revoke(self.db, self.entry["email"])
        row = self.source()
        body = ("<title>Seguin Court Watch Alliance</title><main><p>We welcome requests for "
                "independent trial observers in Guadalupe County, Texas. "
                "Email courtwatch@samplewatch.org.</p></main>")
        with patch.object(research.prospecting,"PublicPages") as fetch:
            fetch.return_value.return_value=body
            self.assertEqual(delivery.automate(self.db,self.now)["reason"],"provider_accepted")
            self.assertEqual(fetch.return_value.call_args.args, (row["source_url"],))
            self.assertEqual(self.graph.send_mail.call_args.args[1],[row["email"]])
            self.assertEqual(delivery.automate(self.db,self.now)["reason"],"empty")
            self.assertEqual(len(delivery._read(self.db)),1)
            self.assertEqual(delivery._read(self.db)[0]["basis"],"intake")
            self.assertEqual(civic.review_directory(self.db)["organizations"],[])
            match = next(x for x in board.snapshot(self.db)["rows"] if x["email"]==row["email"])
            self.assertEqual(match["city"], "Seguin")
            self.assertIn("contacted",match["flags"])
        self.assertEqual(self.db.query(CrmContact).count(),0)
        self.graph.send_mail.assert_called_once()

    def test_block_before_address_discovery_stops_alias_in_both_campaigns(self):
        delivery.revoke(self.db,self.entry["email"])
        self.source("no_intake")
        row = next(x for x in board.snapshot(self.db)["rows"] if x["city"]=="Seguin")
        self.assertFalse(row["email"])
        board.block(self.db,row["id"])
        self.source()
        self.assertEqual(delivery.automate(self.db,self.now)["reason"],"empty")
        self.assertEqual(research.snapshot(self.db)["matched"],0)
        alias="office@tx.samplewatch.org"
        self.db.add(CrmContact(name="Other",email=alias,tags=["email:opt_in"]))
        self.db.commit()
        self.assertIn(guard.fingerprint(alias), guard.holds(self.db))
        self.graph.send_mail.assert_not_called()

    def test_recheck_no_longer_invited_and_event_cutoff(self):
        delivery.revoke(self.db,self.entry["email"])
        self.source()
        with patch.object(research.prospecting,"PublicPages") as fetch:
            fetch.return_value.return_value="<p>Intake closed</p>"
            self.assertEqual(delivery.automate(self.db,self.now)["reason"],"intake_recheck_pending")
            self.assertEqual(guard._read(self.db)["attempts"],[])
            self.now+=timedelta(hours=24)
            self.assertEqual(delivery.automate(self.db,self.now)["reason"],"empty")
            self.assertEqual(delivery._read(self.db)[0]["reason"],"intake_expired")
        self.now = datetime(2027,4,26,5,tzinfo=timezone.utc)
        self.assertEqual(delivery.automate(self.db,self.now)["reason"],"event_closed")
        self.assertTrue(board.snapshot(self.db)["event"]["closed"])
        self.graph.send_mail.assert_not_called()

    def test_central_weekend_automation_and_spacing(self):
        self.now = datetime(2026,12,26,14,59,tzinfo=timezone.utc)
        self.permission("second")
        self.assertEqual(delivery.automate(self.db,self.now)["reason"],"outside_send_window")
        self.now+=timedelta(minutes=1)
        self.assertEqual(delivery.automate(self.db,self.now)["accepted"],1)
        self.assertEqual(delivery.automate(self.db,self.now)["reason"],"send_spacing")
        self.now+=timedelta(minutes=16)
        self.assertEqual(delivery.automate(self.db,self.now)["accepted"],1)
        self.assertEqual(self.graph.send_mail.call_count,2)
