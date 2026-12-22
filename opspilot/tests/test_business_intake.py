"""Offline invitation controls. No network calls, sender or real prospects."""
from datetime import datetime, timedelta, timezone
import json
import os
import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.services import business_intake as b, outreach_guard as guard, prospecting as p, suppression

NOW = datetime(2026, 12, 21, 15, tzinfo=timezone.utc)
DOMAIN = "fixturelaw.com"
ORIGIN = "https://" + DOMAIN
CHANNEL = "vendors@" + DOMAIN
INVITE = ('<p>We invite managed IT providers to contact '
          '<a href="mailto:vendors@fixturelaw.com">vendors@fixturelaw.com</a>.</p>')
HOME = ('<h1>Fixture Law PLLC</h1><p>Locally owned law firm in Austin, TX 78701.</p>'
        '<a href="mailto:info@fixturelaw.com">Office</a><a href="/suppliers">Suppliers</a>')


class Instructions(unittest.TestCase):
    def get(self, text, home=HOME):
        invitation = b.Invitation(NOW)
        pages = {ORIGIN: home, ORIGIN + "/suppliers": text}
        list(invitation.pages(ORIGIN, DOMAIN, pages.get))
        return invitation.result()

    def test_explicit_visible_mailbox_and_service(self):
        for text, service in (
                (INVITE, "managed IT support"),
                ("For Microsoft 365 vendor inquiries, email vendors@fixturelaw.com.", "Microsoft 365"),
                ("We welcome inquiries from structured cabling contractors. "
                 "Please send questions to bids@fixturelaw.com.", "structured cabling"),
                ("Backup and recovery vendors may email suppliers@fixturelaw.com.", "backup and recovery"),
                ("We invite network installation providers to contact sourcing@fixturelaw.com.",
                 "business networking")):
            with self.subTest(text=text):
                result = self.get(text)
                self.assertEqual(result["service"], service)
                self.assertEqual(result["category"], "vendor invitation")
                self.assertEqual(result["url"], ORIGIN + "/suppliers")

    def test_only_unambiguous_future_deadlines_for_requests(self):
        phrase = "We are seeking a Microsoft 365 provider. Email procurement@fixturelaw.com"
        for ends in (" by 2027-01-31.", " until January 31, 2027", " by 01/31/2027"):
            result = self.get(phrase + ends)
            self.assertEqual(result["deadline"], "2027-01-31")
            self.assertEqual(result["category"], "provider request")
        for ends in ("", " before Friday", " by 2026-12-21", " until January 31, 2025",
                     " by 2027-02-30", " by 2027-12-25", " by January 21", " by 1/25/27"):
            self.assertIsNone(self.get(phrase + ends), ends)
        for extra in ("<p>Deadline December 19, 2026</p>", "<p>Due date 10/02/2020</p>",
                      "<p>Archived</p>", "<p>No new vendors</p>"):
            self.assertIsNone(self.get(INVITE + extra), extra)

    def test_unrelated_restricted_ambiguous_or_missing_pages(self):
        for text in ("Managed IT support. Vendor contact vendors@fixturelaw.com.",
                     "We offer managed IT support. Email vendors@fixturelaw.com.",
                     "We welcome vendors. Email vendors@fixturelaw.com. Microsoft 365.",
                     "We do not welcome inquiries from managed IT providers. Email vendors@fixturelaw.com.",
                     "We invite managed IT providers to submit a bid to bids@fixturelaw.com.",
                     "<p>We welcome managed IT vendors.</p><p>Email vendors@fixturelaw.com.</p>",
                     "<footer>" + INVITE + "</footer>", "<blockquote>" + INVITE + "</blockquote>",
                     "<section hidden>" + INVITE + "</section>", '<div style="display:none">' + INVITE + "</div>",
                     INVITE + "Use our online portal.", INVITE + "Registration required.",
                     INVITE + "<a href='/vendor-portal'>More info</a>", INVITE + "Apply online.",
                     INVITE + "RFP 907", INVITE + "Sealed bids only.",
                     INVITE + INVITE.replace("vendors@", "purchasing@"),
                     INVITE.replace("mailto:vendors@", "mailto:person@"),
                     INVITE.replace('fixturelaw.com">', 'fixturelaw.com?cc=copy@other.biz">')):
            self.assertIsNone(self.get(text), text)
        self.assertIsNone(self.get(None, INVITE + HOME))
        self.assertIsNone(self.get(INVITE, HOME + "Use the supplier portal for all quotes."))

    def test_no_personal_general_or_offsite_contacts(self):
        for email in ("info@fixturelaw.com", "office@fixturelaw.com", "operations@fixturelaw.com",
                      "staff@fixturelaw.com", "sam@fixturelaw.com", "vendor+sales@fixturelaw.com",
                      "vendors@othercompany.com", "vendors@fixturelaw.com.other.com",
                      "vendors@fixturelaw.comx", "vendors@outlook.com", "bids@fixturelaw.com"):
            self.assertIsNone(self.get(INVITE.replace(CHANNEL, email)), email)


class Intake(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_PROSPECT": "on"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        self.listing = {"type": "node", "id": 42, "tags": {"name": "Fixture Law PLLC",
            "office": "lawyer", "website": DOMAIN, "addr:city": "Austin", "addr:state": "TX"}}
        self.post = self.enterContext(patch.object(p.OverpassClient, "_post",
                                      return_value={"elements": [self.listing]}))
        self.pages = {ORIGIN: HOME, ORIGIN + "/suppliers": INVITE}
        self.fetch = self.enterContext(patch.object(p, "_FETCH_PAGE",
                                       side_effect=lambda url, **kw: self.pages.get(url, "")))

    def discover(self):
        report = b.automate(self.db, NOW)
        self.assertEqual(report.get("reason"), "review_complete", report)
        return report

    def one(self):
        report = self.discover()
        self.assertEqual(report["qualified"], 1, report)
        return self.db.query(p.CrmContact).one()

    def test_scoped_receipt_and_recheck(self):
        contact = self.one()
        self.assertEqual((contact.status, contact.email), ("prospect", CHANNEL))
        self.assertEqual(contact.tags, ["Law Firms", "campaign:bvtech_acq", b.TAG])
        self.assertEqual(b.service(contact), "managed IT support")
        self.assertEqual(b.category(contact), "vendor invitation")
        self.assertTrue(b.eligible(self.db, contact, NOW))
        self.assertFalse(b.eligible(self.db, contact, NOW - timedelta(seconds=1)))
        self.assertFalse(b.eligible(self.db, contact, NOW + timedelta(hours=24)))
        self.assertTrue(b.recheck(self.db, contact, NOW))
        self.assertFalse(b.automate(self.db, NOW + timedelta(minutes=15))["ran"])
        self.post.assert_called_once()
        self.assertEqual(self.fetch.call_count, 4)
        with patch.object(b, "_utc", return_value=NOW):
            status = b.snapshot(self.db)
        self.assertEqual(status["services"], {"managed IT support": 1})
        self.assertEqual(status["pending"], 1)
        self.assertNotIn("fixture", json.dumps(status).lower())
        self.assertNotIn("receipt", json.dumps(status).lower())

    def test_manual_run_and_earlier_review_candidates_unchanged(self):
        outcome = p.run(self.db, p.OverpassClient(), "austin", "law firm")
        self.assertEqual((outcome["review"], outcome["emailable"]), (1, 0))
        contact = self.db.query(p.CrmContact).one()
        self.assertEqual(contact.status, "review")
        self.assertEqual(self.discover()["created"], 0)
        self.assertFalse(b.eligible(self.db, contact, NOW))
        contact.status = "prospect"
        contact.tags = [*contact.tags, b.TAG]
        self.assertFalse(b.eligible(self.db, contact, NOW))

    def test_bad_evidence_cannot_cross_row_or_edit(self):
        contact = self.one()
        for field, altered in (("email", "procurement@fixturelaw.com"), ("company", "Other business"),
                               ("website", "https://other.com"), ("tags", [b.TAG]),
                               ("notes", contact.notes.replace("managed IT support", "Microsoft 365")),
                               ("status", "review"), ("notes", "bad"), ("do_not_contact", True),
                               ("client_id", 1), ("last_touch_at", NOW)):
            before = getattr(contact, field)
            setattr(contact, field, altered)
            self.assertFalse(b.eligible(self.db, contact, NOW), field)
            setattr(contact, field, before)
        copy = p.CrmContact(**{col: getattr(contact, col) for col in
                             ("company", "name", "email", "source", "tags", "market",
                              "website", "address", "notes", "status")})
        self.db.add(copy)
        self.db.commit()
        self.assertFalse(b.eligible(self.db, copy, NOW))

    def test_expiring_first_party_terms_and_disabled_research(self):
        contact = self.one()
        for page in ("", "Vendor inquiries welcome.", INVITE.replace("managed IT", "structured cabling"),
                     INVITE.replace("vendors@", "procurement@"), INVITE + "No solicitation.",
                     INVITE + "Bids only through our portal."):
            self.pages[ORIGIN + "/suppliers"] = page
            self.assertFalse(b.recheck(self.db, contact, NOW), page)
        self.pages[ORIGIN + "/suppliers"] = INVITE
        with patch.dict(os.environ, {"PULSE_PROSPECT": "off"}):
            self.assertFalse(b.eligible(self.db, contact, NOW))
            self.assertFalse(b.recheck(self.db, contact, NOW))

    def test_deadline_stops_before_opening_the_next_local_day(self):
        self.pages[ORIGIN + "/suppliers"] = (
            "We are seeking an IT support provider. Email vendors@fixturelaw.com by 2026-12-22.")
        contact = self.one()
        self.assertTrue(b.eligible(self.db, contact, NOW + timedelta(hours=14)))
        self.assertFalse(b.eligible(self.db, contact, NOW + timedelta(hours=15)))

    def test_uninvited_or_restricted_remain_review_only(self):
        self.pages[ORIGIN + "/suppliers"] = INVITE + "You must register before applying."
        outcome = self.discover()
        self.assertEqual((outcome["held"], outcome["qualified"]), (1, 0))
        self.assertEqual(self.db.query(p.CrmContact).one().status, "review")

    def test_prior_mailbox_domain_and_later_suppression(self):
        state = {"prior": {}, "domains": {guard.domain_key(CHANNEL): True}}
        with patch.object(guard, "_read", return_value=state):
            self.assertEqual(self.discover()["created"], 0)
        self.assertEqual(self.db.query(p.CrmContact).count(), 0)

    def test_late_organization_hold_after_discovery(self):
        contact = self.one()
        suppression.suppress(self.db, "another@fixturelaw.com")
        self.assertFalse(b.recheck(self.db, contact, NOW))

    def test_batch_ceiling_and_duplicate_listing(self):
        rows = []
        for i in range(9):
            domain = f"firm{i}law.com"
            name = f"Firm {i} Law"
            self.pages["https://" + domain] = HOME.replace(DOMAIN, domain).replace("Fixture Law", name)
            self.pages["https://" + domain + "/suppliers"] = INVITE.replace(DOMAIN, domain)
            rows.append(dict(self.listing, id=i, tags=dict(self.listing["tags"], website=domain, name=name)))
        self.post.return_value = {"elements": [*rows, dict(rows[0], id=11)]}
        report = self.discover()
        self.assertEqual(report["qualified"], 9)
        self.assertEqual(report["created"], 9)
        self.assertEqual(report["review"], 0)
        self.assertGreaterEqual(report["skipped_existing"],1)

    def sender(self, now=NOW):
        from unittest.mock import MagicMock
        from app.services import outbound, deliverability, secure_config
        self.enterContext(patch.dict(os.environ, {"PULSE_OUTBOUND": "live",
                                                 "PULSE_OUTBOUND_TARGET": "5"}))
        mailbox = "outreach@sender.example"
        secure_config.upsert_platform(self.db, "m365_mailbox", "Mailbox", "System",
                                      {"mailbox": mailbox})
        guard._save(self.db, {"attempts": [], "mailbox": mailbox, "domains": {},
                              "prior": {guard.fingerprint("known@prior.example"): "prior_contact"},
                              "checked": now.isoformat()})
        outbound.save_config(self.db, sender=mailbox, physical_address="Test Street, Austin, TX 78701",
                             signature_html="OFF", enabled=True)
        self.graph = MagicMock()
        self.graph._get.return_value = {"value": []}
        self.enterContext(patch.object(outbound, "_graph_and_mailbox", return_value=(self.graph, mailbox)))
        self.enterContext(patch.object(outbound, "_watch_replies"))
        self.enterContext(patch.object(outbound, "_weekly_scorecard"))
        self.mx = self.enterContext(patch.object(deliverability, "_MX_FN", return_value=True))
        return outbound

    def test_inquiry_limited_to_one_project_and_campaign(self):
        contact = self.one()
        engine = self.sender()
        self.assertIn(guard.fingerprint(CHANNEL), guard.holds(self.db, NOW))
        self.assertNotIn(guard.fingerprint(CHANNEL), guard.holds(self.db, NOW, allow_invited=True))
        for campaign in ("bvtech_tools", "bvtech_academy", "court_support"):
            self.assertFalse(engine.select_due(self.db, NOW, campaign_key=campaign))
        with self.assertRaises(ValueError):
            engine.render(1, contact, "sender", "physical")
        self.fetch.reset_mock()
        preview = engine.run_daily(self.db, None, NOW, dry_run=True)
        self.assertEqual(preview["eligible"], 1)
        self.fetch.assert_not_called()
        self.mx.assert_not_called()
        self.assertEqual(engine.tick(self.db, NOW)["sent"], 1)
        self.assertEqual(self.fetch.call_count, 2)
        self.graph.send_mail.assert_called_once()
        message = self.graph.send_mail.call_args
        self.assertEqual(message.args[1], [CHANNEL])
        self.assertEqual(message.args[2], "Vendor inquiry about managed IT support")
        plain = message.kwargs["plain_body"]
        for term in ("IT issues", "STOP", "Test Street", "https://bvtech.org/optout/"):
            self.assertIn(term, plain)
        self.assertNotIn("backup recovery check", plain)
        self.assertIn("List-Unsubscribe", message.kwargs["headers"])
        self.assertEqual(contact.status, "contacted")
        self.assertEqual(len(guard._read(self.db)["attempts"]), 1)
        self.assertFalse(engine.tick(self.db, NOW + timedelta(minutes=20))["sent"])
        self.graph.send_mail.assert_called_once()

    def test_no_dispatch_after_a_request_is_removed(self):
        contact = self.one()
        engine = self.sender()
        self.pages[ORIGIN + "/suppliers"] = "Email is no longer monitored."
        result = engine.tick(self.db, NOW)
        self.assertEqual(result["held"], 1)
        self.assertEqual(result["sent"], 0)
        self.db.refresh(contact)
        self.assertEqual(contact.status, "review")
        self.assertFalse(b.eligible(self.db, contact, NOW))
        self.assertEqual(guard._read(self.db)["attempts"], [])
        self.graph.send_mail.assert_not_called()
        self.mx.assert_not_called()

    def test_weekend_only_on_schedule_for_request_or_optin(self):
        when = NOW - timedelta(days=1)
        # The weekend slot rotates away from law to veterinary clinics.
        self.listing["tags"].update(name="Fixture Veterinary", amenity="veterinary")
        self.pages[ORIGIN] = HOME.replace("Fixture Law", "Fixture Veterinary").replace("law firm", "veterinary clinic")
        self.pages[ORIGIN + "/suppliers"] = (
            "We are seeking a structured cabling provider. Email procurement@fixturelaw.com by January 6, 2027.")
        self.assertEqual(b.automate(self.db, when)["qualified"], 1)
        self.db.add_all([
            p.CrmContact(name="Old prospect", status="new", email="reviewed@old.example",
                         score=100, tags=["outreach:approved"]),
            p.CrmContact(name="Subscriber", status="new", email="member@new.example",
                         score=10, tags=["email:opt_in"])])
        self.db.commit()
        engine = self.sender(when)
        self.assertFalse(engine.during_business_hours(when))
        self.assertTrue(engine.during_business_hours(when, scheduled=True))
        self.assertFalse(engine.during_business_hours(when.replace(hour=14), scheduled=True))
        self.assertFalse(engine.during_business_hours(when.replace(day=21, hour=0), scheduled=True))
        self.assertEqual(engine.run_daily(self.db, self.graph.send_mail, when)["reason"], "outside_send_window")
        self.assertEqual(engine.tick(self.db, when)["sent"], 1)
        self.assertEqual(self.graph.send_mail.call_args.args[2], "Question about your structured cabling request")
        self.assertEqual(engine.tick(self.db, when + timedelta(minutes=20))["sent"], 1)
        self.assertEqual(engine.tick(self.db, when + timedelta(minutes=40))["sent"], 0)
        self.assertEqual([call.args[1] for call in self.graph.send_mail.call_args_list],
                         [["procurement@fixturelaw.com"], ["member@new.example"]])

    def test_explicit_switches_never_overridden(self):
        self.one()
        engine = self.sender()
        with patch.dict(os.environ, {"PULSE_OUTBOUND": "off"}):
            self.assertEqual(engine.tick(self.db, NOW)["reason"], "off")
        engine.save_config(self.db, enabled=False)
        self.assertEqual(engine.tick(self.db, NOW)["reason"], "off")
        engine.save_config(self.db, enabled=True, campaigns={engine.CAMPAIGN: False})
        self.assertEqual(engine.tick(self.db, NOW)["sent"], 0)
        engine.save_config(self.db, campaigns={engine.CAMPAIGN: True}, target=0)
        self.assertEqual(engine.tick(self.db, NOW)["sent"], 0)
        self.mx.assert_not_called()
        self.graph.send_mail.assert_not_called()

    def test_late_opt_out_wins_over_recheck(self):
        self.one()
        engine = self.sender()
        def decline(_):
            suppression.suppress(self.db, "other@fixturelaw.com")
            return True
        self.mx.side_effect = decline
        self.assertEqual(engine.tick(self.db, NOW)["sent"], 0)
        self.assertEqual(guard._read(self.db)["attempts"], [])
        self.graph.send_mail.assert_not_called()

    def test_pause_during_mx_check(self):
        self.one()
        engine = self.sender()
        def pause(_):
            engine.save_config(self.db, enabled=False)
            return True
        self.mx.side_effect = pause
        self.assertEqual(engine.tick(self.db, NOW)["sent"], 0)
        self.assertEqual(guard._read(self.db)["attempts"], [])
        self.graph.send_mail.assert_not_called()

    def test_alias_optout_after_reservation(self):
        self.one()
        engine = self.sender()
        save = guard._save
        def decline(db, state):
            save(db, state)
            suppression.suppress(db, "other@fixturelaw.com")
        with patch.object(guard, "_save", side_effect=decline):
            result = engine.tick(self.db, NOW)
        self.assertEqual((result["sent"], result["held"]), (0, 1))
        self.assertEqual(len(guard._read(self.db)["attempts"]), 1)
        self.graph.send_mail.assert_not_called()


class RegionalSearch(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, {"PULSE_PROSPECT": "on"}))
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("offline")))
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = self.enterContext(Session(engine, autoflush=False, expire_on_commit=False))
        # December Central time is UTC-6. 08:00 is the first Houston window.
        self.start = NOW.replace(hour=14)
        self.transport = p.OverpassClient._post
        self.post = self.enterContext(patch.object(p.OverpassClient, "_post",
                                      return_value={"elements": []}))

    def test_one_provider_transition_after_exhausted_timeout_only(self):
        from app.services import secure_config
        start=self.start
        instant=start.astimezone(b._CENTRAL).isoformat()
        def seed(reason):
            secure_config.upsert_platform(self.db,p._PROVIDER,"Search","Growth",{
                "window_day":start.date().isoformat(),"window_index":0,"attempt":2,
                "window_started":instant,"last_result":{"directory_detail":reason,
                "reason":"directory_unavailable","started_at":instant}})
        seed("http_403")
        self.assertFalse(b.automate(self.db,start+timedelta(minutes=20))["ran"])
        seed("timeout")
        self.assertFalse(b.automate(self.db,start+timedelta(minutes=14))["ran"])
        self.assertTrue(b.automate(self.db,start+timedelta(minutes=16))["ran"])
        self.assertFalse(b.automate(self.db,start+timedelta(minutes=37))["ran"])
        self.assertEqual(self.post.call_count,1)
        self.assertEqual(p.OverpassClient.ENDPOINT, "https://overpass.private.coffee/api/interpreter")
        self.assertEqual(b.snapshot(self.db)["last_result"]["directory_source"],"Private.coffee")

    def test_regional_tiles_and_indexed_site_keys(self):
        coordinates = set()
        for day in range(7):
            start = self.start+timedelta(days=day)
            report = b.automate(self.db, start)
            query = self.post.call_args.args[0]
            self.assertNotIn("around:", query)
            self.assertNotIn("~", query)
            self.assertIn('node.listings["website"];', query)
            self.assertIn('way.listings["contact:website"];', query)
            self.assertIn('way.listings["url"];', query)
            self.assertTrue(query.endswith("out tags 80;"))
            box = query.split('["name"](', 1)[1].split(')', 1)[0]
            south, west, north, east = map(float, box.split(","))
            self.assertAlmostEqual(north-south, .076)
            self.assertAlmostEqual(east-west, .088)
            coordinates.add(box)
            second = b.automate(self.db, start+timedelta(hours=3))
            self.assertNotEqual(report["directory"]["tile"], second["directory"]["tile"])
        self.assertEqual(len(coordinates),7)
        self.assertEqual(self.post.call_count,14)

    def test_directory_failure_receipts_are_sanitized(self):
        from urllib.error import URLError, HTTPError
        private = "private@fixturelaw.com"
        cases = [(URLError(TimeoutError(private)), "timeout"), (OSError(private), "network"),
                 (b'{"remark":"Query timed out", "elements":[]}', "timeout"),
                 (b'{"remark":"out of memory", "elements":[]}', "partial"),
                 (b'{"elements":[', "partial"),
                 (HTTPError("https://example.com", 504, private, {}, None), "http_504"),
                 (HTTPError("https://example.com", 429, private, {}, None), "http_429")]
        with patch.object(p.OverpassClient, "_post", self.transport), patch.object(p.urlrequest, "urlopen") as send:
            for day, (failure, detail) in enumerate(cases):
                start = self.start+timedelta(days=day)
                response = send.return_value.__enter__.return_value
                send.side_effect = failure if isinstance(failure, Exception) else None
                response.read.return_value = failure
                result = b.automate(self.db, start)
                self.assertEqual(result["directory_detail"],detail)
                self.assertNotIn(private, json.dumps(result))
                self.assertFalse(b.automate(self.db, start+timedelta(minutes=19))["ran"])
                send.side_effect = None
                response.read.return_value = b'{"elements":[]}'
                retry = b.automate(self.db, start+timedelta(minutes=20))
                if detail == "http_429":
                    self.assertEqual(result["reason"],"directory_declined")
                    self.assertFalse(retry["ran"])
                    self.assertFalse(b.automate(self.db, start+timedelta(hours=2))["ran"])
                    continue
                self.assertEqual(retry["reason"],"review_complete")
                self.assertEqual(retry["directory"]["tile"],result["directory"]["tile"])
                with patch.object(b, "_utc", return_value=start):
                    receipt = b.snapshot(self.db)["today"][0]
                self.assertEqual(receipt["previous_directory_detail"],detail)
        self.assertEqual(send.call_count, 2*len(cases)-1)

    def test_local_schedule_and_city_mapping(self):
        from collections import Counter
        zones = set()
        for offset in range(30):
            midnight = (self.start + timedelta(days=offset)).date()
            rows = p.daily_windows(midnight)
            self.assertEqual(Counter(row["region"] for row in rows),
                             {"houston": 7, "austin": 3, "san_antonio": 2})
            self.assertEqual([row["hour"]*60+row["minute"] for row in rows],
                             list(range(480, 976, 45)))
            keys = {row["market"] for row in rows}
            self.assertTrue({"houston", "sugar_land", "richmond", "austin", "san_antonio"} <= keys)
            zones.update(keys)
        self.assertEqual(zones, set(p.AUTOMATIC_MARKETS))
        self.assertFalse(zones & {"dallas", "fort_worth", "arlington", "denton", "dallas_plano"})
        self.assertTrue(all(p.in_service_area(p.MARKETS[k]["name"]) for k in zones))
        self.assertFalse(p.in_service_area("Dallas"))

    def test_windows_nonoverlap_no_replay_disabled_and_day_rollover(self):
        start = self.start
        self.assertFalse(b.automate(self.db, start-timedelta(minutes=1))["ran"])
        for slot in range(12):
            now = start + timedelta(minutes=slot*45)
            report = b.automate(self.db, now)
            self.assertTrue(report["ran"])
            self.assertEqual(report["market"], p.daily_windows(start.date())[slot]["market"])
            self.assertFalse(b.automate(self.db, now+timedelta(minutes=25))["ran"])
        late = start + timedelta(hours=12)
        self.assertFalse(b.automate(self.db, late)["ran"])
        self.assertEqual(self.post.call_count, 12)
        with patch.object(b, "_utc", return_value=late):
            board = b.snapshot(self.db)
        self.assertEqual(len(board["today"]),12)
        self.assertEqual(len(board["coverage"]),len(p.AUTOMATIC_MARKETS))
        self.assertTrue(all(record["directory"]["raw_listings"] == 0 for record in board["today"]))
        next_day = late+timedelta(days=1)
        self.assertTrue(b.automate(self.db, next_day)["ran"])
        self.assertEqual(self.post.call_count,13)
        with patch.object(b, "_utc", return_value=next_day):
            self.assertEqual(len(b.snapshot(self.db)["today"]),1)

    def test_one_directory_retry_and_honor_decline(self):
        self.post.side_effect = [p.DirectoryUnavailable(), p.DirectoryUnavailable(),
                                 p.DirectoryDeclined(), {"elements":[]}]
        def run(delta):
            return b.automate(self.db, self.start+timedelta(minutes=delta))
        self.assertEqual(run(0)["reason"],"directory_unavailable")
        self.assertFalse(run(19)["ran"])
        self.assertEqual(run(20)["reason"],"directory_unavailable")
        self.assertFalse(run(40)["ran"])
        self.assertEqual(run(45)["reason"],"directory_declined")
        self.assertFalse(run(270)["ran"])
        self.assertTrue(run(1440)["ran"])
        self.assertEqual(self.post.call_count,4)

    def test_short_name_and_suburban_location_verified_at_source(self):
        main = "https://fixturelaw.com"
        home = ('<h1>Fixture PLLC</h1> Locally owned law firm in Sugar Land, TX 77478.'
                '<a href="/business/contracting-opportunities/">Procurement</a>')
        supplier = main + "/business/contracting-opportunities/"
        page = "We welcome inquiries from low-voltage cabling subcontractors. Contact our estimating team at estimating@fixturelaw.com."
        pages = {main:home, supplier:page}
        tags = {"name":"Fixture PLLC", "office":"lawyer", "addr:city":"Sugar Land",
                "addr:state":"TX", "website":main}
        self.post.return_value = {"elements":[
            {"type":"node", "id":66, "tags":tags},
            {"type":"node", "id":67, "tags":dict(tags, name="Other Law", **{"addr:city":"Dallas"})}]}
        with patch.object(p, "_FETCH_PAGE", side_effect=lambda url,**kw: pages.get(url, "")) as fetch:
            report = b.automate(self.db, self.start)
        self.assertEqual(report["qualified"], 1,report)
        self.assertEqual(report["screening"], {"explicit_invitation":1})
        self.assertEqual(report["created_by_market"], {"sugar_land":1})
        self.assertEqual(report["rejected"]["outside_market"],1)
        self.assertEqual(fetch.call_count,2)
        row = self.db.query(p.CrmContact).one()
        self.assertEqual(row.market,"sugar_land")
        self.assertEqual(row.email,"estimating@fixturelaw.com")
        self.assertTrue(b.eligible(self.db,row,self.start))
        with patch.object(b,"_utc",return_value=self.start):
            self.assertNotIn("fixture",json.dumps(b.snapshot(self.db)).lower())

    def test_canonical_websites_revalidate_crawl_policy(self):
        import time
        apex = "https://firmdemo.com"
        www = "https://www.firmdemo.com/"
        for wrong in ("https://other.com/", "http://www.firmdemo.com/", "https://www.firmdemo.com/admin",
                      "https://www.firmdemo.com/?id=5", "https://firmdemo.com@localhost/"):
            self.assertFalse(p._canonical_target("firmdemo.com","/",wrong))
        for robots, expected in [("User-agent: *\nDisallow: /",""), ("User-agent: *\nAllow: /","Welcome")]:
            sequence = [(404,""),(301,www),(200,robots),(200,"Welcome")]
            with patch.object(p,"_get_public",side_effect=sequence) as get:
                pages = p.PublicPages(deadline=time.monotonic()+10, canonical=True)
                self.assertEqual(pages(apex),expected)
                self.assertEqual(get.call_count,4 if expected else 3)
                self.assertEqual(get.call_args_list[2].args[:2],("www.firmdemo.com","/robots.txt"))

    def test_query_disallow_never_loosens_other_robots_rules(self):
        import time
        robots = "User-agent: *\nDisallow: /*?*\nDisallow: /staff*"
        with patch.object(p, "_get_public", side_effect=[(200, robots), (200, "Allowed")]) as get:
            fetch = p.PublicPages(deadline=time.monotonic()+8, canonical=True)
            self.assertFalse(fetch("https://firmdemo.com/search?q=email"))
            self.assertFalse(fetch("https://firmdemo.com/staff-list"))
            self.assertEqual(fetch("https://firmdemo.com/"), "Allowed")
            self.assertEqual(get.call_count, 2)
