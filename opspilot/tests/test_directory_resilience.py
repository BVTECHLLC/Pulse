"""Offline, synthetic tests of directory loads and independent contractor pages."""
from datetime import datetime, timedelta, timezone
import gzip
import json
import os
import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.services import business_intake, prospecting as p, secure_config, trade_sources as trade

START = datetime(2026, 12, 21, 14, tzinfo=timezone.utc)


class Offline(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_PROSPECT": "on", "PULSE_TRADE_SOURCES": "on"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))


class Directory(Offline):
    def setUp(self):
        super().setUp()
        self.post = self.enterContext(patch.object(p.urlrequest, "urlopen"))
        self.reply = self.post.return_value.__enter__.return_value
        self.reply.status = 200
        self.reply.getheader.side_effect = {}.get

    def test_gzip_decoding_with_limits_and_compact_delayed_lookup(self):
        self.reply.read.return_value = b'{"remark":"runtime error: out of memory", "elements":[{}]}'
        first = business_intake.automate(self.db, START)
        self.assertEqual(first["directory_diagnostic"], "query_memory")
        self.assertNotIn("found", first)
        self.assertFalse(business_intake.automate(self.db, START + timedelta(minutes=19))["ran"])
        self.reply.getheader.side_effect = {"Content-Encoding": "gzip"}.get
        self.reply.read.return_value = gzip.compress(b'{"elements":[]}')
        retry = business_intake.automate(self.db, START + timedelta(minutes=20))
        self.assertEqual((retry["found"], retry["directory"]["gzip"]), (0, 1))
        self.assertEqual(retry["directory"]["compact_retry"], 1)
        latest = business_intake.snapshot(self.db)["last_result"]
        self.assertEqual(latest["previous_directory_diagnostic"], "query_memory")
        self.assertEqual(self.post.call_count, 2)
        original, compact = [p.parse.parse_qs(x.args[0].data.decode())["data"][0]
                             for x in self.post.call_args_list]
        self.assertIn("[maxsize:134217728]", original)
        self.assertIn("node.listings", original)
        self.assertNotIn("node.listings", compact)
        self.assertEqual(original.split("->")[0], compact.split(";out tags")[0])
        self.assertTrue(compact.endswith("out tags 80;"))

    def test_safe_diagnostics_reject_partial_documents(self):
        private = "do-not-store@fixture.example"
        cases = [
            (b"", "", "empty_body"),
            (gzip.compress(b"x" * 1_000_001), "gzip", "decoded_limit"),
            (b"x" * 1_000_001, "", "wire_limit"),
            (gzip.compress(b'{"elements":[]}')[:-3], "gzip", "incomplete_gzip"),
            (b"invalid", "gzip", "invalid_gzip"),
            (b'{"elements":[]}', "br", "unexpected_encoding"),
            (b'{"elements":[', "", "incomplete_json"),
            (b'{"not-valid"}', "", "invalid_json"),
            (b'{}', "", "missing_elements"),
            (json.dumps({"elements": [{}] * 81}).encode(), "", "unexpected_row_count"),
            (json.dumps({"elements": [], "error": private}).encode(), "", "provider_remark")]
        for body, encoding, why in cases:
            with self.subTest(why=why):
                client = p.OverpassClient()
                with self.assertRaises(p.DirectoryUnavailable) as raised:
                    client._decode(body, encoding)
                self.assertEqual(client.directory_diagnostic, why)
                self.assertNotIn(private, str(raised.exception))
                self.assertNotIn(private, json.dumps(vars(client)))

    def test_html_rate_limits_and_refusals_never_retry(self):
        for day, body in enumerate([b"<!DOCTYPE html><p>Access denied</p>",
                                    b'{"remark":"Rate limit exceeded","elements":[]}',
                                    b'{"remark":"parse error","elements":[]}']):
            start = START + timedelta(days=day)
            self.reply.read.return_value = body
            result = business_intake.automate(self.db, start)
            self.assertEqual(result["reason"], "directory_declined")
            self.assertFalse(business_intake.automate(self.db, start + timedelta(hours=2))["ran"])
        self.assertEqual(self.post.call_count, 3)
        self.post.side_effect = HTTPError("https://example.org", 403, "denied", {}, None)
        later = START + timedelta(days=3)
        self.assertEqual(business_intake.automate(self.db, later)["reason"], "directory_declined")
        self.assertFalse(business_intake.automate(self.db, later + timedelta(minutes=30))["ran"])

    def test_malformed_rows_do_not_block_valid_listings(self):
        item = {"id": 4, "type": "node", "tags": {"name": "Texas Fixture Law", "website": "fixturelaw.com"}}
        self.reply.read.return_value = json.dumps({"elements": [
            None, [], {"id": 8, "type": "way", "tags": {"name": []}}, item]}).encode()
        client = p.OverpassClient()
        self.assertEqual(len(client.text_search("law firm", 30, -94, 1000)), 1)
        self.assertEqual(client.stats["invalid_listing"], 3)
        self.reply.getheader.side_effect = {"Content-Length": "50000"}.get
        with self.assertRaises(p.DirectoryUnavailable):
            client._post("fixed query")
        self.assertEqual(client.directory_diagnostic, "short_body")

    def test_education_canonicalization_stays_scoped_to_approved_research(self):
        url = "https://fixture.edu"
        self.assertFalse(p._canonical_target("fixture.edu", "/", "https://another.edu/"))
        for rule, result in [("Disallow: /", ""), ("Allow: /", "OK")]:
            with patch.object(p, "_get_public", side_effect=[
                    (404, ""), (301, "https://www.fixture.edu/"),
                    (200, "User-agent: *\n" + rule), (200, "OK")]) as get:
                self.assertFalse(p.PublicPages(deadline=time.monotonic()+10, canonical=True)(url))
                get.assert_not_called()
                page = p.PublicPages(deadline=time.monotonic()+10, canonical=True, allow_education=True)
                self.assertEqual(page(url), result)
                self.assertEqual(get.call_args_list[2].args[:2], ("www.fixture.edu", "/robots.txt"))


class TradePrograms(Offline):
    @staticmethod
    def fixture(url, **kwargs):
        if "capital-site" in url:
            return "<p>Capital Site Construction subcontractor application</p>"
        if "fryar" in url:
            return ("<p>Fryar Contracting subcontractors. Send us an email with your trade. "
                    "Low Voltage. private@fixture.example</p>")
        return ""

    def test_read_only_fresh_receipt_and_weekly_bound(self):
        with patch.object(p.OverpassClient, "_post", side_effect=AssertionError("no directory")):
            self.assertEqual(trade.snapshot(self.db, START)["status"], "pending")
            result = trade.run(self.db, START, fetch=self.fixture)
            self.assertEqual((result["checked"], result["available"], result["failed"]), (3, 2, 1))
            self.assertFalse(trade.run(self.db, START + timedelta(minutes=21), fetch=self.fixture)["ran"])
            snap = trade.snapshot(self.db, START)
            self.assertEqual({s["region"] for s in snap["sources"] if s["checked_at"]}, set(p.REGIONS))
            self.assertEqual(snap["sources"][1]["scope"], "Low voltage")
            self.assertEqual(snap["sources"][0]["scope"], "")
            self.assertEqual(snap["status"], "partial")
            self.assertNotIn("private@", json.dumps(snap))
            self.assertNotIn("private@", json.dumps(secure_config.get_platform(self.db, trade.PROVIDER).config))
            later = trade.snapshot(self.db, START + timedelta(days=7))
            self.assertEqual(later["expired"], 3)
            self.assertEqual(later["available"], 0)
            self.assertEqual(later["sources"][1]["scope"], "")
            self.assertEqual(self.db.query(p.CrmContact).count(), 0)

    def test_unique_sources_and_independent_schedule(self):
        origins = [p._domain_of(row[2]) for row in trade.SOURCES]
        self.assertNotIn(None, origins)
        self.assertEqual(len(set(origins)), len(origins))
        calls = []
        def track(url, **kwargs):
            calls.append(url)
            return self.fixture(url)
        for slot in range(12):
            trade.run(self.db, START+timedelta(minutes=45*slot), fetch=track)
        self.assertEqual(len(calls), len(trade.SOURCES))
        self.assertEqual(len(set(calls)), len(calls))
        self.assertFalse(trade.run(self.db, START+timedelta(days=6), fetch=track)["ran"])
        self.assertTrue(trade.run(self.db, START+timedelta(days=7), fetch=track)["ran"])

    def test_closed_unknown_hidden_and_generic_pages_stay_unconfirmed(self):
        for value in ("Application form", "Capital Site", "Capital Site subcontractors",
                      "Capital Site subcontractors, registration closed",
                      "Other firm subcontractor application",
                      "<section hidden>Capital Site vendor application</section>Company",
                      "<script>Capital Site vendor application</script>Company"):
            self.assertEqual(trade._inspect(trade.SOURCES[0], lambda *a, **k: value), ("unconfirmed", ""))

    def test_no_off_hour_or_disabled_checks_and_superseded_result(self):
        self.assertFalse(trade.run(self.db, START-timedelta(minutes=1), fetch=self.fixture)["ran"])
        with patch.dict(os.environ, {"PULSE_PROSPECT": "off"}):
            self.assertFalse(trade.run(self.db, START, fetch=self.fixture)["ran"])
        with patch.object(trade, "_off", side_effect=[False, True]):
            self.assertEqual(trade.run(self.db, START, fetch=self.fixture)["reason"], "superseded")
        self.assertEqual(trade.snapshot(self.db, START)["checked"], 0)

    def test_owner_pause_prevents_verification(self):
        platform = secure_config.upsert_platform(self.db, p._PROVIDER, "Search", "Growth", {})
        platform.enabled = False
        self.db.commit()
        self.assertFalse(trade.run(self.db, START, fetch=self.fixture)["ran"])
        self.assertEqual(trade.snapshot(self.db, START)["status"], "disabled")
