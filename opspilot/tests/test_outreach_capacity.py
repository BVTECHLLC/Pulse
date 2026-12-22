"""Cross-program capacity and read-only worker checks with synthetic data."""
from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import MagicMock, patch
from app.services import outreach_guard as g, scheduler, observer_responses, outbound

NOW = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)


def records(n, age=3, confirmed=True):
    state = dict(prior={}, attempts=[])
    for i in range(n):
        address = f"office@org-{i}.example"
        g.record_attempt(state, address, NOW - timedelta(days=age, minutes=16*(n-i)),
                         "business" if i%2 else "observer")
        state["quality"][-1]["accepted"] = confirmed
    return state


class Capacity(TestCase):
    def test_earned_limit(self):
        for n, cap in ((0,10),(9,10),(10,16),(30,24),(60,36)):
            state = records(n)
            self.assertEqual(g._ramp(state, {}, NOW, 36)[:2], (cap,n))
            self.assertEqual(g._ramp(state, {}, NOW, 3)[0], 3)
            self.assertNotIn("@", str(state))
        self.assertEqual(g._ramp(records(10, 1), {}, NOW, 36)[0], 10)
        self.assertEqual(g._ramp(records(60, 31), {}, NOW, 36)[1], 0)

    def test_failure_backoff_and_late_report(self):
        self.assertEqual(g._ramp(records(1, 0, False), {}, NOW, 36)[0], 5)
        self.assertEqual(g._ramp(records(2, 0, False), {}, NOW, 36)[0], 0)
        state = records(15)
        suppressed = {}
        for i, limit in enumerate((5,0)):
            suppressed[state["quality"][i]["key"]] = NOW.isoformat()
            self.assertEqual(g._ramp(state, suppressed, NOW, 36)[:2], (limit,0))
        self.assertEqual(g._ramp(state, suppressed, NOW+timedelta(days=3), 36)[:2], (10,0))

    def test_stop_and_marketing_footer(self):
        self.assertTrue(g.wants_stop("Re", "Please unsubscribe from this newsletter."))
        self.assertTrue(g.wants_stop("Re", "Stop emailing us. Click here to unsubscribe."))
        self.assertFalse(g.wants_stop("News", "Quarterly report. Click here to unsubscribe."))

    def test_mail_worker_never_sends(self):
        db, graph = MagicMock(), MagicMock()
        db.get_bind.return_value.dialect.name = "sqlite"
        with patch.object(outbound, "_graph_and_mailbox", return_value=(graph,"test@example.org")), \
                patch.object(g, "_mailbox", return_value="test@example.org"), \
                patch.object(g, "refresh") as refresh, patch.object(observer_responses, "refresh") as reply:
            refresh.return_value = {"sync_reason":"throttled"}
            self.assertEqual(scheduler.sync_history(db, NOW), "throttled")
            reply.assert_not_called()
            refresh.return_value = {"sync_reason":"scanning"}
            self.assertEqual(scheduler.sync_history(db, NOW), "scanning")
            reply.assert_called_once_with(db, NOW, worker=True)
            with scheduler.exclusive(db, scheduler.HISTORY_LOCK):
                self.assertEqual(scheduler.sync_history(db, NOW), "busy")
            graph.send_mail.assert_not_called()
