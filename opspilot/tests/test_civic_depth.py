"""Offline checks for bounded multi-page institutional research. No live contacts."""
from collections import Counter
from datetime import datetime, timedelta, timezone
import json
import os
import time
from unittest import TestCase
from unittest.mock import MagicMock, patch
from urllib.parse import urlsplit

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.services import (observer_board, observer_research as research, outreach_guard as guard,
                          secure_config, suppression)

NOW = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)
ORG = "Seguin Observer Alliance"
SITE = "https://samplewatch.org/"
ROLE = "intake@samplewatch.org"
ENTRY = (ORG, SITE, "Seguin", research._JUSTICE)
TITLE = f"<title>{ORG}</title>"
INVITATION = (f"{TITLE}<p>We welcome requests for independent trial observers "
              f"in Guadalupe County, Texas. Email {ROLE}.</p>")


def horizon():
    return time.monotonic() + 40


class DirectorySources(TestCase):
    def test_catalog_institutions_and_independent_rotation_hosts(self):
        self.assertGreater(len(research._PROGRAMS), 30)
        self.assertEqual(len(research._PROGRAMS), len({research._domain(p[1]) for p in research._PROGRAMS}))
        for name, source, city, _ in research._PROGRAMS:
            self.assertTrue(research._institution(name), name)
            self.assertEqual(research._clean_url(source), source)
            self.assertIn(city, research._CITIES)
        for i in range(3):
            sites = [research._SOUTH_TEXAS] + [research._cycle(urls, i)[0]
                                                for urls in research._DIRECTORIES.values()]
            self.assertEqual(len(sites), len({research._domain(u) for u in sites}))

    def test_regional_directory_ignores_personal_data_and_other_cities(self):
        page = research._Page("""
            <h2>San Antonio</h2>
            <a href="https://firstministry.org/">First Community Church</a> Private minister, 210 123 4567
            <a href="mailto:private@firstministry.org">Contact</a>
            <a href="https://elsewhere.net/team">Private Pastor Community Church</a>
            <a href="https://x.net/">County Court Services Association</a>
            <h2>Other city</h2>
            <a href="https://othercity.org/">Another Church</a>
            <h2>SEGUIN</h2>
            <a href="http://centralministry.org">Central Assembly of God</a>
            <a href="https://www.facebook.com/other">Community Christian Church</a>
            <a href="https://[">Malformed Church</a>
            <a href="https://127.0.0.1/">Local Church</a>
        """)
        partners = list(research._partners(page, research._SOUTH_TEXAS, research._MINISTRY))
        self.assertEqual(partners, [
            ("First Community Church", "https://firstministry.org/", "San Antonio", research._MINISTRY),
            ("Central Assembly of God", "https://centralministry.org/", "Seguin", research._MINISTRY),
        ])
        # An arbitrary site cannot label every link using its own headings.
        self.assertEqual(list(research._partners(page, SITE, research._MINISTRY)), [])

    def test_map_keeps_each_area_bounded_and_rejects_partial_data(self):
        with patch.object(research.httpx, "stream") as stream:
            result = stream.return_value.__enter__.return_value
            result.status_code = 200
            result.headers = {}
            result.iter_raw.return_value = [json.dumps({"elements": [{}]*300}).encode()]
            self.assertEqual(len(research._request_osm(research._areas(2), horizon())), 248)
            query = stream.call_args.kwargs["data"]["data"]
            self.assertEqual(query.count("->.local;"), 4)
            for limit in (120, 56, 40, 32):
                self.assertIn(f"out tags {limit};", query)
            self.assertNotIn("[~", query)
            self.assertNotIn("email", query)
            result.iter_raw.return_value = [b'{"elements":[{}],"remark":"partial response"}']
            with self.assertRaises(ValueError):
                research._request_osm(research._areas(2), horizon())
            self.assertEqual(stream.call_count, 2)

    def test_map_error_does_not_destroy_other_results_or_prior_waiting_sites(self):
        source = "https://outsidechurch.org/"
        old = [{"organization":"San Antonio Community Church", "source_url":source,
                "city":"San Antonio", "status":"unavailable", "category":research._MINISTRY}]
        def fixture(url, **_):
            if url == research._SOUTH_TEXAS:
                return f'<h2>Seguin</h2><a href="{SITE}">{ORG}</a>{INVITATION}'
            raise ValueError("private text")
        with patch.object(research, "_request_osm", side_effect=TimeoutError("private text")):
            rows, feeds = research._candidates(fixture, old, 0, horizon())
        self.assertEqual(len(feeds), 5)
        self.assertFalse(feeds[0]["ok"])
        self.assertEqual(feeds[1]["found"], 1)
        self.assertIn(SITE, [r[1] for r in rows])
        self.assertIn(source, [r[1] for r in rows])
        self.assertNotIn("private text", str(feeds))
        self.assertNotIn(ROLE, str(rows))


class DepthAndEvidence(TestCase):
    def test_prioritizes_intake_several_hops_deep(self):
        content = {
            SITE: '<a href="/contact">Contact</a><a href="/programs">Programs</a>',
            SITE+"programs": '<a href="/programs/justice">Justice</a>',
            SITE+"programs/justice": '<a href="/programs/justice/court-watch">Court watch</a>',
            SITE+"programs/justice/court-watch": INVITATION,
        }
        checked = []
        def fetch(url, **_):
            checked.append(url)
            return content[url]
        stats = Counter()
        with patch.object(research.deliverability, "is_sendable", return_value=(True, "")):
            row = research._inspect(ENTRY, fetch, NOW, horizon(), stats=stats)
        self.assertEqual(row["email"], ROLE)
        self.assertEqual(checked, list(content))
        self.assertEqual(stats, {"deeper_pages":2, "pages_reviewed":4})

    def test_no_request_assembled_across_pages_or_restrictions(self):
        links = '<a href="/court-watch/">Court watch</a>'
        closed = f"{TITLE}<p>We are not currently accepting requests.</p>{links}"
        for first, second, hits in (
            (closed, INVITATION, 1),
            (INVITATION.split(" Email")[0] + "</p>" + links, f"{TITLE}<p>Email {ROLE}</p>", 2),
            (links, INVITATION.replace("independent", "supportive"), 2),
            (links, INVITATION.replace("Guadalupe", "Travis"), 2),
            (links, INVITATION.replace("intake@", "privateperson@"), 2)
        ):
            with self.subTest(first=first, second=second):
                fetch = MagicMock(side_effect=[first,second])
                with patch.object(research.deliverability, "is_sendable") as mx:
                    row = research._inspect(ENTRY, fetch, NOW, horizon())
                self.assertEqual(row["status"], "no_intake")
                self.assertNotIn("email", row)
                self.assertEqual(fetch.call_count, hits)
                mx.assert_not_called()

    def test_explicit_request_with_failed_routing_stays_held(self):
        with patch.object(research.deliverability, "is_sendable", side_effect=TimeoutError("private")):
            row = research._inspect(ENTRY, MagicMock(return_value=INVITATION), NOW, horizon())
        self.assertEqual(row["status"], "held")
        self.assertNotIn("email", row)
        self.assertNotIn("private", str(row))

    def test_cycles_leave_no_external_profile_or_private_urls_and_stop(self):
        checked = []
        def fetch(url, **_):
            checked.append(url)
            return "".join(f'<a href="{path}">Trial observers</a>' for path in (
                "/programs", "/programs/", "/about", "/community", "/contact", "/ministry",
                "/serve", "/court-watch", "/justice", "/intake", "/courthouse", "/staff",
                "/programs/../justice", "/contact?q=name", "/court-watch#staff", "https://[",
                "https://badsite.org/justice", "https://self@samplewatch.org/programs",
                "https://192.168.1.9/justice", "https://chapter.samplewatch.org/justice"))
        self.assertNotIn("email", research._inspect(ENTRY, fetch, NOW, horizon()))
        self.assertEqual(len(checked), 5)
        self.assertEqual(len({u.rstrip("/") for u in checked}), len(checked))
        self.assertTrue(all(urlsplit(u).netloc == "samplewatch.org" and
                            u.rsplit("/", 1)[-1] not in ("staff","courthouse") and
                            not any(x in u for x in ("?", "#", "..")) for u in checked))
        fetch = MagicMock()
        self.assertEqual(research._inspect(ENTRY, fetch, NOW, 0)["status"], "unavailable")
        fetch.assert_not_called()


class DailyEvidence(TestCase):
    def test_preflight_holds_and_live_board_diagnostics(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_OBSERVER_RESEARCH":"on",
                                                  "PULSE_OBSERVER_DISCOVERY":"on"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        self.enterContext(patch.object(guard, "_now", return_value=NOW))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        db = self.enterContext(Session(engine, expire_on_commit=False, autoflush=False))
        suppression.suppress(db, "info@chapter.stxmn.org", "unsubscribe")
        suppression.suppress(db, "contact@fbcsa.org", "unsubscribe")
        self.enterContext(patch.object(research, "_request_osm", return_value=[{"tags":{
            "name":ORG, "website":SITE, "addr:city":"Seguin", "office":"ngo"}}]))
        cloud = self.enterContext(patch.object(research.prospecting, "PublicPages"))
        fetch = cloud.return_value
        fetch.stats = Counter(read=5, canonical_check=1, private=400)
        fetch.side_effect = lambda url, **_: (
            '<a href="/programs">Programs</a>' if url == SITE else
            '<a href="/court-watch">Court Watch</a>' if url == SITE+"programs" else
            '<p>Community work.</p>')
        result = research.discover_daily(db, NOW)
        cloud.assert_called_once()
        self.assertTrue(cloud.call_args.kwargs["canonical"])
        self.assertTrue(cloud.call_args.kwargs["allow_education"])
        calls = [research._domain(c.args[0]) for c in fetch.call_args_list]
        self.assertNotIn("stxmn.org", calls)
        self.assertNotIn("fbcsa.org", calls)
        self.assertLessEqual(result["evaluated"], 36)
        self.assertEqual(result["matched"], 0)
        snap = observer_board.snapshot(db, NOW)
        pages = snap["research"]["pages"]
        self.assertEqual(pages["map_listed"], 1)
        self.assertEqual(pages["map_available"], 1)
        self.assertEqual(pages["excluded"], 1)
        self.assertEqual(pages["feeds_skipped"], 1)
        self.assertEqual(pages["feeds_checked"], 4)
        self.assertEqual(pages["canonical_check"], 1)
        self.assertEqual(pages["deeper_pages"], 1)
        self.assertEqual(pages["explicit_intake"], 0)
        self.assertEqual(pages["new_organizations"], result["discovered"])
        self.assertEqual(pages["sites_reached"] + pages["sites_unavailable"], result["evaluated"])
        self.assertEqual(sum(pages[k] for k in ("checked_metro","checked_county","checked_nearby")),
                         result["evaluated"])
        self.assertNotIn("private", pages)
        self.assertTrue(all(type(v) is int for v in pages.values()))
        self.assertIsNone(secure_config.get_platform(db, "observer_delivery"))
        self.assertFalse(research.discover_daily(db, NOW+timedelta(minutes=3))["ran"])

    def test_two_paths_to_one_hold_count_once_and_never_become_new(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_OBSERVER_RESEARCH":"on",
                                                  "PULSE_OBSERVER_DISCOVERY":"on"}))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        db = self.enterContext(Session(engine, expire_on_commit=False, autoflush=False))
        fetch = MagicMock(return_value="<title>Site</title>")
        suppression.suppress(db, "info@samplewatch.org", "unsubscribe")
        duplicate = (ORG,"https://www.samplewatch.org/justice",ENTRY[2],ENTRY[3])
        samples = [ENTRY, duplicate, (ORG,SITE+"programs",ENTRY[2],ENTRY[3])]
        feeds = [{"source":"map", "ok":False}] + [{"source":"directory","ok":True,"found":1}]*4
        with patch.object(research, "_candidates", return_value=(samples,feeds)):
            research.discover_daily(db,NOW,fetch=fetch)
        fetch.assert_not_called()
        pages = research.snapshot(db,NOW)["pages"]
        self.assertEqual(pages["excluded"], 1)
        self.assertEqual(pages["feeds_skipped"], 0)
        self.assertEqual(pages["map_available"], 0)
        self.assertEqual(pages["sites_reached"], 0)
        self.assertEqual(pages["new_organizations"], 0)
