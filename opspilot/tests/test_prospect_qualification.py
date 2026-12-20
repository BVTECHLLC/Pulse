"""Synthetic business records only. No DNS, external systems or live data."""
import json
import os
import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch

from app.services import prospecting as p


class Qualification(unittest.TestCase):
    def setUp(self):
        self.db = Mock()
        self.db.query.return_value.yield_per.return_value = []
        self.place = {"place_id": "osm/node/8", "name": "Fixture Law PLLC",
                      "business_status": "OPERATIONAL"}
        self.details = {"website": "https://fixturelaw.com", "email": "staff@fixturelaw.com",
                        "formatted_address": "1 Main St, Austin, TX 78701"}
        self.fetch = Mock(return_value='Locally owned law firm. <a href="mailto:info@fixturelaw.com">Office</a>')
        self.client = Mock()
        self.client.text_search.return_value = [self.place]
        self.client.place_details.return_value = self.details
        self.now = datetime(2026, 12, 20, 15, tzinfo=timezone.utc)
        self.env = patch.dict(os.environ, {"PULSE_PROSPECT": "on"})
        self.env.start()
        self.addCleanup(self.env.stop)

    def review(self):
        class Contact(SimpleNamespace):
            company = website = email = phone = None
        with patch.object(p, "CrmContact", Contact):
            return p.run(self.db, self.client, "austin", "law firm", fetch=self.fetch)

    def test_review_only(self):
        report = self.review()
        self.assertEqual((report["review"], report["emailable"]), (1, 0))
        row = self.db.add.call_args.args[0]
        self.assertEqual((row.status, row.email), ("review", "info@fixturelaw.com"))
        notes = json.loads(row.notes)
        self.assertEqual(notes["listing_id"], "osm/node/8")
        self.assertEqual(notes["mailbox_url"], self.details["website"])
        self.assertNotIn("staff@", row.notes)

    def test_never_guess_or_collect_people(self):
        for bad in ("direct", "information", "owner", "info+tag", "billing", "admin", "noreply", "support"):
            self.assertIsNone(p._published_role(f'<a href="mailto:{bad}@fixturelaw.com">X</a>', "fixturelaw.com"))
        for bad in ("info@fixturelaw.com", '<a href="mailto:info@notfixturelaw.com">',
                    '<!--<a href="mailto:info@fixturelaw.com">-->', '<a href="mailto:info@fixturelaw.com.biz">'):
            self.assertIsNone(p._published_role(bad, "fixturelaw.com"))
        self.fetch.return_value = "Locally owned company. info@fixturelaw.com"
        self.details["email"] = "info@fixturelaw.com"
        self.assertEqual(self.review()["created"], 0)

    def test_market_size_industry_gates_before_fetch(self):
        for update in ({"formatted_address": "Austin, MN"}, {"formatted_address": "1 Main St, Dallas, TX"},
                       {"employees": "2000"}, {"business_status": "CLOSED_TEMPORARILY"},
                       {"user_ratings_total": 2000}, {"website": "http://localhost"},
                       {"website": "https://gmail.com"}, {"website": "https://other.com@fixturelaw.com"}):
            with patch.dict(self.details, update):
                self.assertEqual(self.review()["created"], 0, update)
        for bad in ("State Farm Law", "National Law", "University Law Center", "Dental Practice"):
            with patch.dict(self.place, {"name": bad}):
                self.assertEqual(self.review()["created"], 0, bad)
        self.fetch.assert_not_called()

    def test_no_generic_or_non_business_search(self):
        with self.assertRaises(p.ProspectingError):
            p.run(self.db, self.client, "austin", "church")
        self.client.text_search.assert_not_called()

    def test_unknown_size_and_multi_location(self):
        for text in ("Office", "Locally owned with multiple locations", "Family-owned with 100 employees"):
            self.fetch.return_value = text + '<a href="mailto:contact@fixturelaw.com">X</a>'
            self.assertEqual(self.review()["created"], 0)

    def test_existing_across_markets_and_duplicate_batch(self):
        for row in (("Fixture Law LLC", None, None, None), ("Other", None, "office@fixturelaw.com", None)):
            self.db.query.return_value.yield_per.return_value = [row]
            self.assertEqual(self.review()["skipped_existing"], 1)
        self.fetch.assert_not_called()
        self.db.query.return_value.yield_per.return_value = []
        self.client.text_search.return_value.append({**self.place, "place_id": "osm/node/9"})
        self.assertEqual(self.review()["created"], 1)

    def test_daily_reservation_and_budget(self):
        with patch.object(p, "_reserve_day", side_effect=[0, None]) as reserve, \
                patch.object(p, "OverpassClient"), patch.object(p, "run", return_value={"samples": []}) as run:
            self.assertFalse(p.discover_daily(self.db, self.now.replace(hour=10))["ran"])
            reserve.assert_not_called()
            self.assertNotIn("samples", p.discover_daily(self.db, self.now))
            self.assertEqual(run.call_args.kwargs["max_results"], 10)
            self.assertFalse(p.discover_daily(self.db, self.now)["ran"])
            run.assert_called_once()
            os.environ["PULSE_PROSPECT"] = "off"
            self.assertEqual(p.discover_daily(self.db, self.now)["reason"], "disabled")

    def test_redirect_disabled(self):
        self.assertIsNone(p._NoRedirect().redirect_request(None, None, 302, "", {}, "http://localhost/"))
