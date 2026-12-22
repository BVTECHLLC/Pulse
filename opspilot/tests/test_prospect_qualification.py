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
        with patch.object(p, "CrmContact", Contact), patch.object(p, "_history", return_value=(set(), set())):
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
        with patch.object(p, "_reserve_day", side_effect=[0, None]) as reserve, patch.object(p, "_finish_day"), \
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

    def test_official_pages_rank_business_routes_and_explain_fit(self):
        source = self.details["website"]
        pages = {
            source: ('Fixture Law, client portal. <a href="mailto:info@fixturelaw.com">Office</a>'
                     '<a href="https://other.example/contact">External</a>'
                     '<a href="/contact-us/">Contact</a><a href="/vendors">Vendors</a>'
                     '<a href="/staff">Staff</a>'),
            source + "/contact-us/": "Locally owned law firm.",
            source + "/vendors": ('Vendor inquiries <a href="mailto:procurement@fixturelaw.com">Email</a>'),
        }
        self.fetch.side_effect = pages.__getitem__
        self.assertEqual(self.review()["created"], 1)
        self.assertEqual(self.fetch.call_count, 3)
        row = self.db.add.call_args.args[0]
        self.assertEqual(row.email, "procurement@fixturelaw.com")
        notes = json.loads(row.notes)
        self.assertEqual(notes["workflows"]["Online portal"], source)
        self.assertEqual(notes["listing_url"], "https://www.openstreetmap.org/node/8")
        self.assertEqual(notes["size_url"], source + "/contact-us/")
        self.assertEqual(notes["mailbox_url"], source + "/vendors")
        self.assertEqual(row.status, "review")
        for exclusion in ("No solicitation", "Please do not send unsolicited proposals",
                          "We have 90 employees", "Find a location"):
            pages[source + "/vendors"] = exclusion
            self.assertEqual(self.review()["created"], 0, exclusion)

    def test_identity_and_visibility(self):
        self.details["website"] = "https://unrelatedfirm.com"
        self.fetch.return_value = ('Family-owned law firm. <a href="mailto:office@unrelatedfirm.com">Office</a>')
        self.assertEqual(self.review()["created"], 0)
        for attr in ("hidden", 'aria-hidden="true"', 'style="display: none"'):
            self.assertIsNone(p._published_role(f'<a {attr} href="mailto:info@fixturelaw.com">x</a>',
                                                "fixturelaw.com"))
        self.assertIsNone(p._published_role('<a href="mailto:info@fixturelaw.com?subject=Appointment">x</a>',
                                            "fixturelaw.com"))
        self.assertIsNone(p._published_role('<section hidden><a href="mailto:info@fixturelaw.com">x</a>'
                                            '</section>', "fixturelaw.com"))
        self.assertEqual(p._company_key("Smith & Jones, P.L.L.C."), p._company_key("Smith and Jones PLLC"))

    def test_directory_selectors_and_location_evidence(self):
        client = p.OverpassClient(sectors=("law firm", "dental office"))
        tags = {"name": "Fixture Dental", "office": "dentist", "website": "fixtureintake.com"}
        records = [{"type": "node", "id": n, "tags": dict(tags, **extra)} for n, extra in enumerate(
            [{}, {"addr:state": "CA"}, {"brand": "chain"}, {"access": "private"}])]
        with patch.object(client, "_post", return_value={"elements": records}) as fetch:
            results = client.text_search("law firm", 30, -97, 20000)
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["sector"], "dental office")
        request = fetch.call_args.args[0]
        self.assertIn('["office"="lawyer"]', request)
        self.assertIn('["amenity"="dentist"]', request)
        self.assertIn("contact:website", request)
        contact = 'Locally owned Fixture Dental. <a href="mailto:office@fixtureintake.com">Office</a>'
        details = client.place_details("osm/node/0")
        self.assertEqual(p._review(results[0], details, "austin", "dental office", lambda _: contact),
                         "outside_market")
        result = p._review(results[0], details, "austin", "dental office",
                           lambda _: "Austin, TX 78701 " + contact)
        self.assertEqual(result["address"], "Austin, TX 78701")

    def test_public_pages_honor_robots_and_public_resolution(self):
        import time
        from dns import resolver
        with patch.object(p, "_get_public", return_value=(200, "User-agent: *\nDisallow: /contact*")) as get:
            fetch = p.PublicPages(deadline=time.monotonic() + 5)
            for url in ("https://fixturelaw.com/contact-us", "https://fixturelaw.com/contact",
                        "https://127.0.0.1/foo", "http://fixturelaw.com/", "https://fixturelaw.com/?x=1",
                        "https://fixturelaw.com@foo.com/x", "https://fixturelaw.com:443/"):
                self.assertEqual(fetch(url), "", url)
            self.assertEqual(get.call_count, 1)
        for status in (301, 403, 429, 503):
            with patch.object(p, "_get_public", return_value=(status, "")) as get:
                fetch = p.PublicPages(deadline=time.monotonic() + 5)
                self.assertEqual(fetch("https://fixturelaw.com/"), "")
                self.assertEqual(fetch("https://fixturelaw.com/about"), "")
                self.assertEqual(get.call_count, 1)
        with patch.object(p, "_get_public", side_effect=[(404, ""), (200, "OK")]) as get:
            fetch = p.PublicPages(deadline=time.monotonic() + 5, allow_education=True)
            self.assertEqual(fetch("https://fixture.edu/contact"), "OK")
            self.assertEqual(fetch("https://fixture.edu/contact"), "")
            self.assertEqual(get.call_count, 2)
        answers = Mock()
        answers.addresses.return_value = ["8.8.8.8", "10.0.0.1"]
        with patch.object(resolver, "resolve_name", return_value=answers):
            self.assertFalse(p._host_is_public("fixturelaw.com"))

    def test_local_review_rotation_excludes_outside_markets(self):
        seen = {m: set() for m in p.AUTOMATIC_MARKETS}
        for cycle in range(300):
            market, sectors, _ = p._rotation(cycle)
            seen[market].update(sectors)
        for covered in seen.values():
            self.assertEqual(covered, set(p.OSM_SELECTORS) - {"credit union"})

    def test_tls_uses_only_checked_ip_and_never_follows_a_redirect(self):
        import io
        import time
        from unittest.mock import MagicMock
        for status, expected in ((200, "hello"), (302, "")):
            with patch.object(p, "_public_address", return_value="192.0.2.10"), \
                    patch.object(p.socket, "create_connection") as connect, \
                    patch.object(p.ssl, "create_default_context") as context:
                tls = MagicMock()
                context.return_value.wrap_socket.return_value.__enter__.return_value = tls
                tls.makefile.return_value = io.BytesIO((
                    f"HTTP/1.1 {status} Status\r\nContent-Type: text/html\r\n"
                    "Connection: close\r\nContent-Length: 5\r\nLocation: https://other.example/\r\n\r\nhello"
                ).encode())
                result = p._get_public("fixturelaw.com", "/contact", time.monotonic() + 5, 5)
                self.assertEqual(result, (status, expected))
                self.assertEqual(connect.call_count, 1)
                self.assertEqual(connect.call_args.args[0], ("192.0.2.10", 443))
                self.assertEqual(context.return_value.wrap_socket.call_args.kwargs["server_hostname"],
                                 "fixturelaw.com")
                self.assertIn(b"Host: fixturelaw.com", tls.sendall.call_args.args[0])


class DiscoveryStorage(unittest.TestCase):
    def setUp(self):
        from sqlalchemy import create_engine
        from sqlalchemy.orm import Session
        from app.core.db import Base
        db = create_engine("sqlite://")
        Base.metadata.create_all(db)
        self.db = Session(db, autoflush=False, expire_on_commit=False)
        self.addCleanup(db.dispose)
        self.addCleanup(self.db.close)
        self.env = patch.dict(os.environ, {"PULSE_PROSPECT": "on"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.now = datetime(2026, 12, 20, 15, tzinfo=timezone.utc)
        self.listing = {"type": "node", "id": 29, "tags": {"name": "Fixture Law PLLC",
            "office": "lawyer", "website": "fixturelaw.com", "addr:city": "Austin", "addr:state": "TX"}}
        self.page = '<a href="mailto:office@fixturelaw.com">Contact</a> Locally owned law firm.'

    def test_transient_retry_once_and_persist_aggregate_receipt(self):
        from datetime import timedelta
        from app.services import secure_config
        with patch.object(p.OverpassClient, "_post", side_effect=[
                p.DirectoryUnavailable(), {"elements": [self.listing]}]) as post, \
                patch.object(p, "_FETCH_PAGE", return_value=self.page):
            first = p.discover_daily(self.db, self.now)
            self.assertEqual(first["reason"], "directory_unavailable")
            self.assertFalse(p.discover_daily(self.db, self.now + timedelta(minutes=89))["ran"])
            second = p.discover_daily(self.db, self.now + timedelta(minutes=91))
            self.assertEqual((second["review"], second["emailable"]), (1, 0))
            self.assertFalse(p.discover_daily(self.db, self.now + timedelta(hours=4))["ran"])
            self.assertEqual(post.call_args_list[0], post.call_args_list[1])
        record = secure_config.get_platform(self.db, "prospect_review").config
        self.assertEqual(record["last_result"]["attempt"], 2)
        self.assertEqual(record["last_result"]["review"], 1)
        self.assertNotIn("fixture", json.dumps(record).lower())
        self.assertIsNone(record["retry_after"])
        self.assertEqual(self.db.query(p.CrmContact).one().status, "review")

    def test_suppression_prevents_alias_and_prior_outlook_block(self):
        from app.services import suppression, outreach_guard
        with patch.object(p.OverpassClient, "_post", return_value={"elements": [self.listing]}), \
                patch.object(p, "_FETCH_PAGE", return_value=self.page):
            with patch.object(outreach_guard, "holds", return_value={
                    outreach_guard.fingerprint("office@fixturelaw.com")}):
                report = p.run(self.db, p.OverpassClient(), "austin", "law firm")
                self.assertEqual(report["rejected"]["prior_contact_or_suppressed"], 1)
            suppression.suppress(self.db, "different@fixturelaw.com")
            result = p.discover_daily(self.db, self.now)
        self.assertEqual(result["review"], 0)
        self.assertEqual(self.db.query(p.CrmContact).count(), 0)
