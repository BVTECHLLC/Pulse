"""Offline GitLab commit and generated archive regressions. No live network."""
import base64
from datetime import date, datetime, timezone
from email.message import Message
import hashlib
import io
import json
import unittest
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError
from urllib.parse import unquote_plus

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.models import Notification
from app.services import cloudflare, jp_site as jp, secure_config


BUILDER = """write('.jp-generated', 'portfolio');
articles.push({url,slug,file,title,summary,topic,date});
listing('index.html', homeCards);
listing('blog/index.html', archive);
write('sitemap.xml', sitemap);"""
SKELETON = ('<html><head><title>Old</title></head><body><main><article class="article">'
            '<h1>Old</h1><div class="content">Old</div></article></main></body></html>')


class PublicationWrites(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        jp.save_config(self.db, site="jp", token="fixture")
        self.files = {"scripts/publish.mjs": BUILDER, "source-article/index.html": SKELETON}
        self.writes = []
        self.status = "success"
        self.now = datetime(2026, 12, 21, 12, tzinfo=timezone.utc)
        self.request = self.enterContext(patch.object(jp, "_HTTP", side_effect=self.request))
        self.purge = self.enterContext(patch.object(cloudflare, "purge_urls", return_value={"ok": True}))

    def request(self, method, url, token, payload=None):
        if method == "POST":
            self.writes.append(payload)
            for action in payload["actions"]:
                self.files[action["file_path"]] = action["content"]
            return {"id": "published"}
        if "pipelines?sha=" in url:
            return [{"status": self.status}]
        if "repository/tree" in url:
            return [{"type": "tree", "path": "source-article"}]
        if "repository/files/" in url:
            path = unquote_plus(url.split("files/")[1].partition("?")[0])
            if path not in self.files:
                raise RuntimeError("GitLab 404: missing file")
            return {"content": base64.b64encode(self.files[path].encode()), "last_commit_id": "previous"}
        return []

    def test_generated_archive_is_never_cleaned_or_backfilled(self):
        for job in (jp.cleanup_duplicate_posts, jp.sync_listings, jp.redate_listings,
                    jp.sitemap_sync, jp.refresh_preview):
            self.assertTrue(job(self.db, "jp")["ok"])
        self.assertEqual(self.writes, [])
        self.assertTrue(all("scripts%2Fpublish.mjs" in call.args[1] for call in self.request.call_args_list))

    def test_article_only_update_then_noop(self):
        post = {"slug": "cloud-costs", "title": "Cloud costs", "html": "<p>Review the invoice.</p>",
                "allow_second_today": True}
        result = jp.publish(self.db, post)
        self.assertTrue(result["ok"], result)
        self.assertTrue(result["listing_generated"])
        self.assertEqual([a["file_path"] for a in self.writes[0]["actions"]], ["cloud-costs/index.html"])
        self.assertTrue(jp.publish(self.db, post)["unchanged"])
        self.assertEqual(len(self.writes), 1)
        self.assertEqual(self.purge.call_count, 1)
        self.assertEqual(len(jp.get_config(self.db)["pending"]), 1)
        self.assertTrue(jp.publish(self.db, dict(post, html="<p>Updated invoice.</p>"))["ok"])
        self.assertEqual(self.writes[-1]["actions"][0]["last_commit_id"], "previous")
        self.assertFalse(jp.publish(self.db, dict(post, slug="resume"))["ok"])
        self.assertEqual(len(self.writes), 2)

    def test_failed_and_legacy_builds_do_not_trigger_writes(self):
        self.status = "failed"
        secure_config.upsert_platform(self.db, "jp_site", "Jordan", "Publishing", {"pending": [
            {"sha": "abc", "slug": "new"}, {"sha": "abc", "slug": "duplicate"},
            {"sha": "old-nudge", "orig_sha": "old", "slug": "legacy", "nudged": True}]})
        results = jp.verify_pending(self.db, self.now, "jp")
        self.assertEqual(len(results), 2)
        self.assertTrue(all(r["status"] == "failed" and not r["reverted"] for r in results))
        self.assertFalse(jp.verify_pending(self.db, self.now, "jp"))
        self.assertEqual(len(secure_config.get_platform(self.db, "jp_site").config["build_receipts"]), 2)
        self.assertEqual(self.db.query(Notification).count(), 2)
        self.assertTrue(all(call.args[0] == "GET" for call in self.request.call_args_list))

    def test_wait_for_pending_pipeline_then_report_success(self):
        secure_config.upsert_platform(self.db, "jp_site", "Jordan", "Publishing", {
            "pending": [{"sha": "abc", "slug": "test"}]})
        self.status = "running"
        self.assertFalse(jp.verify_pending(self.db, self.now, "jp"))
        self.assertEqual(jp.get_config(self.db)["pending"][0]["checks"], 1)
        self.status = "success"
        self.assertEqual(jp.verify_pending(self.db, self.now, "jp")[0]["status"], "success")
        self.assertFalse(jp.verify_pending(self.db, self.now, "jp"))

    def test_bvtech_cloudflare_receipt_only_matches_its_release(self):
        sha = "a" * 40
        digest = hashlib.sha256(("bvtech-site:" + sha).encode()).hexdigest()
        jp.save_config(self.db, site="bvtech", token="fixture")
        secure_config.upsert_platform(self.db, "bvtech_site", "BVTech", "Publishing", {
            "pending": [{"sha": sha, "slug": "article"}, {"sha": "b" * 40, "slug": "other"}]})
        self.request.side_effect = None
        self.request.return_value = []
        with patch.object(jp, "_public_build_revision", return_value=digest) as read:
            result = jp.verify_pending(self.db, self.now, "bvtech")
            read.assert_called_once()
        self.assertEqual(len(result), 1)
        self.assertEqual((result[0]["sha"], result[0]["status"], result[0]["source"]),
                         (sha, "success", "cloudflare_receipt"))
        self.assertEqual(jp.get_config(self.db, "bvtech")["pending"][0]["sha"], "b" * 40)
        self.assertTrue(all(call.args[0] == "GET" for call in self.request.call_args_list))
        self.request.return_value = [{"status": "skipped", "sha": sha, "ref": "main"}]
        cfg = jp.get_config(self.db, "bvtech")
        with patch.object(jp, "_public_build_revision", return_value=digest):
            self.assertEqual(jp._build_status("bvtech_news", cfg, sha, {}), ("success", "cloudflare_receipt"))
        with patch.object(jp, "_public_build_revision") as read:
            for site, config in (("jp", cfg), ("txplants", cfg), ("bvtech", dict(cfg, branch="staging")),
                                 ("bvtech", dict(cfg, project="another/repo"))):
                self.assertNotEqual(jp._build_status(site, config, sha, {})[0], "success")
            for status in ("failed", "canceled", "pending", "running", "success"):
                self.request.return_value = [{"status": status}]
                self.assertEqual(jp._build_status("bvtech", cfg, sha, {}), (status, "gitlab"))
            read.assert_not_called()

    def test_receipt_requires_complete_json_and_no_redirect(self):
        data = {"schema": 1, "checks": ["seo", "trust", "site", "campus"], "revision": "c" * 64}
        response = MagicMock(status=200)
        response.headers = Message()
        response.headers["Content-Type"] = "application/json; charset=utf-8"
        response.geturl.return_value = jp._BV_RECEIPT
        with patch.object(jp.urllib.request, "build_opener") as opener:
            call = opener.return_value.open
            call.return_value.__enter__.return_value = response
            response.read.return_value = json.dumps(data).encode()
            self.assertEqual(jp._public_build_revision(), data["revision"])
            req = call.call_args.args[0]
            self.assertEqual(req.full_url, jp._BV_RECEIPT)
            self.assertFalse(req.has_header("Private-token"))
            for partial in (dict(data, checks=["site"]), dict(data, schema=True),
                            dict(data, revision=None), dict(data, revision="malformed")):
                response.read.return_value = json.dumps(partial).encode()
                self.assertEqual(jp._public_build_revision(), "")
            response.read.return_value = json.dumps(data).encode()
            response.geturl.return_value = "https://other.example/"
            self.assertEqual(jp._public_build_revision(), "")
            call.side_effect = TimeoutError
            self.assertEqual(jp._public_build_revision(), "")

    def test_reorder_keeps_card_shells_and_never_clones_a_whole_archive(self):
        cards = [f'<div class="body"><h2><a href="/article-{n}/">Item {n}</a></h2>'
                 f'<time>December {n}, 2026</time></div>' for n in range(1, 4)]
        source = "".join(f'<article data-topic="topic-{n}">{c}</article>' for n, c in enumerate(cards))
        with patch.object(jp, "_true_post_date", return_value=date(2026, 12, 3)):
            html, changed = jp._redate_html(source, {}, "slug-folder", "blog",
                                           jp._link_pat_for("slug-folder"), {})
            self.assertEqual(changed, 1)
            self.assertEqual(html.count("</article>"), 3)
            self.assertEqual(html.count('data-topic="topic-'), 3)
        damaged = '<div class="posts"><article>' + "".join(cards * 37) + '</article></div>'
        result, changed = jp.inject_post_into_listing(
            damaged, title="New", url="/new-article/", excerpt="Summary",
            date_str="December 21, 2026", style="slug-folder")
        self.assertLessEqual(result.count('href="/new-article/"'), 1)

    def test_ambiguous_write_error_does_not_replay(self):
        error = HTTPError("https://gitlab.com/", 503, "Server error", {}, io.BytesIO(b"{}"))
        with patch.object(jp.urllib.request, "urlopen", side_effect=error) as request:
            with self.assertRaises(RuntimeError):
                jp._http("POST", "https://gitlab.com/", "fixture", {})
            request.assert_called_once()
