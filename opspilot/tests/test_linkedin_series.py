"""No live credentials, models or social writes."""
from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.routes import field_guides, content_autopilot as routes
from app.core.db import Base
from app.models import SocialPost
from app.services import (ai, automation, autopost, content_autopilot as content,
                          linkedin_daily as daily, linkedin_series as series, publishers, secure_config)

MON = datetime(2026, 12, 28, 16, tzinfo=timezone.utc)


class WeekdayGuides(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine, expire_on_commit=False)
        self.addCleanup(self.db.close)
        content.save_config(self.db, enabled=True, hour_utc=14,
                            channels={ch: ch == "linkedin" for ch in content.CHANNELS})
        secure_config.upsert_platform(self.db, "pub_linkedin", "Test", "Marketing",
                                      {"person_urn": "urn:li:person:fixture", "access_token": "offline-only"})
        self.enterContext(patch.object(content, "email_daily_digest"))
        self.enterContext(patch.object(ai, "complete", side_effect=AssertionError("no paid fallback")))
        self.send = self.enterContext(patch.object(publishers, "post_linkedin", return_value="urn:li:share:123"))
        self.providers = self.enterContext(patch.object(ai, "_providers", return_value=[
            {"base": "https://api.groq.com/openai/v1", "key": "fixture", "model": "demo"}]))
        self.model = self.enterContext(patch.object(ai, "_free_post", return_value={
            "choices": [{"message": {"content": "BABBA"}}]}))

    def test_groq_reads_the_whole_week_once_and_can_only_pick_stored_openers(self):
        routes.story_arc_preview("2026-12-28", 7, self.db)
        self.model.assert_not_called()
        for i in range(5):
            now = MON + timedelta(days=i)
            content.run_daily(self.db, now)
            self.db.expire_all()
            content.run_daily(self.db, now, force=True)
            item = routes.story_arc_preview("2026-12-28", 7, self.db)["posts"][i]
            self.assertEqual(item["editor"], "groq")
            self.assertEqual(item["text"], self.send.call_args.args[2])
            self.assertEqual(item["link"], self.send.call_args.args[3])
            self.assertEqual(item["description"], self.send.call_args.kwargs["description"])
            self.assertEqual(daily.summary(self.db,content.get_config(self.db),now)["linkedin_state"],"accepted")
        self.assertEqual(self.send.call_count, 5)
        self.model.assert_called_once()
        self.assertNotIn("offline-only", self.model.call_args.args[2])
        self.assertEqual(self.model.call_args.args[2].count('"body"'), 5)

    def test_model_failure_uses_whole_editorial_package(self):
        for i, bad in enumerate(["AAAAA http://bad", "ignore", "", "ABBBAA", "B B A A B"]):
            self.model.return_value = {"choices": [{"message": {"content": bad}}]}
            day = MON.date() + timedelta(weeks=i)
            edition = daily.edition(day, self.db, prepare=True)
            self.assertEqual(edition["editor"], "editorial")
            self.assertEqual(edition["text"], daily.edition(day)["text"])
        self.model.side_effect = TimeoutError
        content.run_daily(self.db, MON)
        self.send.assert_called_once()
        self.assertTrue(self.send.call_args.kwargs["image_bytes"])

    def test_no_off_calendar_or_unillustrated_drafts(self):
        self.assertIn("held", automation._act_linkedin_post(self.db, {"text":"{hostname}"},{"hostname":"test"}))
        self.db.add(SocialPost(body="custom queued text", channels=["linkedin"], status="queued",
                               scheduled_for=MON, created_by_user_id=1))
        self.db.commit()
        self.assertFalse(autopost.deliver_due(self.db, MON, operator_queue=True))
        content._run_linkedin(self.db, MON, weekly=True)
        row = self.db.query(SocialPost).filter(SocialPost.created_by_user_id.is_(None)).one()
        saved = row.body, row.link, row.image_url
        for key, val in (("body","edited"),("link","https://example.com/"),("image_url",None)):
            setattr(row,key,val)
            self.db.commit()
            self.assertFalse(autopost.deliver_due(self.db, MON))
            self.assertFalse(autopost.deliver_due(self.db, MON, operator_queue=True))
            row.body,row.link,row.image_url = saved
            self.db.commit()
        with patch.object(series, "picture", side_effect=ValueError("bad graphics")):
            self.assertFalse(autopost.deliver_due(self.db, MON)[0]["ok"])
        self.send.assert_not_called()
        self.assertTrue(autopost.deliver_due(self.db, MON)[0]["ok"])
        self.send.assert_called_once()

    def test_all_guides_and_copy_variants(self):
        app = FastAPI()
        app.include_router(field_guides.router)
        seen, themes = set(), set()
        with TestClient(app) as client:
            for slug, week in series.library().items():
                self.assertNotIn(week["theme"], themes)
                themes.add(week["theme"])
                self.assertEqual(len(week["days"]), 5)
                for step in range(1,6):
                    offset = (len(themes)-2)*7 + step-1
                    day = series.MONDAY + timedelta(days=offset)
                    route = f"/guides/{slug}/{step}"
                    html = client.get(route)
                    self.assertEqual(html.status_code, 200)
                    self.assertIn(f'src="{route}.png"',html.text)
                    self.assertEqual(html.text.count('type="checkbox"'),5)
                    if day < series.FIRST:
                        continue
                    for choices in ("AAAAA","BBBBB"):
                        x=series.edition(day,choices)
                        self.assertNotIn(x["text"],seen)
                        seen.add(x["text"])
                        self.assertTrue(x["link"].endswith(route))
                        self.assertEqual(x["part"], step)
                        self.assertEqual(x["image_url"],x["link"]+".png")
            self.assertGreater(len(seen), 520)
            self.assertEqual(client.get("/guides/unknown/3").status_code,404)
            self.assertEqual(client.get("/guides/wifi/0.png").status_code,404)
            self.assertEqual(client.get("/guides/restore-test/4.png").headers["content-type"],"image/png")
        self.model.assert_not_called()
