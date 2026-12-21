"""No network. Simulate all-folder Graph pages and the older inbox watcher."""
from datetime import datetime, timedelta, timezone
import json
from unittest import TestCase
from unittest.mock import MagicMock, patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.models import CrmActivity, CrmContact, Notification
from app.services import civic_observers as civic, observer_delivery as delivery
from app.services import observer_responses as responses, outbound
from app.services import outreach_guard as guard, secure_config, suppression

NOW = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)
SENT = NOW - timedelta(days=10)
NEW = "office@fixturecivic.org"
OLD = "contact@civicexample.org"
FAITH = "team@communityfixture.org"
NEXT = "https://graph.microsoft.com/v1.0/users/help%40bvtech.org/messages?$skiptoken=next"


def message(sender, subject="Re: " + civic.SUBJECT, preview="private correspondence", at=NOW-timedelta(hours=1)):
    return {"from":{"emailAddress":{"address":sender}}, "isDraft":False, "subject":subject,
            "bodyPreview":preview, "receivedDateTime":at.isoformat()}


class ResponseTests(TestCase):
    def setUp(self):
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        self.graph = MagicMock()
        self.source = self.enterContext(patch.object(outbound, "_graph_and_mailbox",
                                     return_value=(self.graph, delivery.MAILBOX)))
        self.now = NOW
        self.enterContext(patch.object(guard, "_now", side_effect=lambda: self.now))
        secure_config.upsert_platform(self.db, "m365_mailbox", "Mailbox", "System",
                                      {"mailbox": delivery.MAILBOX})

    def seed(self):
        delivery._stage(self.db, [{"status":"accepted", "email":NEW, "reserved_at":SENT.isoformat()},
                                  {"status":"queued", "email":"team@unsent.org"}])
        for address, tags, campaign in ((OLD, [], "court_support"), (FAITH, ["Church"], "legacy")):
            c = CrmContact(name="Private name", email=address, company="Private group", tags=tags)
            self.db.add(c)
            self.db.flush()
            self.db.add(CrmActivity(contact_id=c.id, type="email", direction="outbound",
                                    subject="Private legacy subject", created_at=SENT,
                                    meta={"campaign":campaign}))
        self.db.commit()

    def tearDown(self):
        self.graph.send_mail.assert_not_called()

    def test_no_history_no_network_and_read_only_snapshot(self):
        self.assertEqual(responses.refresh(self.db, NOW)["reason"], "no_history")
        self.assertFalse(responses.snapshot(self.db)["complete"])
        self.source.assert_not_called()

    def test_invitation_and_both_legacy_sources_deduplicated_and_encrypted(self):
        self.seed()
        auto = message(OLD, "Automatic reply: Private legacy subject", "Remove me")
        reply = message(NEW.upper(), preview="Private correspondence. On Monday Jordan wrote: Unsubscribe")
        self.graph._get.return_value = {"value":[auto, reply, reply,
            message(OLD, "RE: Private legacy subject"),
            message(FAITH, "Re: Private legacy subject", "Please remove us from the list."),
            message(NEW, "Something else"), message("team@unsent.org"),
            message(OLD, "Unsubscribe", at=SENT-timedelta(hours=1)),
            message(delivery.MAILBOX), {**message(NEW, "STOP"),"isDraft":True}]}
        status = responses.refresh(self.db, NOW)
        self.assertTrue(status["complete"])
        self.assertNotIn(NEW, json.dumps(status))
        self.assertEqual(self.graph._get.call_count, 1)
        self.assertIn("/messages?", self.graph._get.call_args.args[0])
        self.assertNotIn("mailFolders", self.graph._get.call_args.args[0])
        self.assertFalse(responses.refresh(self.db, NOW)["ran"])
        self.assertEqual(self.graph._get.call_count, 1)
        stamps = responses.snapshot(self.db)["addresses"]
        self.assertEqual(stamps, {NEW:{"reply_at":reply["receivedDateTime"]},
            OLD:{"reply_at":reply["receivedDateTime"], "automatic_at":auto["receivedDateTime"]},
            FAITH:{"stop_at":reply["receivedDateTime"]}})
        self.assertEqual([r["email"] for r in suppression.all_entries(self.db)], [FAITH])
        stored = secure_config.get_platform(self.db, responses.PROVIDER).config
        self.assertTrue(stored[responses.FIELD].startswith("enc::"))
        decoded = secure_config.get_secret(stored, responses.FIELD)
        for text in ("private correspondence","private legacy", NEW, OLD, FAITH):
            self.assertNotIn(text, decoded.lower())
        self.assertEqual(self.db.query(CrmActivity).count(), 2)

    def test_only_targeted_hard_bounce_suppresses(self):
        self.seed()
        sender = "postmaster@outlook.com"
        self.graph._get.return_value = {"value":[
            message(sender, "Undeliverable", "550 5.1.1 " + NEW),
            message(sender, "Undeliverable", "550 5.1.8 Bad outbound sender " + OLD),
            message(sender, "Undeliverable", "421 4.1.2 " + FAITH),
            message(sender, "Undeliverable", "550 5.1.1 " + OLD + " other@unrelated.org"),
            message("outsider@elsewhere.org", "Undeliverable", "550 5.1.1 " + OLD)]}
        responses.refresh(self.db, NOW)
        stamps = responses.snapshot(self.db)["addresses"]
        self.assertIn("bounce_at", stamps[NEW])
        for addr in (OLD, FAITH):
            self.assertEqual(set(stamps[addr]), {"hold_at"})
        self.assertEqual([r["email"] for r in suppression.all_entries(self.db)], [NEW])

    def test_resume_and_gap_do_not_advance_checkpoint_or_retain_error(self):
        self.seed()
        self.graph._get.side_effect = [{"value":[message(NEW)], "@odata.nextLink":NEXT},
                                      {"value":[message(NEW)]},
                                      {"value":[], "@odata.nextLink":"https://elsewhere.org/messages"},
                                      RuntimeError("private exception"), {"value":[]}]
        with patch.object(responses, "PAGES", 1):
            first = responses.refresh(self.db, NOW)
            self.assertFalse(first["complete"])
            self.assertIsNone(first["checked_at"])
            self.assertEqual(responses.snapshot(self.db)["reason"], "scanning")
            complete = responses.refresh(self.db, NOW+timedelta(minutes=2))
            self.assertFalse(complete["complete"])
            self.assertEqual(complete["reason"], "catch_up")
            self.assertEqual(complete["checked_at"], NOW.isoformat())
            self.assertIn("$skiptoken=next", self.graph._get.call_args.args[0])
        for minute in (6, 8):
            status = responses.refresh(self.db, NOW+timedelta(minutes=minute))
            self.assertFalse(status["complete"])
            self.assertEqual(status["checked_at"], NOW.isoformat())
            self.assertEqual(status["reason"], "scan_failed")
            self.assertNotIn("elsewhere.org", self.graph._get.call_args.args[0])
        self.assertNotIn("private exception", str(responses._read(self.db)))
        self.assertTrue(responses.refresh(self.db, NOW+timedelta(minutes=10))["complete"])
        self.now += timedelta(hours=1)
        snap = responses.snapshot(self.db)
        self.assertEqual(snap["reason"], "stale")
        self.assertFalse(snap["complete"])
        self.assertEqual(list(snap["addresses"]), [NEW])
        self.source.return_value = (self.graph, "another@example.org")
        self.assertEqual(responses.refresh(self.db, self.now)["reason"], "mailbox_unavailable")

    def test_sales_watcher_never_logs_civic_content_or_marks_hot(self):
        self.seed()
        self.graph.list_messages.return_value = [
            {"from":{"address":OLD},"subject":"Re: Private legacy subject","preview":"private reply"},
            {"from":{"address":FAITH},"subject":"Re: Private legacy subject","preview":"private reply"},
            {"from":{"address":"postmaster@outlook.com"},"subject":"Undeliverable",
             "preview":"550 5.1.1 " + OLD}]
        with patch.object(outbound, "_hubspot_flag") as hub:
            result = outbound._watch_replies(self.db, {}, NOW)
            hub.assert_not_called()
        self.assertEqual((result["hot"], result["bounced"]), (0,1))
        self.assertEqual(self.db.query(CrmActivity).count(), 2)
        self.assertTrue(self.db.query(CrmContact).filter_by(email=OLD).one().do_not_contact)
        self.assertTrue(suppression.is_suppressed(self.db, OLD))
        for n in self.db.query(Notification):
            self.assertNotIn("private", n.message.lower())
            self.assertNotIn("outreach reply", n.message.lower())


    def test_transient_failure_retries_same_cursor_and_requires_catch_up(self):
        self.seed()
        self.graph._get.side_effect = [{"value":[message(OLD, "Re: Private legacy subject")],
                                        "@odata.nextLink":NEXT},
                                       TimeoutError(), {"value":[message(NEW)]},
                                       {"value":[message(FAITH, "STOP", at=NOW+timedelta(minutes=1))]}]
        self.assertEqual(responses.refresh(self.db, NOW)["reason"], "scan_failed")
        self.assertFalse(responses.snapshot(self.db)["complete"])
        resumed = responses.refresh(self.db, NOW+timedelta(minutes=2))
        self.assertEqual(resumed["reason"], "catch_up")
        self.assertEqual(self.graph._get.call_args_list[1], self.graph._get.call_args_list[2])
        self.assertIn("$skiptoken=next", self.graph._get.call_args.args[0])
        self.assertTrue(responses.refresh(self.db, NOW+timedelta(minutes=4))["complete"])
        self.assertIn("2026-12-21T15:50:00Z", self.graph._get.call_args.args[0])
        self.assertTrue(suppression.is_suppressed(self.db, FAITH))
