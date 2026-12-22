"""Exercise Google delivery via the real local queues, with all network calls mocked."""
import io
import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from urllib.error import HTTPError

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.db import Base
from app.models import OAuthToken, SocialPost
from app.services import (autopost, content_autopilot as content, crypto, gbp, google_week,
                          publication_board, secure_config)

MON = datetime(2026, 12, 21, 16, tzinfo=timezone.utc)
POST = {"name": "accounts/1/locations/2/localPosts/23", "state": "LIVE",
        "searchUrl": "https://www.google.com/search?q=bvtech"}
MATCH = {"account": "accounts/1", "location": "locations/2", "title": "BVTech, LLC"}
CREDS = dict(client_id="fixture-client-id", client_secret="fixture-secret", refresh_token="fixture-refresh")
LOCATION = dict(account_name="accounts/1", location_name="locations/2")


class WeeklyGoogle(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("app.services.google_native.NATIVE_SLOTS", ()))
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        content.save_config(self.db, enabled=True, hour_utc=14,
                            channels={c: c == "gbp" for c in content.CHANNELS})
        self.network = self.enterContext(patch("urllib.request.urlopen", side_effect=AssertionError("network")))
        self.enterContext(patch.object(content, "email_daily_digest"))
        self.enterContext(patch.object(content.ai, "complete", return_value=""))
        self.read = self.enterContext(patch.object(gbp.GBPClient, "recent_posts", return_value=[]))
        self.locate = self.enterContext(patch.object(gbp.GBPClient, "list_locations", return_value=[MATCH]))
        self.post = self.enterContext(patch.object(gbp.GBPClient, "create_post", return_value=POST))

    def connect(self, **fields):
        secure_config.upsert_platform(self.db, "gbp", "Test", "Test", fields)

    def status(self):
        return google_week.status(self.db)["google_state"]

    def run_at(self, tick):
        result = content.run_daily(self.db, tick)
        self.network.assert_not_called()
        return result

    def test_catch_up_after_reconnect_weekly_spacing_and_live_receipt(self):
        self.run_at(MON)
        self.assertEqual(self.status(), "missing_credentials")
        self.connect(**CREDS)
        self.locate.return_value = [dict(MATCH, title="Unrelated", location="locations/3"), MATCH]
        tue = MON + timedelta(days=1)
        self.assertEqual(self.run_at(tue)["delivered"], 1)
        self.assertEqual(self.status(), "live")
        self.assertEqual(self.db.query(SocialPost).one().status, "posted")
        self.assertEqual(self.locate.call_count, 1)
        card = next(c for c in publication_board.snapshot(self.db, tue)["channels"] if c["key"] == "gbp")
        self.assertEqual(card["public_url"], POST["searchUrl"])
        self.assertEqual(card["google_state"], "live")
        self.assertNotIn("fixture", json.dumps(card))
        for i in range(2, 8):
            self.run_at(MON + timedelta(days=i))
        self.post.assert_called_once()
        self.assertEqual(self.run_at(tue + timedelta(days=7))["delivered"], 1)
        self.assertEqual(self.post.call_count, 2)

    def test_processing_is_not_live_and_does_not_repeat(self):
        self.connect(**CREDS, **LOCATION)
        self.post.return_value = dict(POST, state="PROCESSING")
        self.assertEqual(self.run_at(MON)["delivered"], 0)
        self.assertEqual(self.status(), "processing")
        self.assertEqual(self.db.query(SocialPost).one().status, "publishing")
        self.assertIsNone(autopost._last_posted_channel(self.db, google_week.CHANNEL))
        with patch.object(gbp.GBPClient, "get_post", return_value=POST) as get:
            self.run_at(MON + timedelta(minutes=16))
            get.assert_called_once_with(POST["name"])
        self.assertEqual(self.status(), "live")
        self.assertEqual(self.db.query(SocialPost).one().status, "posted")
        self.post.assert_called_once()

    def test_lost_response_matches_only_recent_exact_body_on_same_profile(self):
        self.connect(**CREDS, **LOCATION)
        self.post.side_effect = TimeoutError("DO NOT LEAK")
        self.run_at(MON)
        self.assertEqual(self.status(), "unconfirmed")
        self.assertNotIn("DO NOT LEAK", self.db.query(SocialPost).one().result)
        body = self.post.call_args.args[0]
        self.read.return_value = [dict(POST, summary=body, createTime=(MON - timedelta(days=7)).isoformat())]
        self.run_at(MON + timedelta(hours=1))
        self.assertEqual(self.status(), "unconfirmed")
        self.read.return_value = [dict(POST, summary=body, createTime=MON.isoformat())]
        self.run_at(MON + timedelta(hours=2))
        self.assertEqual(self.status(), "live")
        self.post.assert_called_once()

    def test_ambiguous_location_never_auto_selected(self):
        self.connect(**CREDS)
        self.locate.return_value = [MATCH, dict(MATCH, location="locations/3")]
        self.run_at(MON)
        self.assertEqual(self.status(), "select_location")
        self.post.assert_not_called()
        self.connect(**LOCATION)
        self.run_at(MON + timedelta(minutes=5))
        self.post.assert_called_once()

    def test_missing_receipt_stays_unconfirmed(self):
        self.connect(**CREDS, **LOCATION)
        self.post.return_value = {}
        self.run_at(MON)
        self.run_at(MON + timedelta(days=8))
        self.assertEqual(self.status(), "unconfirmed")
        self.post.assert_called_once()

    def test_manual_google_update_consumes_slot_without_our_receipt(self):
        self.connect(**CREDS, **LOCATION)
        self.read.return_value = [dict(POST, createTime=MON.isoformat())]
        self.run_at(MON)
        self.run_at(MON + timedelta(days=2))
        self.post.assert_not_called()
        self.assertIsNone(autopost._last_posted_channel(self.db, google_week.CHANNEL))

    def test_rejected_does_not_retry_and_permission_failures_do_not_leak(self):
        self.connect(**CREDS, **LOCATION)
        self.post.return_value = dict(POST, state="REJECTED")
        self.run_at(MON)
        self.run_at(MON + timedelta(days=2))
        self.assertEqual(self.status(), "rejected")
        self.post.assert_called_once()
        self.assertEqual(self.db.query(SocialPost).one().status, "failed")
        for status, expected in ((403, "permission"), (429, "rate_limited"), (401, "needs_reauth")):
            err = HTTPError("url", status, "test", {}, io.BytesIO(b'{"error":{"message":"LEAK"}}'))
            result = gbp._failure(err, "API")
            self.assertEqual(result.state, expected)
            self.assertNotIn("LEAK", str(result))

    def test_never_uses_client_tokens_or_unrelated_google_account(self):
        self.connect(client_id="fixture-client-id", client_secret="fixture-secret", **LOCATION)
        self.db.add(OAuthToken(provider="google_gbp", client_id=54, access_token_enc="irrelevant",
                               refresh_token_enc=crypto.encrypt("test-refresh")))
        self.db.commit()
        self.assertEqual(self.status(), "needs_reauth")
        self.assertIsNone(autopost._gbp_poster(self.db))
        self.db.add(OAuthToken(provider="google_gbp", access_token_enc="irrelevant",
                               refresh_token_enc=crypto.encrypt("real-refresh")))
        self.db.commit()
        self.assertEqual(google_week.client(self.db).refresh_token, "real-refresh")
        c = gbp.GBPClient("id", "secret", "token", "accounts/42", "accounts/1/locations/2")
        with self.assertRaises(gbp.GBPError):
            c._parent()

    def test_blank_legacy_form_preserves_oauth_and_changing_app_retires_old_grant(self):
        self.connect(**CREDS, **LOCATION)
        from app.api.routes import gbp as routes
        from app.models import Role
        from types import SimpleNamespace
        request = SimpleNamespace(headers={}, client=None)
        user = SimpleNamespace(role=Role.OWNER, email="test@example.invalid", id=1)
        with patch.object(routes.audit, "record"):
            out = routes.save_settings(
                routes.GBPSettingsIn(client_id="  ", client_secret="", refresh_token="",
                                     account_name="", location_name="locations/6"),
                request, db=self.db, user=user)
            self.assertTrue(out["configured"])
            self.assertEqual(google_week.client(self.db)._parent(), "accounts/1/locations/6")
            out = routes.save_settings(
                routes.GBPSettingsIn(client_id="another-client-id", client_secret="another-secret"),
                request, db=self.db, user=user)
            self.assertFalse(out["configured"])
        self.assertEqual(self.status(), "needs_reauth")
        self.run_at(MON)
        self.read.assert_not_called()
        self.post.assert_not_called()

    def test_saved_grant_without_app_shows_missing_field_across_settings(self):
        from app.api.routes import oauth as oauth_routes, setup
        from types import SimpleNamespace
        self.connect(client_secret=CREDS["client_secret"])
        self.db.add(OAuthToken(provider="google_gbp", access_token_enc="irrelevant",
                               refresh_token_enc=crypto.encrypt("real-refresh")))
        self.db.commit()
        request = SimpleNamespace(headers={}, url=SimpleNamespace(scheme="https", netloc="localhost"))
        data = oauth_routes.connections(request, db=self.db, user=None)
        info = next(i for i in data["connections"] if i["key"] == "google_gbp")
        self.assertFalse(info["app_configured"])
        self.assertFalse(info["connected"])
        self.assertIn("client ID", info["next_action"])
        self.assertNotIn("client secret", info["next_action"])
        tile = setup._connector_readiness(self.db, {"key": "gbp"}, True)
        self.assertEqual(tile["state"], "missing")
        self.assertEqual(tile["next_action"], info["next_action"])
        self.assertEqual(google_week.status(self.db)["blocker"], info["next_action"])

    def test_environment_does_not_mix_apps_or_use_unrelated_sso(self):
        from app.services import env_credentials
        self.connect(client_id=CREDS["client_id"])
        env = {"GBP_CLIENT_ID":"unrelated-app", "GBP_CLIENT_SECRET":"unrelated-secret",
               "GOOGLE_CLIENT_ID":"unrelated-app", "GOOGLE_CLIENT_SECRET":"unrelated-secret"}
        with patch.dict("os.environ", env, clear=True):
            env_credentials.load(self.db)
        self.assertFalse(google_week.connection(self.db)["app_configured"])
        env = {"GBP_CLIENT_ID":CREDS["client_id"], "GBP_CLIENT_SECRET":CREDS["client_secret"]}
        with patch.dict("os.environ", env, clear=True):
            env_credentials.load(self.db)
        self.assertTrue(google_week.connection(self.db)["app_configured"])
        self.assertFalse(google_week.connection(self.db)["authorized"])

    def test_permission_recovery_preserves_existing_draft_and_backoff(self):
        self.connect(**CREDS, **LOCATION)
        self.post.side_effect = gbp.GBPError("Do not leak", state="permission")
        self.run_at(MON)
        self.assertEqual(self.status(), "permission")
        self.run_at(MON + timedelta(minutes=20))
        self.post.assert_called_once()
        self.post.side_effect = None
        self.run_at(MON + timedelta(minutes=65))
        self.assertEqual(self.status(), "live")
        self.assertEqual(self.db.query(SocialPost).count(), 1)
        self.assertEqual(self.post.call_count, 2)


class ProviderHistory(unittest.TestCase):
    def test_page_tokens_are_encoded_and_a_truncated_list_does_not_prove_no_posts(self):
        client = gbp.GBPClient("id", "secret", "refresh", "accounts/1", "locations/2")
        page = {"nextPageToken": "secret&cursor"}
        with patch.object(client, "_api", side_effect=[page, {"localPosts": [POST]}]) as api:
            self.assertEqual(client.recent_posts(), [POST])
            self.assertIn("pageToken=secret%26cursor", api.call_args.args[1])
        with patch.object(client, "_api", return_value=page):
            with self.assertRaises(gbp.GBPError):
                client.recent_posts()
