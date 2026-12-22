"""Synthetic public-program pages, in-memory state, no outbound HTTP, DNS or email."""
from datetime import datetime, timezone, timedelta
import json
import os
from unittest import TestCase
from unittest.mock import MagicMock, patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.models import CrmContact
from app.services import deliverability, observer_board, observer_research as research
from app.services import outreach_guard as guard, secure_config, suppression


NOW = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)
NAME = "Seguin Court Watch Alliance"
SITE = "https://samplewatch.org/"
ADDRESS = "courtwatch@samplewatch.org"
REQUEST = ("We welcome requests for independent trial observers in Guadalupe County, Texas. "
           f"Email {ADDRESS}.")
PAGE = f"<title>{NAME}</title><main><p>{REQUEST}</p></main>"
SEED = (NAME, SITE, "Seguin", "Justice programs")


def osm(**extra):
    return {"tags": {"office":"ngo", "addr:city":"Seguin", "name":NAME, "website":SITE,
                     "contact:email":"person@samplewatch.org", "phone":"PRIVATE", **extra}}


class PublicEvidence(TestCase):
    def test_organizational_inbox_specifically_invited(self):
        for offer in [REQUEST, f"Email {ADDRESS} to request a neutral trial observer in Seguin, TX.",
                      "We accept requests for impartial court observers for public trials "
                      f"throughout Texas. Please email requests to {ADDRESS}.",
                      f"To request a neutral trial observer for Guadalupe County, "
                      f'<a href="mailto:{ADDRESS}">email us</a>.']:
            with self.subTest(offer):
                page = research._Page(PAGE.replace(REQUEST, offer))
                self.assertEqual(research._intake(page, NAME, SITE)[0], ADDRESS)

    def test_reject_ambiguous_unrelated_or_expired_channels(self):
        for content in (
            REQUEST.replace("independent", "partisan"), REQUEST.replace("independent", ""),
            REQUEST.replace("trial", "court"), REQUEST.replace("Guadalupe", "Harris"),
            REQUEST.replace("Texas", "NM"), REQUEST.replace("Texas", "New Mexico"),
            REQUEST.replace(ADDRESS, "jordan@samplewatch.org"),
            REQUEST.replace(ADDRESS, "courtwatch@different.org"),
            REQUEST.replace("welcome", "do not accept"),
            REQUEST.replace("Email", "For other reasons email"),
            REQUEST.replace("Email", "For building maintenance email"),
            REQUEST.replace("in Guadalupe", "in Harris County. For assistance in Guadalupe"),
            REQUEST.replace("Email", "To give a presentation about this work email"),
            REQUEST + " For information about property taxes.",
            f"For refunds email {ADDRESS} to request an independent trial observer in Seguin, TX.",
            REQUEST.replace("Email", "For volunteer recruitment email"),
            REQUEST.replace("Email", "In 2020, email"), REQUEST + " Family court only.",
            REQUEST + " Address questions to info@samplewatch.org",
            REQUEST.replace("Email", "</p><p>Email"), REQUEST.replace("Email", "</p><footer>Email"),
            REQUEST.replace(ADDRESS, f'<a href="mailto:wrong@samplewatch.org">{ADDRESS}</a>'),
            f"Our independent trial observer program serves Seguin, Texas. General inquiries {ADDRESS}",
            f"Ask another organization to request an independent trial observer in Seguin, TX. Email {ADDRESS}",
            f"To request a trial monitor for civil trials only in Seguin, TX, email {ADDRESS}",
        ):
            with self.subTest(content):
                self.assertIsNone(research._intake(research._Page(PAGE.replace(REQUEST, content)), NAME, SITE)[0])
        for html in [PAGE.replace(NAME, "Another Church"), PAGE.replace(NAME, "Blog about " + NAME),
                     PAGE.replace("<p>", "<p hidden>"), PAGE.replace("<p>", "<p style='display:none'>"),
                     PAGE.replace("<p>", "<blockquote>"), PAGE.replace("<p>", "<script>"),
                     PAGE + "<p>We are no longer accepting requests.</p>"]:
            with self.subTest(html):
                self.assertIsNone(research._intake(research._Page(html), NAME, SITE)[0])

    def test_institutions_only_and_no_trust_in_directory_addresses(self):
        valid = list(research._osm_rows([None, {}, {"tags": []}, osm(**{"addr:state": 12}),
                                         osm(), osm(amenity="place_of_worship",
                                                    name="Seguin Community Church")]))
        self.assertEqual(valid[0], SEED)
        self.assertEqual(valid[1][-1], "Community ministry")
        self.assertNotIn("@", str(valid))
        for attributes in ({"name":"Example Person"}, {"name":"Seguin District Court Justice Center"},
                           {"name":"Pastor Someone Community Church"}, {"name":"County Sheriff Foundation"},
                           {"operator:type":"government"}, {"access":"private"}, {"disused":"yes"},
                           {"website":"https://127.0.0.1/"}, {"website":"https://courts.gov/"},
                           {"website":"https://example.com/"}, {"website":"https://outlook.com/"},
                           {"website":"https://www.samplewatch.org:8443/"}, {"website":"https://x@samplewatch.org/"},
                           {"website":"https://samplewatch.org/programs?case=private"},
                           {"website":"https://samplewatch.org/people/leader"},
                           {"addr:city":"Unknown"}, {"addr:state":"NM"}):
            with self.subTest(attributes):
                self.assertFalse(list(research._osm_rows([osm(**attributes)])))

    def test_map_directory_single_bounded_request(self):
        with patch.object(research.httpx, "stream") as stream:
            response = stream.return_value.__enter__.return_value
            response.status_code = 200
            response.headers = {}
            response.iter_raw.return_value = [json.dumps({"elements": [osm()]*125}).encode()]
            deadline = research.time.monotonic() + 45
            self.assertEqual(len(research._request_osm("Seguin", deadline)), 120)
            self.assertEqual(stream.call_args.args, ("POST", "https://overpass.private.coffee/api/interpreter"))
            self.assertFalse(stream.call_args.kwargs["follow_redirects"])
            self.assertFalse(stream.call_args.kwargs["trust_env"])
            self.assertLessEqual(stream.call_args.kwargs["timeout"], 10)
            with self.assertRaises(TimeoutError):
                research._request_osm("Seguin", 0)
            self.assertEqual(stream.call_count, 1)
            response.iter_raw.return_value = [b"X"*850001]
            with self.assertRaises(TimeoutError):
                research._request_osm("Seguin", deadline)
            response.status_code = 302
            with self.assertRaises(ValueError):
                research._request_osm("Seguin", deadline)

    def test_no_follow_external_profile_or_query_links(self):
        root = (f"<h1>{NAME}</h1><a href='/court-watch/'>Observers</a>"
                "<a href='https://different.org/programs'>Outside</a>"
                "<a href='https://127.0.0.1/'>Loopback</a><a href='/contact?name=user'>Contacts</a>"
                "<a href='/people'>Contacts</a><a href='/programs'>Programs</a>")
        fetch = MagicMock(side_effect=[root, PAGE])
        with patch.object(deliverability, "_MX_FN", return_value=True):
            row = research._inspect(SEED, fetch, NOW, research.time.monotonic()+20)
            self.assertEqual(row["status"], "intake")
            self.assertEqual([c.args[0] for c in fetch.call_args_list], [SITE, SITE+"court-watch/"])

    def test_directory_links_only_to_local_organizations(self):
        page = research._Page(f'<a href="{SITE}">{NAME}</a><a href="https://j.org/">Private Person</a>'
                              f'<a href="https://elsewhere.org/">Distant Court Watch</a><p>{REQUEST}</p>')
        rows = list(research._partners(page, "https://directory.org/", "Justice programs"))
        self.assertEqual(rows, [SEED])


class DailyResearch(TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_OBSERVER_DISCOVERY": "on",
                                                   "PULSE_OBSERVER_RESEARCH": "on"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("Offline")))
        self.clock = self.enterContext(patch.object(guard, "_now", return_value=NOW))
        self.mx = self.enterContext(patch.object(deliverability, "_MX_FN", return_value=True))
        self.native_request = research._request_osm
        self.osm = self.enterContext(patch.object(research, "_request_osm",
                                              return_value=[osm(), osm(), osm(website="https://www.samplewatch.org/")]))
        self.engine = create_engine("sqlite://")
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        self.db = self.enterContext(Session(self.engine, autoflush=False, expire_on_commit=False))
        secure_config.upsert_platform(self.db, "m365_mailbox", "Mailbox", "System", {"mailbox": "help@bvtech.org"})
        guard._save(self.db, {"attempts": [], "mailbox": "help@bvtech.org", "domains": {},
                              "prior": {guard.fingerprint("unrelated@example.test"): "prior_contact"},
                              "checked": NOW.isoformat()})
        self.fetch = MagicMock(side_effect=lambda url, **kw: PAGE if url == SITE else
                               f'<a href="{SITE}">{NAME}</a><p>{REQUEST}</p>')

    def run_day(self, now=NOW):
        return research.discover_daily(self.db, now, fetch=self.fetch)

    def test_expansion_of_legacy_coverage_is_once_only_and_skips_known_sites(self):
        self.run_day()
        conn = secure_config.get_platform(self.db, research.PROVIDER)
        old = research._saved(conn)
        old.pop("scheduled_cities")
        old["status"]="partial"
        old["checked_at"]=(NOW-timedelta(hours=2)).isoformat()
        old["retry_at"]=None
        conn.config = {k:v for k,v in conn.config.items() if k!="directory_source"}
        self.db.commit()
        secure_config.upsert_platform(self.db,research.PROVIDER,"Research","System",
            {research._FIELD:json.dumps(old)})
        self.fetch.reset_mock()
        self.assertTrue(self.run_day()["ran"])
        self.assertFalse(self.run_day()["ran"])
        self.assertEqual(self.osm.call_count,2)
        self.assertFalse(any(c.args[0]==SITE for c in self.fetch.call_args_list))
        self.assertEqual(research.snapshot(self.db,NOW)["matched"],1)

    def test_leases_duplicate_domains_encrypted_only_read_and_fresh_recheck(self):
        data = self.run_day()
        self.assertEqual(data["matched"], 1)
        self.assertFalse(self.run_day()["ran"])
        self.osm.assert_called_once()
        self.assertEqual(sum(c.args[0] == SITE for c in self.fetch.call_args_list), 1)
        self.fetch.reset_mock()
        result = research.snapshot(self.db)
        self.fetch.assert_not_called()
        row = next(r for r in result["sources"] if r["status"] == "intake")
        self.assertEqual(row["email"], ADDRESS)
        self.assertEqual((row["lat"], row["lng"]), research._CITIES["Seguin"])
        self.assertTrue(all("email" not in x for x in result["sources"] if x != row))
        self.assertNotIn("PRIVATE", str(result))
        self.assertNotIn("person@", str(result))
        config = secure_config.get_platform(self.db, research.PROVIDER).config
        self.assertTrue(config[research._FIELD].startswith("enc::"))
        self.assertNotIn("samplewatch", str(config))
        self.assertIsNone(secure_config.get_platform(self.db, "observer_delivery"))
        self.assertIsNone(secure_config.get_platform(self.db, "civic_observers"))
        self.assertFalse(self.db.query(CrmContact).count())
        self.assertTrue(research.recheck(self.db, row, NOW, fetch=self.fetch))
        self.fetch.assert_called_once()
        self.assertFalse(research.recheck(self.db, dict(row, source_url="https://untrusted.org/"), NOW,
                                         fetch=self.fetch))
        self.fetch.assert_called_once()
        self.assertFalse(research.recheck(self.db, row, NOW, fetch=lambda *_a, **_k: PAGE.replace("welcome","decline")))
        self.mx.return_value = False
        self.assertFalse(research.recheck(self.db, row, NOW, fetch=self.fetch))
        self.assertFalse(research.recheck(self.db, row, NOW+timedelta(hours=2), fetch=self.fetch))

    def test_alias_stop_and_board_exclusions_take_effect_at_read(self):
        self.run_day()
        row = next(r for r in research.snapshot(self.db)["sources"] if r["status"] == "intake")
        with patch.object(observer_board, "exclusions", return_value={observer_board._org_key(row): {}}):
            self.assertFalse(research.snapshot(self.db)["matched"])
            self.assertFalse(research.recheck(self.db, row, NOW, fetch=self.fetch))
        suppression.suppress(self.db, "info@samplewatch.org", "unsubscribe")
        self.assertNotIn(ADDRESS, json.dumps(research.snapshot(self.db)))
        self.assertFalse(research.recheck(self.db, row, NOW, fetch=self.fetch))

    def test_chapter_optout_stops_parent_institution(self):
        suppression.suppress(self.db, "contact@chapter.samplewatch.org", "unsubscribe")
        self.assertFalse(self.run_day()["matched"])
        self.assertNotIn(ADDRESS, str(research.snapshot(self.db)))

    def test_prior_domain_or_no_mx_yields_no_mailbox(self):
        state = guard._read(self.db)
        state["domains"][guard.domain_key(ADDRESS)] = True
        guard._save(self.db, state)
        self.assertFalse(self.run_day()["matched"])
        state["domains"].clear()
        guard._save(self.db, state)
        self.mx.return_value = None
        self.assertFalse(self.run_day(NOW+timedelta(days=1))["matched"])
        self.assertNotIn(ADDRESS, json.dumps(research.snapshot(self.db, NOW+timedelta(days=1))))

    def test_rotation_retains_institution_but_expires_inbox(self):
        self.run_day()
        self.osm.return_value = []
        self.fetch.side_effect = None
        self.fetch.return_value = "<p>Community work</p>"
        tomorrow = NOW+timedelta(days=1)
        expired = research.snapshot(self.db, tomorrow)
        self.assertNotIn(ADDRESS, str(expired))
        self.assertTrue(expired["expired"])
        self.run_day(tomorrow)
        listing = research.snapshot(self.db, tomorrow)
        self.assertTrue(any(row["organization"] == NAME and row["first_seen"] == NOW.isoformat()
                            for row in listing["sources"]))
        self.assertNotIn(ADDRESS, str(listing))
        self.assertNotEqual(self.osm.call_args_list[0].args[0], self.osm.call_args_list[1].args[0])

    def test_disabled_early_and_source_outage_bounded(self):
        for flag in ("PULSE_OBSERVER_DISCOVERY", "PULSE_OBSERVER_RESEARCH"):
            with patch.dict(os.environ, {flag:"off"}):
                self.assertEqual(self.run_day()["reason"], "disabled")
        self.assertEqual(self.run_day(NOW-timedelta(hours=2))["reason"], "before_window")
        self.osm.assert_not_called()
        self.fetch.assert_not_called()
        self.osm.side_effect = RuntimeError("PRIVATE")
        self.fetch.side_effect = TimeoutError("PRIVATE")
        self.assertEqual(self.run_day()["reason"], "unavailable")
        self.assertFalse(self.run_day(NOW+timedelta(minutes=44))["ran"])
        self.assertTrue(self.run_day(NOW+timedelta(minutes=46))["ran"])
        self.assertFalse(self.run_day(NOW+timedelta(minutes=120))["ran"])
        self.assertEqual(self.osm.call_count, 2)
        self.assertNotIn("PRIVATE", json.dumps(research.snapshot(self.db)))

    def test_daily_corridor_queries_changes_sectors_within_one_request(self):
        for day in range(11):
            areas = research._areas(day)
            self.assertEqual(areas[:2], ("San Antonio", "Seguin"))
            self.assertIn(areas[2],research._COUNTY)
            self.assertIn(areas[3],research._NEARBY)
        self.assertEqual(len({research._areas(i)[3] for i in range(11)}),11)
        with patch.object(research.httpx, "stream") as stream:
            response = stream.return_value.__enter__.return_value
            response.status_code = 200
            response.headers = {}
            response.iter_raw.return_value = [b'{"elements":[]}']
            for day in range(2):
                areas = research._areas(day)
                self.native_request(areas, research.time.monotonic()+35, cycle=day)
                query = stream.call_args.kwargs["data"]["data"]
                self.assertEqual(query.count("out tags"),4)
                self.assertIn("29.569,-97.965",query)
                self.assertEqual("29.424,-98.494" in query,day==0)
            self.assertEqual(stream.call_count,2)

    def test_local_sites_outweigh_neighbors_and_carry_over_safely(self):
        listings = []
        for city, key in (("San Antonio","san"),("Seguin","seg"),("San Marcos","mar")):
            for i in range(30):
                listings.append(osm(name=f"{city} Community Church {i}", website=f"{key}{i}.org",
                                    **{"addr:city":city.lower(),"amenity":"place_of_worship"}))
        self.osm.return_value = listings
        self.run_day()
        data = research.snapshot(self.db)
        self.assertEqual(data["evaluated"],36)
        self.assertEqual(data["scheduled_cities"][:2],["San Antonio","Seguin"])
        self.assertGreater(data["unreviewed"],30)
        self.assertEqual(data["unreviewed"],data["reasons"]["listed"])
        checked = [r["city"] for r in data["sources"] if r["status"]!="listed"]
        self.assertGreater(checked.count("San Antonio"),checked.count("Seguin"))
        self.assertGreater(checked.count("Seguin"),checked.count("San Marcos"))
        waiting = {r["source_url"] for r in data["sources"] if r["status"]=="listed"}
        self.assertFalse(any("email" in r for r in data["sources"] if r["status"]=="listed"))
        self.osm.return_value = []
        self.fetch.reset_mock()
        self.run_day(NOW+timedelta(days=1))
        self.assertTrue(waiting & {c.args[0] for c in self.fetch.call_args_list})

    def test_dnd_skips_crawl_and_cutoff_prohibits_discovery(self):
        with patch.object(observer_board, "exclusions", return_value={
                observer_board._org_key({"source_url":SITE}): {}}):
            self.run_day()
            self.assertNotIn(SITE, [c.args[0] for c in self.fetch.call_args_list])
        self.fetch.reset_mock()
        self.osm.reset_mock()
        self.assertEqual(self.run_day(datetime(2027,4,26,16,tzinfo=timezone.utc))["reason"],"event_closed")
        self.fetch.assert_not_called()
        self.osm.assert_not_called()

    def test_service_scope_and_direct_instructions(self):
        phrases = ["Our team accepts requests for an independent trial observer anywhere in Texas.",
                   "We arrange neutral trial observation in Guadalupe County, Texas. To request an observer,",
                   "Our program offers impartial trial monitoring for public trials across Texas. To make a request,"]
        for phrase in phrases:
            request = phrase + " Please email our intake team at " + ADDRESS + "."
            for test,expected in ((request,ADDRESS),(request.replace("email","call"),None),
                    (request.replace("Texas","Utah"),None),(request.replace("intake team","unrelated group"),None),
                    (request.replace(ADDRESS,"person@samplewatch.org"),None)):
                with self.subTest(test):
                    page = research._Page(PAGE.replace(REQUEST,test))
                    self.assertEqual(research._intake(page,NAME,SITE)[0],expected)
