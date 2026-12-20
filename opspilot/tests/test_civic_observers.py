"""Offline review and consent checks. No real addresses, credentials or network."""
from datetime import date, timedelta
import json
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
        self.assertNotRegex(civic.BODY.lower(), r"[0-9{}@]|bvtech|http|charge|guilt|case|law firm|defendant")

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
