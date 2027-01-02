"""Daily website release gate. SQLite, mocked generation and repositories, no network."""
import base64
from datetime import date, datetime, timedelta, timezone
import json
import unittest
from unittest.mock import patch
from urllib.parse import unquote_plus

from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from app.core.db import Base
from app.services import (autumn_journal, ai, autopost, cloudflare, content_autopilot as engine, daily_editor as editor,
                          daily_reserve, jp_site, publication_board, publication_week,
                          secure_config, site_daily as daily)

NOW = datetime(2026, 12, 29, 15, 45, tzinfo=timezone.utc)
DAY = NOW.date().isoformat()


FICTIONAL = {"title":"The pattern on the fabric", "paragraphs":[
    "In these practice frames, Autumn is the name on a small paper card. A pattern of squares fills the frame behind the edge of the card. The fabric has a visible white seam down the center.",
    "The second sample shows a pattern in pencil. Lines cross on a sheet of paper. A hand has drawn around the edge of a single square. What would a caption have to say to convey the texture of each surface?"]}


class DailyEditions(unittest.TestCase):
    def setUp(self):
        db = create_engine("sqlite://")
        Base.metadata.create_all(db)
        self.db = Session(db, expire_on_commit=False)
        self.addCleanup(db.dispose)
        self.addCleanup(self.db.close)
        self.enterContext(patch("urllib.request.urlopen", side_effect=AssertionError("network")))
        # site_daily imports urlopen directly. A real live edition must never affect offline replay.
        self.enterContext(patch.object(daily, "urlopen", side_effect=AssertionError("network")))
        self.enterContext(patch.object(autopost, "deliver_all_due", return_value=[]))
        self.enterContext(patch.object(engine, "email_daily_digest"))
        self.enterContext(patch.object(jp_site, "update_kev_ticker"))
        self.enterContext(patch.object(cloudflare, "purge_urls", return_value={}))
        self.enterContext(patch.object(ai, "_providers", return_value=[]))
        secure_config.upsert_platform(self.db, "gitlab", "test", "test", {"token":"test-value"})
        engine.save_config(self.db, enabled=True, channels={key: key in daily.SITES for key in engine.CHANNELS})
        self.files = {"index.html": "".join(f'<figure id="photo-{n}"><img src="/assets/img/{n}.jpg" alt="Fabric pattern {n} with a white seam." width="100" height="200"></figure>' for n in range(3)),
                      autumn_journal.SEED: '<script type="application/ld+json">{"publisher":{"name":"Publisher"},"about":{"name":"Subject"}}</script>',
                      "journal/index.html": "<main>Journal</main>", "journal/feed.xml": "<rss/>",
                      "journal/entries.json": '[{"date":"2026-12-28","title":"Test archive entry","summary":"The test","published":"2026-12-28T12:00:00-06:00"}]',
                      "sitemap.xml": '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://autumnpolasek.com/</loc></url></urlset>'}
        self.writes = []
        self.enterContext(patch.object(jp_site, "_HTTP", side_effect=self.repo))

    def repo(self, method, url, token, payload=None):
        if method == "POST":
            self.writes.append(payload)
            for a in payload["actions"]:
                self.files[a["file_path"]] = a["content"]
            return {"id":"repo-commit"}
        if "repository/files/" in url:
            name = unquote_plus(url.split("files/")[1].partition("?")[0])
            if name not in self.files:
                raise RuntimeError("GitLab 404: File Not Found")
            return {"content":base64.b64encode(self.files[name].encode()), "last_commit_id":"before"}
        return []

    def test_clock_weekend_dst_and_monday_edition(self):
        cfg = engine.get_config(self.db)
        self.enterContext(patch.dict("os.environ", {"PULSE_DISABLE_KEV_TICKER": ""}))
        cfg["channels"]["news"] = True
        for offset in range(400):
            day = NOW.date()+timedelta(days=offset)
            slots = [daily.channel(key, day, cfg) for key in daily.CHANNELS]
            self.assertEqual(set(slots), {"bvtech", "news", "jp", "txplants", "autumn"})
            for ch, minute in (("bvtech", 0), ("news", 30)):
                local = jp_site.biz_now(daily.scheduled_at(ch, day, cfg))
                self.assertEqual((local.date(), local.hour, local.minute), (day, 8, minute))
            for ch in slots:
                for hour in (0, 14, 23):
                    instant = daily.slot(day, hour, engine.CHANNEL_MINUTE_OFFSET[ch])
                    self.assertEqual(jp_site.biz_now(instant).date(), day)
        monday = date(2027,1,4)
        cfg["last_error"]["news"] = {"date":monday.isoformat()}
        self.assertEqual(daily.channel("bvtech", monday, cfg), "bvtech")
        self.assertEqual(publication_board._window("autumn", cfg, NOW)[0], "autumn")

    def test_stagger_then_recovery_on_all_four_sites_weekend_and_no_second_commit(self):
        self.assertFalse(engine.run_daily(self.db, NOW.replace(hour=12))["results"])
        self.assertEqual(set(engine.run_daily(self.db, NOW.replace(hour=14, minute=0))["results"]), {"bvtech"})
        previous = daily.summary(self.db)["bvtech"]
        self.assertEqual(previous["state"], "retry")
        self.assertNotIn("bvtech", engine.run_daily(self.db,NOW.replace(hour=14,minute=10))["results"])
        def accept(db, post, site):
            self.assertTrue(post["daily_create_only"])
            return {"sha":"commit","ok":True,"slug":jp_site._slugify(post["title"])}
        def draft(site, day, turn, titles, photos):
            if site == "autumn":
                return FICTIONAL, "groq"
            raise ValueError("provider unavailable")
        with patch.object(jp_site,"publish",side_effect=accept) as publish, patch.object(editor,"write",side_effect=draft):
            engine.run_daily(self.db, NOW)
            engine.run_daily(self.db, NOW + timedelta(minutes=16))
            rows = daily.summary(self.db)
            self.assertEqual(set(rows), set(daily.SITES))
            self.assertEqual({v["state"] for v in rows.values()}, {"committed"}, rows)
            self.assertEqual(publish.call_count,3)
            self.assertEqual(len(self.writes),1)
            changes = self.writes[0]["actions"]
            self.assertEqual(len(changes),5)
            self.assertEqual([a["file_path"] for a in changes if a["action"]=="create"], ["journal/"+DAY+"/index.html"])
            self.assertEqual(sum(a.get("last_commit_id")=="before" for a in changes),4)
            with patch.object(daily, "visible",return_value=True):
                engine.run_daily(self.db, NOW + timedelta(hours=1), force=True)
                self.db.expire_all()
                self.assertEqual({v["state"] for v in daily.summary(self.db).values()}, {"live"})
                engine.run_daily(self.db, NOW + timedelta(hours=2),force=True)
            self.assertEqual(publish.call_count,3)
            self.assertEqual(len(self.writes),1)
            self.assertNotIn("test-value", json.dumps(daily.summary(self.db)))

    def test_timeout_after_commit_reconciled_before_retry(self):
        engine.save_config(self.db, channels={key:key=="jp" for key in engine.CHANNELS})
        def timeout(db, post, site):
            self.files[jp_site._slugify(post["title"])+"/index.html"] = post["title"]+DAY
            raise TimeoutError("simulated")
        with (patch.object(jp_site,"publish",side_effect=timeout) as publish,
              patch.object(editor,"write",return_value=(daily_reserve.select("jp",NOW.date(),lambda t:False),"groq"))):
            engine.run_daily(self.db,NOW)
            self.assertEqual(daily.summary(self.db)["jp"]["state"],"retry")
            engine.run_daily(self.db,NOW+timedelta(minutes=20))
            self.assertEqual(daily.summary(self.db)["jp"]["state"],"committed")
            self.assertEqual(publish.call_count,1)

    def texas(self):
        self.enterContext(patch.dict("os.environ", {"PULSE_DISABLE_KEV_TICKER":"", "PULSE_SITE_DAILY_CAP":"1"}))
        self.enterContext(patch.object(jp_site, "_KEV_FEED", return_value=[
            dict(cveID="CVE-2026-10101", vendorProject="Example", product="Example Suite",
                 dateAdded=DAY, dueDate="2027-01-20")]))
        self.files["blog/index.html"] = ('<html><head><title>Guides</title><meta name="robots" content="index,follow">'
                                        '<link rel="alternate" hreflang="en" href="/blog/"></head><body><header></header>'
                                        '<div class="blog-grid"><h1>Archive</h1></div><footer></footer></body></html>')
        self.files["news/index.html"] = '<div class="blog-grid" style="display:block">Old feature</div>'
        return engine.save_config(self.db, channels={c:c in daily.BVTECH for c in engine.CHANNELS})

    def test_kev_can_commit_first_and_guide_recovers_without_duplicate(self):
        cfg = self.texas()
        with patch.object(editor, "write", side_effect=TimeoutError):
            first = daily.run(self.db, NOW, cfg)
            self.assertTrue(first["news"]["ok"], first)
            self.assertFalse(first["bvtech"]["ok"])
            self.assertEqual(len(self.writes), 1)
            self.assertFalse(jp_site._is_post_commit(self.writes[0]["commit_message"]))
            self.assertEqual([a["file_path"] for a in self.writes[0]["actions"]], [
                f"blog/bvtech-news-kev-{DAY}.html", "blog/index.html", "news/index.html"])
            later = NOW + timedelta(minutes=18)
            with patch.object(daily, "visible", return_value=True):
                result = daily.run(self.db, later, engine.get_config(self.db))
                self.assertTrue(result["bvtech"]["ok"], result)
                daily.run(self.db, later + timedelta(minutes=4), engine.get_config(self.db), force=True)
        self.assertEqual(len(self.writes), 2)
        self.assertEqual(self.files["blog/index.html"].count('class="blog-card"'), 2)
        self.assertEqual(self.files["news/index.html"].count('class="blog-card"'), 1)
        self.assertEqual(set(engine.public_receipts(self.db, engine.get_config(self.db))), {"bvtech","news"})
        self.assertEqual({item["state"] for item in daily.summary(self.db).values()}, {"live"})
        for write in self.writes:
            self.assertTrue(all(a["last_commit_id"] == "before" for a in write["actions"][1:]))
            page = write["actions"][0]["content"]
            self.assertEqual(page.count("<h1>"), 1)
            self.assertNotIn("hreflang", page)
            self.assertIn('"author": {"@type": "Organization"', page)
            self.assertNotIn("Founder, BVTech", page)
        self.assertNotIn("CVE-", json.dumps(daily.summary(self.db)))

    def test_editorial_schedules_can_be_paused_separately(self):
        cfg = self.texas()
        with patch.dict("os.environ", {"PULSE_DISABLE_KEV_TICKER": "1"}):
            self.assertIsNone(daily.channel("news", NOW.date(), cfg))
            self.assertEqual(daily.channel("bvtech", NOW.date(), cfg), "bvtech")
        cfg["channels"]["bvtech"] = False
        self.assertEqual(daily.channel("news", NOW.date(), cfg), "news")
        self.assertIsNone(daily.channel("bvtech", NOW.date(), cfg))
        self.files["scripts/discovery.mjs"] = "insights.xml sitemap.xml noindex"
        self.assertTrue(jp_site.sitemap_sync(self.db, "bvtech")["ok"])
        self.assertEqual(jp_site.refresh_preview(self.db, "bvtech")["refreshed"], [])
        self.assertFalse(self.writes)

    def test_independent_retry_after_missing_archive_and_late_utc_midnight(self):
        cfg = self.texas()
        cfg["last"]["bvtech"] = DAY
        archive = self.files.pop("news/index.html")
        for i in range(6):
            result = daily.run(self.db, NOW + timedelta(minutes=92*i), cfg)
            self.assertFalse(result["news"]["ok"])
            self.assertNotIn("kev_last", daily._raw(self.db))
            self.assertFalse(self.writes)
        self.files["news/index.html"] = archive
        result = daily.run(self.db, NOW + timedelta(hours=10), cfg)
        self.assertTrue(result["news"]["ok"], result)
        self.assertEqual(daily._raw(self.db)["kev_last"]["snapshot_date"], DAY)
        self.assertEqual(len(self.writes), 1)
        self.assertEqual(publication_board._window("news", cfg, NOW)[1], NOW)
        self.assertGreater(publication_board._window("bvtech", cfg, NOW)[1], NOW)

    def test_lost_kev_receipt_reconciles_baseline_then_quiet_day_noindex(self):
        cfg = self.texas()
        cfg["channels"]["bvtech"] = False
        original = jp_site.publish
        def timeout(db, post, site):
            self.assertTrue(original(db, post, site)["ok"])
            raise TimeoutError()
        # The publisher reads the current business date when it records the
        # guard. Use the fixture's first day even when CI runs on its second.
        clock = jp_site.biz_now
        with (patch.object(jp_site, "biz_now", side_effect=lambda now=None: clock(now or NOW)),
              patch.object(jp_site, "publish", side_effect=timeout) as send):
            self.assertFalse(daily.run(self.db, NOW, cfg)["news"]["ok"])
            self.assertNotIn("kev_last", daily._raw(self.db))
            self.assertTrue(daily.run(self.db, NOW + timedelta(minutes=18), cfg)["news"]["ok"])
            send.assert_called_once()
        self.assertEqual(daily._raw(self.db)["kev_last"]["ids"], ["CVE-2026-10101"])
        tomorrow = NOW + timedelta(days=1)
        with patch.object(jp_site,"biz_now",return_value=jp_site.biz_now(tomorrow)):
            result = daily.run(self.db, tomorrow, cfg)["news"]
            self.assertTrue(result["ok"])
            self.assertFalse(result.get("skipped_daily_cap"))
        page = daily._Page(self.writes[-1]["actions"][0]["content"])
        self.assertTrue(page.noindex)
        row = daily._raw(self.db)["news"]
        blog, news = (daily._Page(self.files[f"{s}/index.html"]) for s in ("blog", "news"))
        with patch.object(daily, "_read", side_effect=[blog, news, page, blog, daily._Page("<body/>")]):
            self.assertTrue(daily.visible("news", row))
            self.assertFalse(daily.visible("news", row))
        self.assertEqual(len(self.writes), 2)

    def test_disabled_and_daily_guards(self):
        engine.save_config(self.db, enabled=False)
        with patch.object(editor,"write") as draft:
            engine.run_daily(self.db,NOW)
            draft.assert_not_called()
        engine.save_config(self.db, enabled=True)
        with (patch.object(jp_site, "site_posted_today",return_value={"source":"repo"}),
              patch.object(editor,"write") as draft):
            engine.run_daily(self.db,NOW)
            draft.assert_not_called()
            self.assertFalse(engine.public_receipts(self.db,engine.get_config(self.db)))

    def test_visibility_requires_both_links_and_headings(self):
        row = {"slug":"sample-page","title":"Desk & switch"}
        archive = daily._Page('<a href="/blog/sample-page.html">article</a>')
        page = daily._Page("<h1>Desk &amp; switch</h1>")
        bad = daily._Page("<h1>Not found</h1>")
        with patch.object(daily,"_read",side_effect=[archive,page,archive,bad,bad]):
            self.assertTrue(daily.visible("bvtech",row))
            self.assertFalse(daily.visible("bvtech",row))
            self.assertFalse(daily.visible("bvtech",row))

    def test_no_fabricated_memories_or_external_markup(self):
        photos = autumn_journal.album(self.files)
        editor.validate("autumn", FICTIONAL, [], NOW.date(), photos)
        for bad in ("I remember that day. ", "Autumn thought about home. ", "<img src=x>"):
            with self.assertRaises(ValueError):
                pp = FICTIONAL["paragraphs"]
                editor.validate("autumn",dict(FICTIONAL,paragraphs=[bad+pp[0],*pp[1:]]),[],NOW.date(), photos)
        for site,pages in daily_reserve.PAGES.items():
            for title,excerpt,body in pages:
                self.assertIsNone(publication_week.article_problem(dict(title=title,excerpt=excerpt,html=body)))
        for claim in ("canning", "wild food", "pesticides", "foraging", "USDA grant"):
            self.assertTrue(editor.UNSAFE_FIELD.search(claim))
        with self.assertRaises(ValueError):
            editor.distinct("A small office backup test", ["A small office backup test!"])

    def test_groq_gets_public_brief_only(self):
        title,pp = FICTIONAL["title"], FICTIONAL["paragraphs"]
        data = json.dumps({"title":title,"paragraphs":pp,"allow_second_today":True,"slug":"other"})
        provider = {"base":"https://api.groq.com/openai/v1","key":"hidden","model":"test"}
        with (patch.object(ai, "_providers",return_value=[provider]),
              patch.object(ai, "_free_post",return_value={"choices":[{"message":{"content":data}}]}) as call):
            post,source = editor.write("autumn", NOW.date(),0,[],autumn_journal.album(self.files))
            self.assertEqual(source, "groq")
            self.assertEqual(set(post), {"title","paragraphs"})
            self.assertIn("Fabric pattern",call.call_args.args[2])
            self.assertNotIn("hidden",call.call_args.args[2])

    def test_archive_inserts_inside_field_notes_grid_only(self):
        intro = '<div><h1>Intro</h1><p><a href="/blog/example-story">Previous</a></p></div>'
        start = intro + '<div class="blog-grid">'
        card = '<a href="/blog/one-story" class="blog-card"><div class="bc-date">December 12, 2026</div><h3>Old title</h3><p>'+"Sample text "*6+'</p></a>'
        page,changed = jp_site.inject_post_into_listing(start+card+'</div>', title="New story", style="blog-file",
            url="https://tx-plants.com/blog/new-story",date_str="December 29, 2026",excerpt="New introduction")
        self.assertTrue(changed)
        self.assertTrue(page.startswith(start))
        self.assertIn('<h3>New story</h3>',page)
        self.assertEqual(page.count('<h1>'),1)
        self.assertIn(card, page)

    def test_overnight_is_private_draft_only_and_send_rechecks_path(self):
        engine.save_config(self.db, channels={key:key=="jp" for key in engine.CHANNELS})
        self.files["blog/index.html"] = "<main>Archive</main>"
        post = daily_reserve.select("jp", NOW.date(), lambda title:False)
        with (patch.object(editor,"write",return_value=(post,"groq")) as writer,
              patch.object(jp_site,"publish",return_value={"ok":True,"slug":jp_site._slugify(post["title"]),"sha":"ok"}) as send):
            for hour in (3,4):
                engine.run_daily(self.db, NOW.replace(hour=hour))
            self.assertFalse(send.called)
            self.assertEqual(daily.preparation(self.db),{"jp":{"day":DAY,"state":"ready","editor":"groq"}})
            engine.run_daily(self.db, NOW)
            send.assert_called_once()
            writer.assert_called_once()

    def test_only_three_fixed_briefs_can_reach_model(self):
        self.assertEqual(set(daily.SITES), {"bvtech", "jp", "txplants", "autumn"})
        self.assertEqual(set(editor.VOICES), set(daily.SITES) - {"autumn"})
        provider = {"base":"https://api.groq.com/openai/v1","key":"local-test-secret"}
        with (patch.object(ai, "_providers", return_value=[provider]),
              patch.object(ai, "_free_post", side_effect=TimeoutError) as send):
            for key in editor.VOICES:
                with self.assertRaises(TimeoutError):
                    editor.write(key, NOW.date(), 0, ["local-only private title"])
                payload = json.loads(send.call_args.args[2])
                self.assertEqual(set(payload), {"voice","topic","setting","month","format"})
                self.assertNotIn("local-only", str(payload))
                self.assertNotIn("local-test-secret", str(payload))
                self.assertNotIn("Polasek", str(payload))
            with self.assertRaises(ValueError):
                editor.write("another-site", NOW.date(), 0, [])
            self.assertEqual(send.call_count, 3)

    def test_overnight_retry_is_bounded_and_does_not_send_or_expose_errors(self):
        from urllib.error import HTTPError
        engine.save_config(self.db, channels={key:key=="jp" for key in engine.CHANNELS})
        self.files["blog/index.html"] = "<main>Archive</main>"
        post = daily_reserve.select("jp", NOW.date(), lambda title: False)
        bad = HTTPError("https://example.invalid", 429, "private detail", {}, None)
        clock = NOW.replace(hour=2, minute=0)
        with (patch.object(editor,"write",side_effect=[bad, (post,"groq")]) as writer,
              patch.object(jp_site,"publish") as send, patch.object(daily_reserve,"select") as reserve):
            cfg = engine.get_config(self.db)
            for offset in (0, 2, 4):
                daily.prepare_next(self.db, clock + timedelta(minutes=offset), cfg)
            writer.assert_called_once()
            self.assertEqual(daily.preparation(self.db), {"jp":{"day":DAY,"state":"awaiting_draft","issue":"provider_quota"}})
            for offset in (6, 8, 50, 99):
                daily.prepare_next(self.db, clock + timedelta(minutes=offset), cfg)
            self.assertEqual(writer.call_count, 2)
            self.assertEqual(writer.call_args.args[2], 1)
            self.assertEqual(daily.preparation(self.db), {"jp":{"day":DAY,"state":"ready","editor":"groq"}})
            send.assert_not_called()
            reserve.assert_not_called()

    def test_groq_structured_generation_rotates_free_models_without_altering_other_callers(self):
        provider = {"base":"https://api.groq.com/openai/v1", "model":"retired", "key":"test"}
        with (patch.object(ai,"_providers",return_value=[provider]),
              patch.object(ai.urlrequest, "urlopen", side_effect=TimeoutError) as send):
            for turn in range(4):
                with self.assertRaises(TimeoutError):
                    editor.write("bvtech", NOW.date(), turn, [])
                payload = json.loads(send.call_args.args[0].data)
                self.assertEqual(payload["model"],editor.GROQ_MODELS[turn % 2])
                if turn < 3:
                    self.assertTrue(payload["response_format"]["json_schema"]["strict"])
                else:
                    self.assertNotIn("response_format",payload)
            with self.assertRaises(TimeoutError):
                ai._free_post("custom","test","test",256,provider)
            plain = json.loads(send.call_args.args[0].data)
            self.assertNotIn("response_format", plain)
            self.assertNotIn("reasoning_effort", plain)

    def test_no_other_provider_receives_photograph_descriptions(self):
        provider = {"base":"https://openrouter.ai/api/v1","model":"alternate:free","key":"test"}
        with (patch.object(ai,"_providers",return_value=[provider]), patch.object(ai, "_free_post") as send):
            with self.assertRaises(ValueError):
                editor.write("autumn",NOW.date(),0,[],autumn_journal.album(self.files))
            send.assert_not_called()

    def test_morning_journal_preparation_until_half_past_nine_and_one_write(self):
        cfg = engine.get_config(self.db)
        for month in (1, 3, 6, 11, 12):
            when = daily.scheduled_at("autumn", date(2027,month,20), cfg)
            local = jp_site.biz_now(when)
            self.assertEqual((local.hour, local.minute), (9,30))
        cfg["channels"] = {"autumn":True}
        with patch.object(editor,"write",return_value=(FICTIONAL,"groq")) as draft:
            early = NOW.replace(minute=10)
            daily.prepare_next(self.db, early, cfg)
            daily.prepare_next(self.db, early+timedelta(minutes=5), cfg)
            self.assertEqual(daily.preparation(self.db),{"autumn":{"day":DAY,"state":"ready","editor":"groq"}})
            self.assertEqual(daily.run(self.db,NOW.replace(minute=29),cfg),{})
            self.assertFalse(self.writes)
            self.assertTrue(daily.run(self.db,NOW.replace(minute=30),cfg)["autumn"]["ok"])
            draft.assert_called_once()
            self.assertEqual(len(self.writes),1)
            self.assertTrue(all(a.get("last_commit_id")=="before" for a in self.writes[0]["actions"] if a["action"]=="update"))

    def test_template_heading_rejected(self):
        data = {"title":"A sample practice exercise","excerpt":"Measure how much work it takes to test the next handoff.",
                "lead":"Start with a task the new teammate can finish in a single sitting.",
                "sections":[{"heading":"Answer First","paragraphs":["A single paragraph for this exercise."]}]*3}
        with self.assertRaisesRegex(ValueError,"copy"):
            editor.validate("jp",data,[],NOW.date())

    def test_recover_rejected_photo_copy_during_backoff_then_commit_once(self):
        cfg = engine.get_config(self.db)
        cfg["channels"] = {"autumn":True}
        with patch.object(editor,"write",side_effect=[ValueError("reflection length"), (FICTIONAL,"groq")]) as writer:
            daily.run(self.db,NOW,cfg)
            self.assertEqual(daily.summary(self.db)["autumn"]["issue"],"length")
            daily.prepare_next(self.db,NOW+timedelta(minutes=3),cfg)
            self.assertEqual(daily.preparation(self.db)["autumn"]["state"],"ready")
            self.assertFalse(self.writes)
            daily.run(self.db,NOW+timedelta(minutes=16),cfg)
            daily.prepare_next(self.db,NOW+timedelta(minutes=17),cfg)
            self.assertEqual(len(self.writes),1)
            self.assertEqual(writer.call_count,2)
            self.assertNotIn("issue",daily.summary(self.db)["autumn"])
            self.assertNotIn("autumn",daily.preparation(self.db))

    def test_three_frame_fields_still_require_grounded_copy(self):
        data={"title":FICTIONAL["title"],"first_frame":FICTIONAL["paragraphs"][0],
              "second_frame":FICTIONAL["paragraphs"][1],"together":"A square in the fabric and a square on the paper give these two pictures a common shape."}
        provider={"base":"https://api.groq.com/openai/v1","key":"test"}
        with (patch.object(ai, "_providers", return_value=[provider]),
              patch.object(ai, "_free_post",return_value={"choices":[{"message":{"content":json.dumps(data)}}]}) as send):
            post,src=editor.write("autumn",NOW.date(),0,["Private headline"],autumn_journal.album(self.files))
            self.assertEqual(len(post["paragraphs"]),3)
            self.assertEqual(src,"groq")
            self.assertNotIn("Private headline",send.call_args.args[2])
            self.assertEqual(len(json.loads(send.call_args.args[2])["photos"]),2)
            self.assertEqual(set(send.call_args.kwargs["json_schema"]["schema"]["required"]),
                             {"title","first_frame","second_frame","together"})

    def test_album_copy_requires_each_frame_and_a_non_repeating_title(self):
        photos = autumn_journal.album(self.files)
        for title, extra, reason in [
            ("One pattern and another pattern", "", "journal style"),
            ("Where the edge ends", "A vivid splash of color. ", "journal style"),
            ("Where the edge ends", "A golden sky over the water. ", "unsupported detail"),
            ("Where the edge ends", "A blue toy beside the paper. ", "unsupported detail"),
        ]:
            data = {"title":title, "paragraphs":[extra + FICTIONAL["paragraphs"][0], FICTIONAL["paragraphs"][1]]}
            with self.assertRaisesRegex(ValueError, reason):
                editor.validate("autumn", data, [], NOW.date(), photos)

    def test_album_frames_cannot_swap_the_evidence(self):
        descriptions = [{"description":"red ball"}, {"description":"blue ribbon"}]
        editor._review_album("As far as the ribbon", ["red ball", "blue ribbon", "red and blue"], descriptions)
        with self.assertRaisesRegex(ValueError, "unsupported detail"):
            editor._review_album("As far as the ribbon", ["blue ball", "red ribbon"], descriptions)
        with self.assertRaisesRegex(ValueError, "missing photo detail"):
            editor._review_album("As far as the ribbon", ["one card", "ribbon and ball"], descriptions)

    def test_shared_details_must_belong_to_each_frame(self):
        descriptions = [{"description": "A red harness beside a ball."},
                        {"description": "A blue ribbon beside a ball and a toy."}]
        frames = ["red harness and ball", "blue ribbon and ball"]
        for ending in ("In both shots the harness catches the light.",
                       "Both frames show a red ball.", "Each photo contains a ribbon.",
                       "The two photographs share a toy.", "Each shows a toy beside a ball.",
                       "The harness appears in both.", "A pair of ears twitch near the ball."):
            with self.subTest(ending=ending), self.assertRaisesRegex(ValueError, "unsupported detail"):
                editor._review_album("A closer view", frames + [ending], descriptions)
        with self.assertRaisesRegex(ValueError, "unsupported detail"):
            editor._review_album("The harness in both photos", frames, descriptions)
        for ending in ("The ball appears in both photos.",
                       "The harness in one picture contrasts with the ribbon in the other.",
                       "Both frames contain a ball. The first has a harness and the second a ribbon.",
                       "Both photos have a ball, but only one includes a red harness.",
                       "Both photos have a ball while the second shows a toy."):
            editor._review_album("A closer view", frames + [ending], descriptions)
        with self.assertRaisesRegex(ValueError, "unsupported detail"):
            editor._review_album("A closer view", ["red harness and ball", "blue ribbon and harness"], descriptions)

    def test_cached_album_drafts_are_rechecked_and_discarded_before_writing(self):
        cfg = engine.get_config(self.db)
        cfg["channels"] = {"autumn": True}
        self.files["index.html"] = self.files["index.html"].replace("pattern 1", "pattern 1 and a harness")
        bad = dict(FICTIONAL, paragraphs=FICTIONAL["paragraphs"] + ["In both shots the harness catches the light."])
        for recovered in (False, True):
            with self.subTest(recovered=recovered), patch.object(editor, "write") as writer:
                daily._store(self.db, {
                    "autumn": {"day": DAY, "attempts": int(recovered), "state": "retry"},
                    "prepared": {"autumn": {"day": DAY, "state": "ready", "source_version": "before",
                                            "draft": bad, "editor": "groq", "recovered": recovered}},
                })
                self.assertFalse(daily.run(self.db, NOW, cfg)["autumn"]["ok"])
                self.assertEqual(daily.summary(self.db)["autumn"]["issue"], "unsupported_detail")
                self.assertNotIn("autumn", daily.preparation(self.db))
                self.assertFalse(self.writes)
                writer.assert_not_called()

    def test_unversioned_album_draft_does_not_bypass_review(self):
        state = {"prepared": {"autumn": {"day": DAY, "state": "ready", "editor": "groq",
                                          "draft": FICTIONAL, "recovered": True}}}
        with patch.object(jp_site, "_fetch_file", side_effect=lambda _, path: self.files[path]), \
                patch.object(editor, "write", side_effect=ValueError("no free provider")) as writer:
            with self.assertRaisesRegex(ValueError, "no free provider"):
                daily._prepare(self.db, "autumn", NOW.date(), 1, state, {})
            writer.assert_called_once()
            self.assertFalse(self.writes)

    def test_journal_teaser_ends_at_a_sentence(self):
        page = autumn_journal.render(DAY, FICTIONAL, self.files)
        lead = json.loads(page["journal/entries.json"])[0]["summary"]
        self.assertTrue(lead.endswith("."))
        self.assertLessEqual(len(lead), 165)
        self.assertIn(lead, page["journal/feed.xml"])
        self.assertIn(lead, page["journal/index.html"])
