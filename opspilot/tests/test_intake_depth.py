"""First-party discovery and revalidation with local fixtures only."""
from datetime import datetime, timezone
import json
import os
import time
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.services import business_intake as b, prospecting as p, suppression


NOW = datetime(2026, 12, 21, 14, tzinfo=timezone.utc)
HOST = "samplebuilderco.com"
SITE = "https://" + HOST
ADDRESS = "vendors@" + HOST
REQUEST = "If your company provides structured data cabling, please email us at " + ADDRESS + "."
HOME = ('<header>Sample Builders LLC. Locally owned construction company in Houston, TX 77002.</header>'
        '<nav><a href="/about-us">About us</a><a href="/contact/">Contact us</a>'
        '<a href="/company/partners">Business partners</a><a href="/procurement">Purchasing</a></nav>')
SITES = {
    SITE: HOME,
    SITE + "/procurement": '<a href="/work-with-us/for-subcontractors/">Trade partners</a>',
    SITE + "/work-with-us/for-subcontractors/": '<a href="opportunities">Vendor network</a>',
    SITE + "/work-with-us/for-subcontractors/opportunities": "<p>" + REQUEST + "</p>",
    SITE + "/contact/": "General contact page.",
    SITE + "/about-us": "Company history.",
    SITE + "/company/partners": "Our clients and partners.",
}


class Discovery(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))

    def trace(self, sites, *, origin=SITE):
        invitation = b.Invitation(NOW)
        read = []

        def fetch(url):
            read.append(url)
            return sites.get(url, "")

        list(invitation.pages(origin, HOST, fetch))
        return invitation, read

    def test_nested_procurement_beats_contact_about_and_partners(self):
        run, read = self.trace(SITES)
        self.assertEqual(read[:4], list(SITES)[:4])
        self.assertEqual(len(read), 6)
        self.assertEqual(run.result()["service"], "structured cabling")
        self.assertEqual(run.result()["url"], read[3])
        self.assertEqual(run.stats, {"pages_read": 6, "procurement_pages": 3,
                                     "nested_pages": 2, "links_discovered": 6, "invitations": 1})
        self.assertNotIn(HOST, json.dumps(run.stats))

    def test_repeated_nav_footer_and_fragment_do_not_multiply_requests(self):
        links = ('<footer><a href="/vendors#top">Vendors</a>'
                 '<a href="/vendors">More</a></footer>')
        run, read = self.trace({SITE:links, SITE + "/vendors": links + "<p>" + REQUEST + "</p>"})
        self.assertEqual(read, [SITE, SITE + "/vendors"])
        self.assertEqual(run.stats["invitations"], 1)

    def test_only_published_static_first_party_pages_and_no_actions(self):
        bad = ("../suppliers", "//otherdomain.com/vendors", "http://" + HOST + "/vendors",
               "https://" + HOST + "@otherdomain.com/vendor", "https://" + HOST + ":443/vendor",
               "https://news." + HOST + "/vendors", "https://[invalid/vendors", "/admin%2Fvendors",
               "/vendor?id=1", "/vendors/../supplier", "/wp-admin/vendor", "/logout", "/staff",
               "/account/partners", "/register", "/contact.zip", "/forms", "/vendor-login",
               "mailto:staff@" + HOST, "javascript:void(0)", "/news/contractors", "/vendors.pdf")
        for href in bad:
            with self.subTest(href=href):
                site = '<a href="' + href + '">Procurement</a>'
                run, read = self.trace({SITE: site})
                self.assertIsNone(run.result())
                self.assertEqual(read, [SITE])
        for rel in ('nofollow', 'ugc sponsored', 'SPONSORED'):
            run, read = self.trace({SITE: f'<a rel="{rel}" href="/purchasing">Vendors</a>'})
            self.assertEqual(read, [SITE])
        for origin in ("http://" + HOST, "https://otherdomain.com", SITE + "/apply"):
            self.assertEqual(self.trace({}, origin=origin)[1], [])

    def test_limits_and_meta_restrictions_cannot_be_used_to_ignore_conflicts(self):
        paths = ["procurement", "suppliers", "vendor-relations", "subcontractors",
                 "vendor-network", "trade-partners", "contractors"]
        root = "".join(f'<a href="/{path}">Vendor</a>' for path in paths)
        run, read = self.trace({SITE:root, **{SITE + "/" + path:REQUEST for path in paths}})
        self.assertEqual(len(read), b._MAX_PAGES)
        self.assertEqual(run.reason(), "search_limit")
        self.assertIsNone(run.result())
        for control in ['<meta name="robots" content="nofollow, noindex">',
                        '<meta name="BVTech-Pulse" content="none">',
                        '<base href="https://different.net/">']:
            run, read = self.trace({SITE:control + root + "<p>" + REQUEST + "</p>"})
            self.assertIsNone(run.result())
            self.assertEqual(read, [SITE])

    def test_closed_expired_missing_ambiguous_and_disallowed_paths(self):
        home = '<a href="/vendors">Vendor</a>'
        vendors = "<p>" + REQUEST + '</p><a href="/vendor-information">Learn more</a>'
        for extra in ("", "Formal proposals only.", "New applications are paused.",
                      "Visit the supplier registration page.", "No further inquiries.",
                      "No solicitation.", "By invitation only.", "Deadline January 4, 2026.",
                      REQUEST.replace("vendors@", "procurement@")):
            with self.subTest(extra=extra):
                run, read = self.trace({SITE:home, SITE+"/vendors":vendors, SITE+"/vendor-information":extra})
                self.assertIsNone(run.result())
                self.assertNotIn("invitations", run.stats)
        crawler = p.PublicPages(deadline=time.monotonic()+12, canonical=True)
        replies = [(200, "User-agent: *\nDisallow: /vendors"), (200, "<p>" + REQUEST + "</p>" + home)]
        run = b.Invitation(NOW)
        with patch.object(p, "_get_public", side_effect=replies) as wire:
            list(run.pages(SITE, HOST, crawler))
            self.assertEqual(wire.call_count, 2)
        self.assertEqual(crawler.stats["disallowed"], 1)
        self.assertEqual(run.stats["incomplete_sites"], 1)
        self.assertIsNone(run.result())

    def test_a_partial_walk_cannot_authorize_an_early_hit(self):
        root = f'<p>{REQUEST}</p><a href="/vendor-onboarding">More information</a>'
        pages = {SITE: root, SITE + "/vendor-onboarding": "Enrollment is closed."}
        invitation = b.Invitation(NOW)
        iterator = invitation.pages(SITE, HOST, pages.get)
        next(iterator)
        next(iterator)
        self.assertTrue(invitation.found)
        self.assertIsNone(invitation.result())
        list(iterator)
        self.assertTrue(invitation.complete)
        self.assertEqual(invitation.reason(), "restricted_terms")
        self.assertIsNone(invitation.result())
        read = self.trace({SITE: HOME})[1]
        self.assertEqual(read, [SITE, SITE + "/procurement"])

    def test_specific_service_role_and_instruction_must_be_in_one_visible_block(self):
        for phrase in ("To become a managed IT provider, please contact " + ADDRESS + ".",
                       "For inquiries about becoming a network installation partner, email " + ADDRESS + ".",
                       "Structured cabling contractors interested in joining our vendor network, email " + ADDRESS,
                       "We welcome inquiries from vendors providing Microsoft 365. Contact " + ADDRESS,
                       "Prospective outsourced IT support vendors may email " + ADDRESS):
            with self.subTest(phrase=phrase):
                run, _ = self.trace({SITE:phrase})
                self.assertEqual(run.result()["email"], ADDRESS)
        for bad in ("Our company provides network services. Email " + ADDRESS,
                    "Looking for vendors. Please email " + ADDRESS,
                    "We provide vendors with IT support. Email " + ADDRESS,
                    "<footer>" + REQUEST + "</footer>",
                    "<form>" + REQUEST + "</form>",
                    REQUEST.replace("vendors@", "info@"),
                    REQUEST.replace("vendors@", "alex@"),
                    REQUEST.replace("vendors@", "estimates@"),
                    REQUEST.replace("vendors@", "vendor+list@"),
                    REQUEST.replace(HOST, "anothercompany.com"),
                    REQUEST.replace("please", "</p><p>please"),
                    REQUEST.replace(ADDRESS, f'<a rel="nofollow" href="mailto:{ADDRESS}">{ADDRESS}</a>'),
                    REQUEST.replace(ADDRESS, f'<a href="mailto:{ADDRESS}?bcc=copy@other.com">{ADDRESS}</a>')):
            with self.subTest(bad=bad):
                self.assertIsNone(self.trace({SITE:bad})[0].result())

    def test_nested_invitation_must_remain_identical_and_still_allowed_before_delivery(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_PROSPECT": "on"}))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        sites = dict(SITES)
        directory = {"elements":[{"type":"node","id":32,"tags":{
            "name":"Sample Builders LLC", "website":SITE,
            "office":"construction_company", "addr:city":"Houston", "addr:state":"TX"}}]}
        self.enterContext(patch.object(p.OverpassClient, "_post", return_value=directory))
        self.enterContext(patch.object(p, "_FETCH_PAGE", side_effect=lambda url, **kw: sites.get(url, "")))
        report = b.automate(db, NOW)
        self.assertEqual(report["qualified"], 1, report)
        contact = db.query(p.CrmContact).one()
        self.assertTrue(b.recheck(db, contact, NOW))
        sites[SITE + "/procurement"] = "Closed."
        self.assertFalse(b.recheck(db, contact, NOW))
        sites.update(SITES)
        suppression.suppress(db, "other@" + HOST)
        self.assertFalse(b.recheck(db, contact, NOW))
