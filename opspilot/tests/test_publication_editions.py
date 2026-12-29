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
from app.services import (ai, autopost, cloudflare, content_autopilot as engine, daily_editor as editor,
                          daily_reserve, jp_site, publication_board, publication_week,
                          secure_config, site_daily as daily)

NOW = datetime(2026, 12, 29, 15, 45, tzinfo=timezone.utc)
DAY = NOW.date().isoformat()


class DailyEditions(unittest.TestCase):
    def setUp(self):
        db = create_engine("sqlite://")
        Base.metadata.create_all(db)
        self.db = Session(db, expire_on_commit=False)
        self.addCleanup(db.dispose)
        self.addCleanup(self.db.close)
        self.enterContext(patch("urllib.request.urlopen", side_effect=AssertionError("network")))
        self.enterContext(patch.object(autopost, "deliver_all_due", return_value=[]))
        self.enterContext(patch.object(engine, "email_daily_digest"))
        self.enterContext(patch.object(jp_site, "update_kev_ticker"))
        self.enterContext(patch.object(cloudflare, "purge_urls", return_value={}))
        self.enterContext(patch.object(ai, "_providers", return_value=[]))
        secure_config.upsert_platform(self.db, "gitlab", "test", "test", {"token":"test-value"})
        engine.save_config(self.db, enabled=True, channels={key: key in daily.SITES for key in engine.CHANNELS})
        self.files = {}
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
        cfg["channels"]["news"] = True
        for offset in range(400):
            day = NOW.date()+timedelta(days=offset)
            slots = [daily.channel(key, day, cfg) for key in daily.SITES]
            self.assertEqual(slots[0], "news" if day.weekday() == 0 else "bvtech")
            self.assertEqual(len(set(slots)), 3)
            for ch in slots:
                for hour in (0, 14, 23):
                    instant = daily.slot(day, hour, engine.CHANNEL_MINUTE_OFFSET[ch])
                    self.assertEqual(jp_site.biz_now(instant).date(), day)
        monday = date(2027,1,4)
        cfg["last_error"]["news"] = {"date":monday.isoformat()}
        self.assertEqual(daily.channel("bvtech", monday, cfg), "bvtech")
        self.assertEqual(publication_board._window("jp", cfg, NOW)[0], "jp")

    def test_stagger_then_recovery_on_all_sites_and_no_second_commit(self):
        self.assertFalse(engine.run_daily(self.db, NOW.replace(hour=12))["results"])
        self.assertEqual(set(engine.run_daily(self.db, NOW.replace(hour=14, minute=0))["results"]), {"bvtech"})
        previous = daily.summary(self.db)["bvtech"]
        self.assertEqual(previous["state"], "retry")
        self.assertNotIn("bvtech", engine.run_daily(self.db,NOW.replace(hour=14,minute=10))["results"])
        def accept(db, post, site):
            self.assertTrue(post["daily_create_only"])
            return {"sha":"commit","ok":True,"slug":jp_site._slugify(post["title"])}
        with patch.object(jp_site,"publish",side_effect=accept) as publish:
            engine.run_daily(self.db, NOW)
            engine.run_daily(self.db, NOW + timedelta(minutes=16))
            rows = daily.summary(self.db)
            self.assertEqual(set(rows), set(daily.SITES))
            self.assertEqual({v["state"] for v in rows.values()}, {"committed"}, rows)
            self.assertEqual(publish.call_count,3)
            with patch.object(daily, "visible",return_value=True):
                engine.run_daily(self.db, NOW + timedelta(hours=1), force=True)
                self.db.expire_all()
                self.assertEqual({v["state"] for v in daily.summary(self.db).values()}, {"live"})
                engine.run_daily(self.db, NOW + timedelta(hours=2),force=True)
            self.assertEqual(publish.call_count,3)
            self.assertEqual(len(self.writes),0)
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

    def test_editorial_guardrails(self):
        for site,pages in daily_reserve.PAGES.items():
            for title,excerpt,body in pages:
                self.assertIsNone(publication_week.article_problem(dict(title=title,excerpt=excerpt,html=body)))
        for claim in ("canning", "wild food", "pesticides", "foraging", "USDA grant"):
            self.assertTrue(editor.UNSAFE_FIELD.search(claim))
        with self.assertRaises(ValueError):
            editor.distinct("A small office backup test", ["A small office backup test!"])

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
        self.assertEqual(set(daily.SITES), {"bvtech", "jp", "txplants"})
        self.assertEqual(set(editor.VOICES), set(daily.SITES))
        provider = {"base":"https://api.groq.com/openai/v1","key":"local-test-secret"}
        with (patch.object(ai, "_providers", return_value=[provider]),
              patch.object(ai, "_free_post", side_effect=TimeoutError) as send):
            for key in daily.SITES:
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
