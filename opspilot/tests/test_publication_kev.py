from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import patch

from app.services import daily_kev as kev

NOW = datetime(2026, 12, 29, 14, 30, tzinfo=timezone.utc)


def entry(n=1, added="2026-12-28"):
    return dict(cveID=f"CVE-2026-{1000+n}", dateAdded=added, dueDate="2027-01-20",
                vendorProject="Example", product="Example Suite")


class DailyKEV(TestCase):
    def setUp(self):
        self.primary = self.enterContext(patch.object(kev.jp_site, "_KEV_FEED", return_value=[entry()]))
        self.mirror = self.enterContext(patch.object(kev, "_mirror", side_effect=OSError))

    def test_retry_and_late_entries(self):
        state = {}
        post = kev.prepare(None, NOW, state)
        self.assertFalse(post["noindex"])
        self.assertEqual(post, kev.prepare(None, NOW, state))
        self.assertNotIn("kev_last", state)
        state["kev_last"] = post["metadata"]
        self.primary.return_value += [entry(2, "2026-12-29"), entry(2, "2026-12-29"), entry(3, "2026-12-31")]
        second = kev.prepare(None, NOW + timedelta(days=1), state)
        self.assertEqual(second["slug"], "bvtech-news-kev-2026-12-30")
        self.assertEqual(second["html"].count("<li>"), 1)
        self.assertIn("CVE-2026-1002", second["html"])
        self.assertNotIn("CVE-2026-1001", second["html"])
        self.assertNotIn("CVE-2026-1003", second["html"])
        state["kev_last"] = second["metadata"]
        quiet = kev.prepare(None, NOW + timedelta(days=1, hours=1), state)
        self.assertTrue(quiet["noindex"])
        self.assertIn("Previously listed", quiet["html"])
        self.mirror.assert_not_called()

    def test_outage_and_recovery(self):
        last = kev.prepare(None, NOW, {})["metadata"]
        self.primary.side_effect = OSError()
        state = {"kev_last": last, "news": {"attempts": 2}}
        with self.assertRaises(ValueError):
            kev.prepare(None, NOW, state)
        state["news"]["attempts"] = 3
        down = kev.prepare(None, NOW + timedelta(days=1), state)
        self.assertIn("could not verify", down["html"])
        self.assertTrue(down["noindex"])
        self.assertEqual(down["metadata"], last)
        self.assertNotIn("CVE-", down["html"])
        self.mirror.side_effect = None
        self.mirror.return_value = [entry(), entry(2, "2026-12-29")]
        recovered = kev.prepare(None, NOW + timedelta(days=2), state)
        self.assertFalse(recovered["noindex"])
        self.assertIn("GitHub mirror", recovered["html"])
        self.assertIn("CVE-2026-1002", recovered["html"])

    def test_bad_records_and_central_time(self):
        self.primary.return_value = [None, {}, entry() | {"cveID": "abc"}, entry() | {"dueDate": "bad"},
                                     entry() | {"product": 'App <script>alert(1)</script>'}]
        post = kev.prepare(None, NOW.replace(hour=2), {})
        self.assertEqual(post["date"], "2026-12-28")
        self.assertNotIn("<script>", post["html"])
        self.assertIn("&lt;script&gt;", post["html"])
        self.assertEqual(post["metadata"]["ids"], ["CVE-2026-1001"])

    def test_long_initial_gap_does_not_flood_and_stale_primary_is_rejected(self):
        self.primary.return_value = [entry(n, "2026-12-23") for n in range(25)]
        post = kev.prepare(None, NOW, {})
        self.assertTrue(post["noindex"])
        self.assertEqual(post["html"].count("<li>"), 3)
        with self.assertRaises(ValueError):
            kev.prepare(None, NOW, {"kev_last": {"latest": "2026-12-28"}})
