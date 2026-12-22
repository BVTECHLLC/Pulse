"""Worker paging tests use isolated storage and simulated Graph pages, never network I/O."""
from datetime import datetime, timedelta, timezone
import json
from unittest import TestCase
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.services import observer_delivery as delivery, observer_responses as replies
from app.services import outbound, outreach_guard as guard, secure_config

NOW = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)
BOX = delivery.MAILBOX
SITE = "https://graph.microsoft.com/v1.0"
PATH = "/users/help%40bvtech.org/messages"
NEXT = SITE + PATH + "?%24skiptoken=opaque%2Btoken%2F%3D&%24top=200"


def page(n=None):
    msg = {"from":{"emailAddress":{"address":"office@sample.org"}}, "isDraft":False,
           "toRecipients":[], "ccRecipients":[], "bccRecipients":[], "subject":"Private",
           "receivedDateTime":(NOW-timedelta(hours=1)).isoformat(), "bodyPreview":"Private content"}
    out = {"value":[msg]}
    if n is not None:
        out["@odata.nextLink"] = SITE + PATH + "?$skip=" + str(n) + "&$top=200"
    return out


class Paging(TestCase):
    def setUp(self):
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("Offline")))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        secure_config.upsert_platform(self.db, "m365_mailbox", "Mailbox", "System", {"mailbox":BOX})
        self.graph = MagicMock()
        self.enterContext(patch.object(outbound, "_graph_and_mailbox", return_value=(self.graph, BOX)))
        delivery._stage(self.db, [{"status":"accepted", "email":"office@sample.org",
                                   "reserved_at":(NOW-timedelta(days=2)).isoformat()}])
        self.db.commit()

    def tearDown(self):
        self.graph.send_mail.assert_not_called()

    def test_graph_base_applied_once_and_only_same_mailbox_continuations(self):
        for url in (NEXT, NEXT.replace("help%40bvtech.org","HELP@bvtech.org"),
                    NEXT.replace("users/help%40bvtech.org","users('help%40bvtech.org')")):
            cursor = guard._next(url, BOX)
            self.assertEqual(SITE + guard.validated_cursor(cursor, BOX), url)
        for url in (NEXT.replace("help","other"), NEXT.replace("messages","contacts"),
                    NEXT.replace("graph.microsoft.com","example.org"), NEXT+"#bad",
                    NEXT.replace("%24skiptoken","unknown"), NEXT.replace("users", "me"),
                    NEXT+"\r\n", NEXT.replace("users/", "users/%2e%2e/")):
            with self.assertRaises(guard.CursorError):
                guard._next(url, BOX)

    def test_history_worker_progress_and_required_catchup(self):
        self.graph._get.side_effect = [page(i) for i in range(1,15)] + [page(),page()]
        with patch.object(guard, "_ticks", return_value=0):
            first = guard.refresh(self.db,self.graph,BOX,NOW,worker=True)
            self.assertFalse(first["ready"])
            self.assertEqual(self.graph._get.call_count,12)
            state = guard._read(self.db)
            self.assertEqual((state["pages_read"],state["messages_read"],state["sync_reason"]),(12,12,"scanning"))
            self.assertIsNone(state["checked"])
            self.assertNotIn("Private",json.dumps(state))
            self.assertNotIn("office@sample.org",json.dumps(state))
            minute = NOW+timedelta(minutes=1)
            self.assertFalse(guard.refresh(self.db,self.graph,BOX,minute,worker=True)["ready"])
            state = guard._read(self.db)
            self.assertEqual((state["pages_read"],state["last_batch_pages"],state["sync_reason"]),(15,3,"catch_up"))
            self.assertTrue(guard.refresh(self.db,self.graph,BOX,minute,worker=True)["ready"])
            self.assertIn("lastModifiedDateTime", self.graph._get.call_args.args[0])
            self.assertEqual(guard._read(self.db)["sync_reason"],"current")

    def test_history_time_limit_and_incomplete_second_page_never_advance(self):
        self.graph._get.side_effect = [page(1),{"value":[{}]},page()]
        with patch.object(guard,"_ticks",side_effect=[0,13]):
            guard.refresh(self.db,self.graph,BOX,NOW,worker=True)
        self.assertEqual(self.graph._get.call_count,1)
        cursor = guard._read(self.db)["cursor"]
        self.assertTrue(cursor)
        self.assertFalse(guard.refresh(self.db,self.graph,BOX,NOW,worker=True)["ready"])
        state = guard._read(self.db)
        self.assertEqual(state["sync_reason"],"malformed_page")
        self.assertEqual(state["cursor"],cursor)
        self.assertIsNone(state["checked"])
        self.assertFalse(guard.refresh(self.db,self.graph,BOX,NOW,worker=True)["ready"])
        self.assertEqual(self.graph._get.call_args.args[0],cursor)

    def test_throttle_uses_wrapped_retry_after_and_keeps_validated_cursor(self):
        try:
            try:
                raise HTTPError(NEXT,429,"Private",{"Retry-After":"180"},None)
            except HTTPError as exc:
                raise RuntimeError("Graph private URL omitted") from exc
        except RuntimeError as failure:
            self.graph._get.side_effect = [page(1),failure,page(),page()]
        guard.refresh(self.db,self.graph,BOX,NOW,worker=True)
        state = guard._read(self.db)
        self.assertEqual(state["sync_reason"],"throttled")
        self.assertEqual(state["retry_at"],(NOW+timedelta(minutes=3)).isoformat())
        self.assertNotIn("Private",json.dumps(state))
        self.assertFalse(guard.refresh(self.db,self.graph,BOX,NOW+timedelta(minutes=2))["ready"])
        self.assertEqual(self.graph._get.call_count,2)
        allowed = NOW+timedelta(minutes=3)
        self.assertFalse(guard.refresh(self.db,self.graph,BOX,allowed,worker=True)["ready"])
        self.assertEqual(self.graph._get.call_args.args[0],state["cursor"])
        self.assertTrue(guard.refresh(self.db,self.graph,BOX,allowed,worker=True)["ready"])

    def test_observer_worker_budget_and_retry(self):
        self.graph._get.side_effect = [page(i) for i in range(1,10)] + [TimeoutError(),page(),page()]
        with patch.object(guard,"_ticks",return_value=0):
            progress = replies.refresh(self.db,NOW,worker=True)
            self.assertEqual((progress["pages_read"],progress["messages_read"],progress["reason"]),(8,8,"scanning"))
            failed = replies.refresh(self.db,NOW,worker=True)
            self.assertEqual((failed["pages_read"],failed["sync_reason"]),(9,"graph_timeout"))
            self.assertIsNone(failed["checked_at"])
            self.assertFalse(replies.refresh(self.db,NOW)["ran"])
            self.assertEqual(self.graph._get.call_count,10)
            later = NOW+timedelta(minutes=2)
            self.assertEqual(replies.refresh(self.db,later,worker=True)["reason"],"catch_up")
            self.assertTrue(replies.refresh(self.db,later,worker=True)["complete"])
            self.assertNotIn("Private",json.dumps(replies._read(self.db)))

    def test_observer_concurrent_stale_writer_cannot_replace_newer_receipt(self):
        old = replies._read(self.db)
        current = dict(old, sync_at=NOW.isoformat(), reason="scanning",cursor=PATH+"?$skip=5")
        replies._save(self.db,current)
        chosen = replies._checkpoint(self.db,old,dict(old,reason="current",cursor=""))
        self.assertEqual(chosen["reason"],"scanning")
        self.assertEqual(replies._read(self.db)["cursor"],current["cursor"])
