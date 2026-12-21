"""Public observation guide. No network access, credentials or mail transport."""
from datetime import datetime, timedelta, timezone
import os
from unittest import TestCase
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes import observe_public as guide


class ObservationGuide(TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_OBSERVER_DELIVERY": "auto"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("Offline")))
        self.now = datetime(2027, 4, 26, 4, 59, 59, tzinfo=timezone.utc)
        self.enterContext(patch.object(guide, "_now", side_effect=lambda: self.now))
        app = FastAPI()
        app.include_router(guide.router)
        self.client = self.enterContext(TestClient(app))

    def test_active_without_login_or_tracking(self):
        r = self.client.get("/observe/?token=ignore-me", headers={"Host": "untrusted.test"})
        self.assertEqual(r.status_code, 200)
        self.assertIn("no-store", r.headers["cache-control"])
        self.assertNotIn("set-cookie", r.headers)
        for expected in ("Monday, April 26, 2027", "25th Judicial District Court",
                         "Guadalupe County", "Seguin, Texas", "No specific proceeding",
                         "mailto:help@bvtech.org", 'data-remaining-ms="1000"',
                         'rel="canonical" href="https://portal.bvtech.org/observe/"',
                         'name="referrer" content="no-referrer"',
                         "https://www.guadalupetx.gov/page/open/7446/0/2027%20Judge%20Old%20Final%20Revised.pdf",
                         "https://www.guadalupetx.gov/page/open/3337/0/2025%20Current%20Local%20Rules%20Guadalupe%20County.pdf"):
            self.assertIn(expected, r.text)
        for forbidden in ("ignore-me", "untrusted.test", "<form", "<input", "<iframe",
                          "Polasek", "Rivera", "Pryor", "Cofer", "analytics", "/login"):
            self.assertNotIn(forbidden, r.text)
        self.assertEqual(self.client.post("/observe/").status_code, 405)

    def assert_closed(self):
        r = self.client.get("/observe/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("invitation is closed", r.text)
        self.assertIn("Local court rules", r.text)
        for invitation in ("<time", "April 26", "mailto:", "Copy link", "observe.js", "data-remaining-ms"):
            self.assertNotIn(invitation, r.text)

    def test_closes_at_midnight_central(self):
        self.now += timedelta(seconds=1)
        self.assert_closed()
        self.now += timedelta(days=365)
        self.assert_closed()

    def test_pause_and_invalid_values_fail_closed(self):
        for mode in ("OFF", "  off ", "false", "0", "", "test", "unknown"):
            with self.subTest(mode=mode), patch.dict(os.environ, {"PULSE_OBSERVER_DELIVERY": mode}):
                self.assert_closed()
        with patch.dict(os.environ, {"PULSE_OBSERVER_DELIVERY": " live "}):
            self.assertIn("mailto:help@bvtech.org", self.client.get("/observe/").text)
