"""Offline mailbox fixtures. No Graph, CRM or sender credentials needed."""
import importlib.util
import json
from datetime import datetime, timezone, timedelta
from pathlib import Path
from types import ModuleType, SimpleNamespace as NS
from unittest import TestCase
from unittest.mock import patch, MagicMock
import sys

NOW = datetime(2026, 5, 2, 15, tzinfo=timezone.utc)
BOX = "team@owner.example"
NEXT = "https://graph.microsoft.com/v1.0/users/team%40owner.example/messages?$skiptoken=opaque"


def row(sender="customer@example.test", **kwargs):
    return {"from": {"emailAddress": {"address": sender}}, "isDraft": False,
            "toRecipients": [], "ccRecipients": [], "bccRecipients": [], **kwargs}


class Graph:
    def __init__(self, *pages):
        self.pages = iter(pages)
        self.paths = []

    def _get(self, path):
        self.paths.append(path)
        return next(self.pages)


class GuardTests(TestCase):
    def setUp(self):
        self.store = {"m365_mailbox": NS(config={"mailbox": BOX}, enabled=True)}
        self.suppressed = {}
        self.db = MagicMock()
        self.db.get_bind.return_value.dialect.name = "postgresql"
        self.contacts = []
        self.touches = []

        class Results(list):
            def join(self, *_): return self
            def filter(self, *_): return self
            def yield_per(self, *_): return self
            def first(self): return self[0] if self else None

        def query(*fields):
            if fields == (fake["offline.models"].CrmContact,):
                return Results(NS(email=e, do_not_contact=d, status=s, client_id=i, tags=t)
                               for e, d, s, i, t in self.contacts)
            if fields == ("id",):
                return Results([(1,)])
            if fields == ("email",):
                return Results(self.touches)
            return Results(c[:len(fields)] for c in self.contacts)

        self.db.query.side_effect = query
        fake = {name: ModuleType(name) for name in [
            "offline", "offline.services", "offline.models", "offline.services.outbound_campaigns",
            "sqlalchemy",
        ]}
        fake["offline.services"].secure_config = NS(
            get_platform=lambda db, key: self.store.get(key),
            get_secret=lambda config, key: config[key],
            upsert_platform=lambda db, key, name, category, cfg: self.store.update({key: NS(config=cfg)}))
        fake["offline.services"].suppression = NS(
            normalize=lambda addr: (addr or "").strip().lower(),
            suppress=lambda db, addr, src: self.suppressed.update({addr: src}),
            all_entries=lambda db: [{"email": a} for a in self.suppressed],
            is_suppressed=lambda db, a: a in self.suppressed)
        fake["offline.services.outbound_campaigns"].FAITH_TAG_SET = {"faith"}
        fake["offline.services"].business_intake = NS(TAG="outreach:invited", eligible=lambda *_: False)
        fake["offline.models"].CrmContact = NS(id="id", email="email", do_not_contact=1, status=2,
                                               client_id=3, tags=4)
        fake["offline.models"].CrmActivity = NS(contact_id=1, type="email")
        fake["sqlalchemy"].func = MagicMock()
        fake["sqlalchemy"].text = str
        self.enterContext(patch.dict(sys.modules, fake))
        path = Path(__file__).resolve().parents[1] / "app/services/outreach_guard.py"
        spec = importlib.util.spec_from_file_location("offline.services.outreach_guard", path)
        self.g = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.g)

    def test_partial_scan_and_long_catch_up(self):
        self.assertFalse(self.g.status(self.db, NOW)["ready"])
        self.g.PAGES = 1
        graph = Graph({"value": [row()], "@odata.nextLink": NEXT},
                      {"value": [row(BOX, bccRecipients=[row("hidden@example.org")["from"]])]},
                      {"value": []})
        self.assertFalse(self.g.refresh(self.db, graph, BOX, NOW)["ready"])
        later = NOW + timedelta(minutes=30)
        self.assertEqual(self.g.refresh(self.db, graph, BOX, later)["reason"], "stale_history")
        self.assertTrue(self.g.refresh(self.db, graph, BOX, later)["ready"])
        self.assertIn("?$skiptoken=opaque", graph.paths[1])
        self.assertIn("lastModifiedDateTime", graph.paths[2])
        state = self.g._read(self.db)
        self.assertNotIn("customer@example.test", json.dumps(state))
        self.assertNotIn("hidden@example.org", json.dumps(state))
        for a in ("customer@example.test", "HIDDEN@example.org"):
            with self.assertRaises(RuntimeError):
                self.g.reserve(self.db, a, later)

    def test_missing_failed_or_untrusted_history(self):
        for page in ({"value":[]}, {}, {"value": [{}]},
                     {"value":[row()], "@odata.nextLink":"https://untrusted.invalid/v1.0/a"}):
            self.assertFalse(self.g.refresh(self.db, Graph(page), BOX, NOW)["ready"])
        self.assertTrue(self.g.refresh(self.db, Graph({"value":[row()]}), BOX, NOW)["ready"])
        self.assertFalse(self.g.refresh(self.db, Graph(), BOX, NOW+timedelta(minutes=4))["ready"])
        with self.assertRaises(RuntimeError):
            self.g.reserve(self.db, "blocked@example.org", NOW)

    def test_lower_limit_is_respected(self):
        self.store["outbound_campaign"] = NS(config={"target": 1})
        self.g.refresh(self.db, Graph({"value":[row()]}), BOX, NOW)
        self.g.reserve(self.db, "first@example.org", NOW)
        self.assertEqual(self.g.status(self.db, NOW)["reason"], "daily_limit")

    def test_shared_daily_budget_and_spacing_survive_reload(self):
        for i in range(6):
            when = NOW + timedelta(minutes=16*i)
            self.g.refresh(self.db, Graph({"value":[row()]}), BOX, when)
            if i == 5:
                with self.assertRaisesRegex(RuntimeError, "daily_limit"):
                    self.g.reserve(self.db, "extra@example.org", when)
                break
            self.g.reserve(self.db, f"new{i}@example{i}.org", when)
            self.g.accepted(self.db, f"new{i}@example{i}.org", when)
            with self.assertRaisesRegex(RuntimeError, "daily_limit" if i == 4 else "send_spacing"):
                self.g.reserve(self.db, "different@example.org", when)
            self.assertEqual(self.g._read(self.db)["prior"][self.g.fingerprint(f"new{i}@example{i}.org")], "reserved")

    def test_short_sender_notice_and_automatic_acknowledgements(self):
        result = self.g.delivery_issue("Undeliverable",
            "The sending email address was not recognized as a valid sender")
        self.assertEqual(result, "sender")
        self.assertTrue(self.g.automatic_reply("Automatic reply: our proposal", ""))
        for subject in ("Auto-Reply", "Vacation reply", "Auto acknowledgement"):
            self.assertTrue(self.g.automatic_reply(subject, "Unsubscribe"))
            self.assertEqual(self.g._participants([row(subject=subject, bodyPreview="Unsubscribe")], BOX),
                             {"customer@example.test": "prior_contact"})
        self.assertTrue(self.g.automatic_reply("We received your request", ""))
        self.assertFalse(self.g.automatic_reply("Re: question", "Please explain the cost."))

    def test_sender_failure_is_not_a_recipient_bounce(self):
        notice = row("postmaster@example.org", subject="Undeliverable",
                     bodyPreview="550 5.1.8 Bad outbound sender contact@example.test",
                     receivedDateTime=NOW.isoformat())
        result = self.g.refresh(self.db, Graph({"value": [notice]}), BOX, NOW)
        self.assertEqual(result["reason"], "mailbox_restricted")
        self.assertFalse(self.suppressed)
        self.assertNotIn("contact@example.test", self.g._participants([notice], BOX))
        for reason in ("421 4.1.2", "550 5.7.1", "mailbox full", "Please retry later"):
            self.assertEqual(self.g.delivery_issue("Undeliverable", reason), "hold")

    def test_global_stop_bounce_and_cc(self):
        pages = {"value":[row("former@example.org", subject="Unsubscribe"),
                          row("postmaster@example.org",subject="Undeliverable",bodyPreview="550 5.1.1 dead@example.org")]}
        self.g.refresh(self.db, Graph(pages), BOX, NOW)
        self.assertEqual(set(self.suppressed), {"dead@example.org","former@example.org"})
        for addr in self.suppressed:
            with self.assertRaises(RuntimeError):
                self.g.check_optout(self.db, ["new@example.org",addr.upper()])

    def test_duplicate_record_holds_unreviewed_and_court(self):
        self.g.refresh(self.db, Graph({"value":[row()]}), BOX, NOW)
        self.touches.append(("previous@example.org",))
        self.contacts.extend([("DUP@example.org", True,"new",None,[]),
                              ("dup@example.org",False,"new",None,["outreach:approved"]),
                              ("no-consent@example.org",False,"new",None,[]),
                              ("review@example.org",False,"review",None,["email:opt_in"]),
                              ("faith@example.org",False,"new",None,["faith","outreach:approved"])])
        for local in ("dup","no-consent","review","faith","previous"):
            with self.assertRaisesRegex(RuntimeError,"prior_contact"):
                self.g.reserve(self.db,local+"@example.org",NOW)


    def test_no_second_mailbox_at_contacted_domain(self):
        for i in range(2):
            when = NOW + timedelta(minutes=20*i)
            self.g.refresh(self.db, Graph({"value":[row()]}), BOX, when)
            if not i:
                self.g.reserve(self.db, "new@sample.org", when)
            else:
                with self.assertRaisesRegex(RuntimeError, "prior_contact"):
                    self.g.reserve(self.db, "other@sample.org", when)
                with self.assertRaisesRegex(RuntimeError, "prior_contact"):
                    self.g.reserve(self.db, "info@example.test", when)

    def test_inline_footer_and_actual_opt_out(self):
        self.assertFalse(self.g.wants_stop("Re: IT", "Please send a quote. On Monday Jordan wrote: Reply STOP or unsubscribe"))
        self.assertTrue(self.g.wants_stop("Re: IT", "Thanks, please remove us from the list."))
        self.assertTrue(self.g.wants_stop("", "Please stop."))


    def test_resume_after_timeout_holds_until_incremental_check(self):
        paused = row("postmaster@example.org", subject="Undeliverable",
                     bodyPreview="550 5.1.8 bad outbound sender", receivedDateTime=NOW.isoformat())
        first = Graph({"value": [row("stop@example.org", subject="STOP"), paused],
                       "@odata.nextLink": NEXT})
        # Exhaustion simulates an interrupted second request.
        self.assertFalse(self.g.refresh(self.db, first, BOX, NOW)["ready"])
        self.assertIn("$skiptoken=opaque", self.g._read(self.db)["cursor"])
        self.assertEqual(self.suppressed["stop@example.org"], "m365_stop")
        graph = Graph({"value": [row()]}, {"value": [row("late@example.org", subject="STOP")]})
        self.assertFalse(self.g.refresh(self.db, graph, BOX, NOW+timedelta(minutes=2))["ready"])
        self.assertEqual(graph.paths[0], first.paths[-1])
        result = self.g.refresh(self.db, graph, BOX, NOW+timedelta(minutes=4))
        self.assertEqual(result["reason"], "mailbox_restricted")
        self.assertIn("lastModifiedDateTime", graph.paths[1])
        self.assertIn("2026-05-02T14:50:00Z", graph.paths[1])
        self.assertEqual(self.suppressed["late@example.org"], "m365_stop")

    def test_short_multi_tick_scan_cannot_send_before_catchup(self):
        self.g.PAGES = 1
        graph = Graph({"value":[row()], "@odata.nextLink": NEXT}, {"value":[]}, {"value":[]})
        self.g.refresh(self.db, graph, BOX, NOW)
        later = NOW+timedelta(minutes=2)
        self.assertFalse(self.g.refresh(self.db, graph, BOX, later)["ready"])
        with self.assertRaises(RuntimeError):
            self.g.reserve(self.db, "new@another.org", later)
        self.assertTrue(self.g.refresh(self.db, graph, BOX, later)["ready"])
        self.assertIn("lastModifiedDateTime", graph.paths[2])

    def test_stop_overrides_transient_and_hard_notices_in_either_order(self):
        address = "former@example.org"
        stop = row(address, subject="Please unsubscribe")
        delay = row("postmaster@example.org", subject="Delivery failure",
                    bodyPreview="421 4.1.2 " + address)
        bounce = row("postmaster@example.org", subject="Delivery failure",
                     bodyPreview="550 5.1.1 " + address)
        for rows in ([stop, delay], [delay, stop], [stop, bounce], [bounce, stop]):
            self.assertEqual(self.g._participants(rows, BOX)[address], "stop")
        graph = Graph({"value":[bounce], "@odata.nextLink": NEXT}, {"value":[stop, delay]})
        self.g.refresh(self.db, graph, BOX, NOW)
        self.assertEqual(self.suppressed[address], "m365_stop")
        self.assertEqual(self.g._read(self.db)["prior"][self.g.fingerprint(address)], "stop")

    def test_expired_continuation_restarts_and_an_untrusted_saved_cursor_is_never_requested(self):
        graph = MagicMock()
        graph._get.side_effect = [{"value":[row()], "@odata.nextLink":NEXT},
                                  RuntimeError("HTTP Error 410: Gone")]
        self.assertFalse(self.g.refresh(self.db, graph, BOX, NOW)["ready"])
        state = self.g._read(self.db)
        self.assertFalse(state["cursor"])
        state["cursor"] = "/users/other@example.org/messages?$skiptoken=wrong"
        self.g._save(self.db, state)
        graph.reset_mock()
        self.assertFalse(self.g.refresh(self.db, graph, BOX, NOW)["ready"])
        graph._get.assert_not_called()
