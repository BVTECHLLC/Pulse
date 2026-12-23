"""Isolated SQLite tests. No external mail, publishing, credentials or network."""
import json
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.routes import memorial
from app.core.db import Base
from app.core.deps import current_user
from app.models import Role, SocialPost
from app.services import (autopost, content_autopilot as content, jp_site, post_generator,
                          publication_board as board, publication_week as editorial,
                          secure_config, seo_boost, scheduler)

MON = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)


class PublishingBoard(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("app.services.google_native.NATIVE_SLOTS", ()))
        self.engine = create_engine("sqlite://", poolclass=StaticPool,
                                    connect_args={"check_same_thread": False})
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine, expire_on_commit=False)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)

    def put(self, key, **data):
        secure_config.upsert_platform(self.db, key, key, "Test", data)

    def snapshot(self):
        with patch("urllib.request.urlopen", side_effect=AssertionError("network")):
            data = board.snapshot(self.db, MON)
        return {c["key"]: c for c in data["channels"]}, data["receipts"]

    def test_seven_channels_read_only_without_secrets_or_fabricated_delivery(self):
        self.put("autumn_memorial", memories=[
            {"status": "approved", "at": MON.isoformat(), "message": "private-name"},
            {"status": "pending", "message": "private-memory", "ip": "127.0.0.1"}])
        self.put("content_autopilot", last={"linkedin": "2026-12-21", "gbp": "2026-12-21"})
        self.put("pub_linkedin", access_token="secret-access", person_urn="urn:li:person:abcdef")
        self.put("seo_boost", last={"jp": "2026-12-21"})
        self.db.add(SocialPost(body="ambiguous result", status="posted", posted_at=MON,
                               channels=["google_business", "linkedin"]))
        self.db.commit()
        with patch.object(secure_config, "upsert_platform", side_effect=AssertionError("write")):
            cards, rows = self.snapshot()
        self.assertEqual(set(cards), {"bvtech", "jp", "txplants", "autumn", "gbp", "linkedin", "bing"})
        self.assertEqual(rows, [])
        self.assertEqual(cards["autumn"]["state"], "manual")
        self.assertEqual(cards["autumn"]["queued"], 1)
        self.assertEqual(cards["autumn"]["approved"], 1)
        self.assertEqual(cards["linkedin"]["evidence"], "none")
        self.assertEqual(cards["bing"]["evidence"], "none")
        self.assertNotRegex(json.dumps(cards), "private-|127.0.0.1|secret-access|urn:li:")

    def test_calendar_preserves_real_receipts(self):
        self.put("gitlab", token="dummy-repository-value")
        self.put("pub_linkedin", access_token="dummy-testing-access", person_urn="urn:li:person:abcdef")
        self.put("content_autopilot", last={"bvtech": MON.date().isoformat()})
        self.put("site_daily_guard", **{"bvtech.org": {"at": MON.isoformat(), "title": "Restore a sample file"}})
        self.db.add(SocialPost(body="A real headline\nPrivate draft detail", channels=["linkedin"],
                               status="posted", posted_at=MON))
        self.db.commit()
        cards, rows = self.snapshot()
        self.assertEqual(cards["bvtech"]["evidence"], "repository_commit")
        self.assertEqual(cards["bvtech"]["next_at"], "2026-12-28T14:30:00+00:00")
        self.assertEqual(cards["linkedin"]["next_at"], "2026-12-22T16:00:00+00:00")
        self.assertEqual(cards["linkedin"]["evidence"], "provider_accepted")
        self.assertEqual(cards["linkedin"]["last_title"], "A real headline")
        self.assertNotIn("Private draft", json.dumps(rows))
        self.assertEqual(len(rows), 2)

    def test_early_indexnow_job_includes_later_updates_without_duplicate_or_foreign_urls(self):
        self.put("gitlab", token="dummy-value")
        send = Mock(return_value=202)
        ops = {"fetch": lambda path: "test", "commit": Mock()}
        with (patch.object(jp_site, "_repo_ops", return_value=ops), patch.object(seo_boost, "_HTTP_FN", send)):
            seo_boost.run_daily(self.db, MON - timedelta(hours=8))
            self.assertEqual(send.call_count, 3)
            urls = {"bvtech": ["https://bvtech.org/blog/new-post", "https://bvtech.org/blog/new-post",
                               "https://other.test/blog/", "https://bvtech.org/path?private=1"]}
            seo_boost.run_daily(self.db, MON, urls)
            self.assertEqual(send.call_args.args[1]["urlList"], ["https://bvtech.org/blog/new-post"])
            seo_boost.run_daily(self.db, MON, urls)
            self.assertEqual(send.call_count, 4)
            send.return_value = 429
            seo_boost.run_daily(self.db, MON, {"jp": ["https://jordanpolasek.com/new/"]})
            cards, rows = self.snapshot()
            self.assertEqual(cards["bing"]["evidence"], "submitted")
            self.assertEqual(cards["bing"]["state"], "blocked")
            self.assertEqual(sum(row["key"] == "bing" for row in rows), 4)
            self.assertNotIn("dummy-value", json.dumps(rows))
            send.return_value = 200
            seo_boost.run_daily(self.db, MON + timedelta(days=1))
            self.assertTrue(any("https://jordanpolasek.com/new/" in x.args[1]["urlList"]
                                for x in send.call_args_list[5:]))
            self.assertEqual(seo_boost.get_config(self.db)["_raw"]["pending_urls"]["jp"], [])

    def test_queue_protects_operator_drafts_and_skips_are_not_receipts(self):
        operator = SocialPost(body="Owner post", status="queued", channels=["google_business"],
                              created_by_user_id=42, scheduled_for=MON + timedelta(days=14))
        self.db.add(operator)
        self.db.commit()
        content._enqueue_social(self.db, "First auto draft", "google_business", now=MON)
        content._enqueue_social(self.db, "Second auto draft", "google_business", now=MON)
        content.collapse_queue(self.db)
        self.db.refresh(operator)
        self.assertEqual((operator.body, operator.status), ("Owner post", "queued"))
        self.assertEqual(self.db.query(SocialPost).filter_by(status="queued").count(), 2)
        content._mark(self.db, "txplants", ok=True, skipped=True, now=MON)
        self.assertNotIn("txplants", content.public_receipts(self.db, content.get_config(self.db)))
        content._mark(self.db, "txplants", ok=True, now=MON)
        self.assertEqual(content.public_receipts(self.db, content.get_config(self.db))["txplants"],
                         "2026-12-21")

    def test_missing_acknowledgement_requires_review_and_is_not_replayed(self):
        for result in (TimeoutError(), None):
            with self.subTest(result=result), patch.object(autopost, "_notify_failure"):
                post = SocialPost(body="Test", status="queued", channels=["linkedin"])
                self.db.add(post)
                self.db.commit()
                sender = Mock(side_effect=result, return_value=None)
                for _ in range(2):
                    self.assertFalse(autopost.publish_one(self.db, post, MON, posters={"linkedin": sender})["ok"])
                self.assertEqual(post.status, "failed")
                self.assertIsNone(autopost._last_posted_channel(self.db, "linkedin"))
                sender.assert_called_once()

    def test_disconnected_network_and_owner_draft_do_not_block_other_destinations(self):
        lesson = editorial.lesson(MON.date())
        self.db.add_all([
            SocialPost(body="Owner post", status="queued", channels=["google_business"],
                       created_by_user_id=20, scheduled_for=MON),
            SocialPost(body=lesson["text"], link=lesson["link"], status="queued",
                       channels=["linkedin"], scheduled_for=MON),
            SocialPost(body="Listing update", status="queued", channels=["google_business"],
                       scheduled_for=MON)])
        self.db.commit()
        sender = Mock(return_value="receipt")
        result = autopost.deliver_due(self.db, MON, posters={"google_business": sender})
        self.assertTrue(result[0]["ok"])
        sender.assert_called_once_with("Listing update", "", None)
        self.assertEqual(self.db.query(SocialPost).filter_by(status="queued").count(), 2)

    def test_external_and_manual_ticks_cannot_overlap(self):
        with scheduler.exclusive(self.db, content.PUBLICATION_LOCK) as locked:
            self.assertTrue(locked)
            for force in (False, True):
                self.assertEqual(content.run_daily(self.db, MON, force=force)["reason"],
                                 "publishing_in_progress")

    def test_overlapping_scheduled_posts_cannot_both_consume_one_slot(self):
        sender = Mock(return_value="ok")
        for i in range(2):
            p = SocialPost(body=f"Draft {i}", status="queued", channels=["google_business"], scheduled_for=MON)
            self.db.add(p)
            self.db.commit()
            result = autopost.publish_one(self.db, p, MON, posters={"google_business": sender}, scheduled=True)
            self.assertEqual(result["ok"], i == 0)
        sender.assert_called_once()

    def test_drafts_reject_invented_claims_and_markup(self):
        samples = post_generator.generate_drafts(12)
        self.assertEqual(len({d["body"] for d in samples}), 12)
        for sample in samples:
            self.assertTrue(post_generator.usable_draft(sample["body"]))
        self.assertFalse(post_generator.usable_draft("False claims are repeated. " * 4 + "90% success"))
        self.assertNotEqual(content._social_deterministic("Austin", "gbp", MON),
                            content._social_deterministic("Austin", "gbp", MON + timedelta(days=7)))
        self.assertTrue(editorial.field_note_problem({"title": "A Texas garden",
                                                     "html": "<script>hidden()</script>"}))

    def test_memorial_review_restricted_and_ip_excluded(self):
        self.put("autumn_memorial", memories=[{"id": "xyz", "name": "Visitor", "message": "Memory",
                                               "ip": "127.0.0.1", "status": "pending"}])
        app = FastAPI()
        app.include_router(memorial.router)
        actor = SimpleNamespace(role=Role.CLIENT_ADMIN)
        app.dependency_overrides[current_user] = lambda: actor
        with patch.object(memorial, "SessionLocal", lambda: Session(self.engine)), TestClient(app) as http:
            url = "/api/memorial/review/"
            self.assertEqual(http.get(url + "pending").status_code, 403)
            self.assertEqual(http.post(url + "xyz/approve").status_code, 403)
            actor.role = Role.OWNER
            pending = http.get(url + "pending")
            self.assertEqual(pending.headers["cache-control"], "private, no-store")
            self.assertNotIn("ip", pending.json()["pending"][0])
            self.assertTrue(http.post(url + "xyz/approve").json()["ok"])
        self.db.expire_all()
        cards, _ = self.snapshot()
        self.assertEqual(cards["autumn"]["evidence"], "recorded")
        self.assertEqual(cards["autumn"]["queued"], 0)
