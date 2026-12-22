"""Offline review and consent checks. No real addresses, credentials or network."""
from datetime import date, datetime, timedelta, timezone
import json
import os
from types import SimpleNamespace as NS
import sys
import unittest
from unittest.mock import MagicMock, patch

from app import services
from app.services import civic_observers as civic
from app.services import outbound_campaigns as registry


def permission(**changes):
    return dict({
        "organization": "Example Civic League",
        "email": "office@example.org",
        "source_url": "https://www.example.org/contact",
        "consent_date": "2026-01-01",
        "consent_ref": "ref-174",
        "scope": "public_trial_observation",
        "public_channel_verified": True,
        "independent_organization": True,
        "opted_in": True,
    }, **changes)


class ObserverReview(unittest.TestCase):
    def setUp(self):
        self.db = MagicMock()
        self.stored = NS(enabled=True, config={})
        self.blocked = set()
        def save(db, provider, label, category, config):
            self.assertEqual(provider, "civic_observers")
            self.assertEqual(set(config), {"private_directory"})
            self.stored.config = {"private_directory": "enc::" + config["private_directory"]}
        self.vault = NS(get_platform=lambda db, provider: self.stored,
                        upsert_platform=save, get_secret=lambda cfg, key: cfg[key][5:])
        self.suppression = NS(is_suppressed=lambda db, email: email in self.blocked)
        self.prior, self.domains = {}, set()
        self.guard = NS(domain_holds=lambda db: self.domains, fingerprint=lambda x: "hash:" + x,
                        _read=lambda db: {"prior": self.prior})
        self.enterContext(patch.object(civic, "_serialize"))
        self.enterContext(patch.object(services, "outreach_guard", self.guard, create=True))
        self.enterContext(patch.object(services, "secure_config", self.vault, create=True))
        self.enterContext(patch.object(services, "suppression", self.suppression, create=True))
        self.enterContext(patch.dict(sys.modules, {"app.models": NS(IntegrationConnection=MagicMock())}))
        self.db.query.return_value.filter.return_value.order_by.return_value.with_for_update.return_value.first.return_value = self.stored

    def test_no_sales(self):
        c = registry.CAMPAIGNS["court_support"]
        self.assertNotIn(c.key, registry.BUSINESS_CAMPAIGN_KEYS)
        self.assertFalse(c.enabled_default or c.weight or c.opener_system or c.opener_facts)
        self.assertFalse(registry.FAITH_QUERIES or registry.FAITH_SELECTORS)
        self.assertIn("church", registry.FAITH_TAG_SET)
        self.assertEqual(c.sequence, [{"subject": civic.SUBJECT, "body": civic.BODY}])

    def test_copy(self):
        self.assertIn("public trial", civic.BODY)
        self.assertIn("take no part", civic.BODY)
        self.assertIn("do not contact jurors, parties, witnesses, the court", civic.BODY)
        self.assertIn("reply STOP", civic.BODY)
        self.assertIn("April 26, 2027", civic.SUBJECT)
        self.assertIn("subject to confirmation", civic.BODY)
        self.assertIn("Guadalupe County", civic.SUBJECT)
        guide = "https://jordanpolasek.com/observe/"
        self.assertEqual(civic.BODY.count(guide), 1)
        self.assertIn("8:30 a.m. Central", civic.BODY)
        self.assertNotRegex(civic.BODY.replace(guide, "").lower(), r"[{}@]|bvtech|http|charge|guilt|case|law firm|defendant")

    def test_default_is_empty(self):
        self.assertEqual(civic.review_directory(self.db)["organizations"], [])

    def test_owner_review_add_revoke(self):
        view = civic.add_permission(self.db, permission())
        self.assertTrue(view["review_only"])
        self.assertEqual(view["status"], "ready")
        self.assertEqual(view["organizations"][0]["consent_ref"], "ref-174")
        self.assertEqual(civic.revoke_permission(self.db, "Office@Example.org")["organizations"], [])

    def test_duplicate(self):
        civic.add_permission(self.db, permission())
        for data in (permission(email="OFFICE@example.org"), permission(email="contact@example.org")):
            with self.assertRaises(civic.DirectoryError):
                civic.add_permission(self.db, data)

    def test_duplicate_domain_or_organization_with_new_receipt(self):
        civic.add_permission(self.db, permission())
        for data in (permission(email="contact@example.org", consent_ref="ref-175",
                                organization="Other Civic Group"),
                     permission(email="contact@chapter.example.org", consent_ref="ref-177",
                                source_url="https://chapter.example.org/contact",
                                organization="Example Chapter League"),
                     permission(email="office@other.org", consent_ref="ref-176",
                                source_url="https://other.org/contact",
                                organization="EXAMPLE  civic league")):
            with self.assertRaises(civic.DirectoryError):
                civic.add_permission(self.db, data)

    def test_history_applies_on_add_and_review_but_not_withdrawal(self):
        self.domains.add("hash:example.org")
        with self.assertRaises(civic.DirectoryError):
            civic.add_permission(self.db, permission())
        self.domains.clear()
        civic.add_permission(self.db, permission())
        self.prior["hash:info@example.org"] = "prior_contact"
        self.assertEqual(civic.review_directory(self.db)["excluded_count"], 1)
        self.guard._read = MagicMock(side_effect=RuntimeError())
        self.assertEqual(civic.review_directory(self.db)["status"], "unavailable")
        civic.revoke_permission(self.db, "office@example.org")
        self.assertEqual(civic.review_directory(self.db)["excluded_count"], 0)

    def test_ineligible_addresses(self):
        for email in ("person@example.org", "contact+tag@example.org", "info@courts.gov",
                      "office@other.org", "hello@gmail.com", "office@localhost",
                      "office@example.org\nContact"):
            with self.subTest(email=email), self.assertRaises(civic.DirectoryError):
                civic.add_permission(self.db, permission(email=email))

    def test_bad_evidence(self):
        for changes in (
            {"scope": "marketing"}, {"opted_in": False}, {"opted_in": "true"},
            {"public_channel_verified": False}, {"independent_organization": False},
            {"consent_ref": "case-123"}, {"consent_date": "invalid"},
            {"consent_date": (date.today()+timedelta(days=1)).isoformat()},
            {"organization": "Example Person"}, {"organization": "Public District Court"},
            {"organization": "Sheriff Community Association"},
            {"email": "office@district.courts.gov", "source_url": "https://district.courts.gov/"},
            {"email": "office@sub.gmail.com", "source_url": "https://sub.gmail.com/"},
            {"email": "contact@bvtech.org", "source_url": "https://bvtech.org/"},
            {"private_notes": "never retained"}, {"membership": "never retained"},
        ):
            with self.subTest(changes=changes), self.assertRaises(civic.DirectoryError):
                civic.add_permission(self.db, permission(**changes))
        self.assertFalse(self.stored.config)

    def test_bad_sources(self):
        for url in ("http://example.org/contact", "https://news.example.org/",
                    "https://example.org/?query=someone", "https://example.org/docket/",
                    "https://example.org@other.org/", "javascript:invalid"):
            with self.assertRaises(civic.DirectoryError):
                civic.add_permission(self.db, permission(source_url=url))

    def test_suppressed_and_revocable(self):
        civic.add_permission(self.db, permission())
        self.blocked.add("office@example.org")
        self.assertEqual(civic.review_directory(self.db)["organizations"], [])
        civic.revoke_permission(self.db, "office@example.org")
        with self.assertRaises(civic.DirectoryError):
            civic.add_permission(self.db, permission())

    def test_conflicting_consent_hidden(self):
        self.stored.config = {civic.FIELD: "enc::"+json.dumps([permission(),permission(opted_in=False)])}
        self.assertEqual(civic.review_directory(self.db)["excluded_count"], 2)
        self.assertEqual(civic.revoke_permission(self.db, "office@example.org")["excluded_count"], 0)

    def test_no_exposure_on_storage_error(self):
        for content in ("[]", "enc::bad", "enc::{}"):
            self.stored.config = {civic.FIELD: content}
            self.assertEqual(civic.review_directory(self.db)["status"], "unavailable")
            with self.assertRaises(ValueError):
                civic.add_permission(self.db, permission())
            self.assertEqual(self.stored.config[civic.FIELD], content)

    def test_suppression_error(self):
        civic.add_permission(self.db, permission())
        self.suppression.is_suppressed = MagicMock(side_effect=RuntimeError())
        result = civic.review_directory(self.db)
        self.assertEqual(result["status"], "unavailable")
        self.assertEqual(result["organizations"], [])


class ProgramDiscovery(unittest.TestCase):
    invitation = ("<h1>San Antonio Court Watch</h1><p>Our independent monitors "
                  "accept requests for court observation. Office: offsite@example.org.</p>")

    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_OBSERVER_DISCOVERY": "on"}))
        self.enterContext(patch.object(civic, "_serialize"))
        self.db = MagicMock()
        self.conn = NS(enabled=True, config={})
        self.now = datetime(2026, 12, 21, 15, tzinfo=timezone.utc)

        def config(db, provider):
            return self.conn if provider == "civic_program_review" else None

        def save(db, provider, name, category, cfg):
            self.assertEqual(provider, "civic_program_review")
            self.assertNotIn("private_directory", cfg)
            self.conn.config = dict(cfg, private_snapshot="enc::" + cfg["private_snapshot"])
        self.enterContext(patch.object(services, "secure_config",
                                       NS(get_platform=config, upsert_platform=save,
                                          get_secret=lambda cfg, key: cfg[key][5:]), create=True))

    def test_intake_requires_scope_neutrality_and_request(self):
        self.assertEqual(civic._classify(self.invitation), ("intake_review", []))
        for text in ("Independent Court Watch in Seguin. Become a volunteer.",
                     "Our neutral Texas court watchers accept volunteers.",
                     "San Antonio independent observers do not accept requests for court observation.",
                     "Central Texas independent trial monitoring request form for immigration matters only.",
                     "Austin independent court watch. Request a court observer.",
                     "New Braunfels court watch. Request a court observer.",
                     "Central Texas independent volunteers. <script>request a court observer</script>"):
            self.assertNotEqual(civic._classify(text)[0], "intake_review", text)
        self.assertEqual(civic._classify("<p>Bad Gateway</p>")[0], "unavailable")

    def test_directory_links_one_hop_deduped_no_people_or_sales(self):
        links = [
            "https://myprogram.org/court-watch", "https://www.myprogram.org/intake",
            "https://myprogram.org/u/example", "https://myprogram.org/?private=1",
            "https://user:pass@myprogram.org/", "https://localhost/", "http://untrusted.org/",
            "https://courts.gov/", "https://127.0.0.1/", "https://police.org/",
            "https://user.linkedin.com/", "https://other.org/contact/author",
        ]
        directory = "".join(f'<a href="{link}">Seguin Court Watch</a>' for link in links)
        visited = []

        def fetch(url, **_):
            visited.append(url)
            if url in civic._DIRECTORIES:
                return directory
            if url == links[0]:
                return self.invitation + '<a href="https://third.org/">Seguin Court Watch</a>'
            return "Independent Court Watch. Volunteer today."

        result = civic.discover_daily(self.db, self.now, fetch=fetch)
        self.assertEqual(result["matched"], 1)
        self.assertEqual(visited, [*civic._DIRECTORIES, *civic._PROGRAMS, links[0]])
        self.assertNotIn("@", str(self.conn.config))
        self.assertNotIn("invitation", str(self.conn.config))
        self.db.add.assert_not_called()
        view = civic.review_directory(self.db)
        self.assertEqual(view["organizations"], [])
        self.assertEqual(view["discovery"]["matched"], 1)
        self.assertEqual(view["discovery"]["sources"][-1]["source_url"], links[0])

    def test_directory_program_card_is_evidence_only(self):
        html = ('<p>Seguin Court Watch. Independent trial monitoring request form</p>'
                '<a href="https://court-watch.org/program/">Website</a>')
        status, links = civic._classify(html, directory=True)
        self.assertEqual(status, "local_listing")
        self.assertEqual(links, ["https://court-watch.org/program/"])

    def test_disabled_local_time_retry_reservation_and_failure_visibility(self):
        first = next(iter(civic._DIRECTORIES))

        def fetch(url, **_):
            if url == first:
                raise OSError("502 with sensitive detail")
            return "Court Watch • Volunteer"
        crawler = MagicMock(side_effect=fetch)
        for now in (self.now - timedelta(minutes=1),
                    datetime(2026, 7, 1, 13, 59, tzinfo=timezone.utc)):
            self.assertFalse(civic.discover_daily(self.db, now, fetch=crawler)["ran"])
        with patch.dict(os.environ, {"PULSE_OBSERVER_DISCOVERY": "off"}):
            self.assertFalse(civic.discover_daily(self.db, self.now, fetch=crawler)["ran"])
        crawler.assert_not_called()
        first_result = civic.discover_daily(self.db, self.now, fetch=crawler)
        self.assertEqual((first_result["reason"], first_result["failed"]), ("partial", 1))
        self.assertTrue(civic.discovery_status(self.db)["retry_at"])
        self.assertNotIn("sensitive", str(self.conn.config))
        self.assertFalse(civic.discover_daily(self.db, self.now + timedelta(minutes=29),
                                              fetch=crawler)["ran"])
        crawler.reset_mock()
        retry = civic.discover_daily(self.db, self.now + timedelta(minutes=30), fetch=crawler)
        self.assertEqual(retry["failed"], 1)
        self.assertIsNone(civic.discovery_status(self.db)["retry_at"])
        self.assertEqual(crawler.call_count, 1)
        self.assertEqual(crawler.call_args[0][0], first)
        self.assertFalse(civic.discover_daily(self.db, self.now + timedelta(hours=1),
                                              fetch=crawler)["ran"])
        crawler.side_effect = lambda url, **kw: "Court Watch • Volunteer"
        tomorrow = civic.discover_daily(self.db, self.now + timedelta(days=1), fetch=crawler)
        self.assertEqual(tomorrow["reason"], "complete")
        self.assertEqual(tomorrow["failed"], 0)
