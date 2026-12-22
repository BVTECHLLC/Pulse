"""Local publishing-app recovery checks. No calls leave the process."""
import io
import os
import unittest
from contextlib import redirect_stdout
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.routes import oauth as routes
from app.core.db import Base
from app.models import AuditLog, OAuthState, OAuthToken, Role, User
from app.services import crypto, env_credentials, google_week, oauth, secure_config

APP = "fixture-publisher-123"
SECRET = "fixture-publishing-secret"
REFRESH = "fixture-grant"
ACCESS = "fixture-access"
BUSINESS = "google_gbp"
SCOPE = "https://www.googleapis.com/auth/business.manage"
GRANT = {"access_token": ACCESS, "refresh_token": REFRESH, "scope": SCOPE, "expires_in": 3600}


class GoogleRecovery(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.db.add(User(id=1, role=Role.OWNER, email="owner@example.invalid", password_hash="unused"))
        self.db.commit()
        self.req = SimpleNamespace(headers={}, client=None, url=SimpleNamespace(scheme="https",
                                  netloc="portal.example.invalid"))
        self.enterContext(patch.dict(oauth._PROVIDERS, {}, clear=True))
        net = self.enterContext(patch("urllib.request.urlopen", side_effect=AssertionError("network")))
        self.addCleanup(net.assert_not_called)

    def load_env(self, **variables):
        with patch.dict(os.environ, variables, clear=True):
            return env_credentials.load(self.db)

    def seed(self, key="gbp", **extra):
        cfg = dict(client_id=APP, client_secret=SECRET)
        cfg.update(extra)
        return secure_config.upsert_platform(self.db, key, "Fixture", "Marketing", cfg)

    def start(self, provider=BUSINESS):
        result = routes._start(self.req, self.db, provider, "connect", 1, "/dashboard")
        params = parse_qs(urlsplit(result.headers["location"]).query)
        self.assertEqual(params["scope"], [SCOPE])
        self.assertEqual(params["access_type"], ["offline"])
        self.assertEqual(params["redirect_uri"],
                         [f"https://portal.example.invalid/api/oauth/{provider}/callback"])
        return params["state"][0]

    def finish(self, state, *, provider=BUSINESS, grant=GRANT, side_effect=None, error=""):
        log = io.StringIO()
        with patch.object(oauth, "exchange_code", return_value=grant, side_effect=side_effect) as exchange:
            with redirect_stdout(log):
                response = routes.callback(provider, self.req, None, state=state, code="fixture-code",
                                           error=error, db=self.db)
        self.exchange = exchange
        self.assertEqual(response.status_code, 302)
        self.db.expire_all()
        dest = response.headers["location"]
        audit = str([r.detail for r in self.db.query(AuditLog)])
        for value in (APP, SECRET, ACCESS, REFRESH, "fixture-code", "DETAIL-MUST-STAY-PRIVATE"):
            self.assertNotIn(value, dest + audit + log.getvalue())
        return dest

    def assert_no_success(self):
        self.assertFalse(self.db.query(AuditLog).filter_by(action="oauth.connected").count())
        self.assertFalse(self.db.query(OAuthToken).count())

    def test_lone_refresh_does_not_mask_next_complete_app_or_migrate_its_grant(self):
        result = self.load_env(GBP_REFRESH_TOKEN="unrelated", google_business_client_id=APP,
                               google_business_client_secret=SECRET)
        self.assertEqual(result["gbp"], ["client_id", "client_secret", "reconnect_required"])
        self.assertEqual(google_week.connection(self.db)["state"], "needs_reauth")
        self.assertNotIn("refresh_token", secure_config.get_platform(self.db, "gbp").config)

    def test_incomplete_mismatched_and_sso_fields_cannot_be_combined(self):
        self.load_env(GBP_CLIENT_ID=APP, GOOGLE_BUSINESS_CLIENT_SECRET=SECRET,
                      GBP_REFRESH_TOKEN=REFRESH, GOOGLE_CLIENT_ID=APP, GOOGLE_CLIENT_SECRET=SECRET)
        self.assertEqual(google_week.connection(self.db)["state"], "missing_credentials")
        self.assertIsNone(secure_config.get_platform(self.db, "gbp"))
        self.seed()
        self.load_env(GBP_REFRESH_TOKEN=REFRESH, GOOGLE_BUSINESS_CLIENT_ID="another-publishing-app",
                      GOOGLE_BUSINESS_CLIENT_SECRET=SECRET, GOOGLE_BUSINESS_REFRESH_TOKEN=REFRESH)
        self.assertEqual(google_week.connection(self.db)["state"], "needs_reauth")

    def test_first_valid_app_and_its_own_token_work_without_overwriting_a_portal_secret(self):
        self.seed()
        self.load_env(GBP_CLIENT_ID="short", GBP_CLIENT_SECRET=SECRET, GBP_REFRESH_TOKEN="unrelated",
                      GOOGLE_BUSINESS_CLIENT_ID=APP, GOOGLE_BUSINESS_CLIENT_SECRET="other-publishing-secret",
                      GOOGLE_BUSINESS_REFRESH_TOKEN=REFRESH)
        client = google_week.client(self.db, need_location=False)
        self.assertEqual(client.client_secret, SECRET)
        self.assertEqual(client.refresh_token, REFRESH)
        self.assertEqual(google_week.connection(self.db)["state"], "select_location")

    def test_override_cannot_reassign_a_stale_grant_even_on_later_boot(self):
        self.seed(refresh_token=REFRESH)
        cfg = dict(PULSE_ENV_CREDS_OVERRIDE="1", GBP_CLIENT_ID="new-publishing-app",
                   GBP_CLIENT_SECRET="new-publishing-secret", GBP_REFRESH_TOKEN=REFRESH)
        for _ in range(2):
            self.load_env(**cfg)
            self.assertEqual(google_week.connection(self.db)["state"], "needs_reauth")
        self.load_env(**dict(cfg, GBP_REFRESH_TOKEN="fresh-operator-supplied-grant"))
        self.assertEqual(google_week.connection(self.db)["state"], "select_location")

    def test_saving_valid_grant_is_atomic_scoped_and_single_use(self):
        self.seed(reconnect_required=True, needs_reauth={"reason": "paused"})
        self.seed("gbp_personal", refresh_token="personal-only")
        state = self.start()
        self.assertEqual(self.finish(state), "/dashboard?tab=settings&panel=gbp&oauth_connected=google_gbp")
        self.assertEqual(google_week.connection(self.db)["state"], "select_location")
        self.assertEqual(google_week.client(self.db, "gbp_personal", need_location=False).refresh_token,
                         "personal-only")
        cfg = secure_config.get_platform(self.db, "gbp").config
        self.assertNotIn("needs_reauth", cfg)
        self.assertNotIn(REFRESH, str(cfg))
        self.assertEqual(secure_config.get_secret(cfg, "refresh_token"), REFRESH)
        saved = self.db.query(OAuthToken).one()
        self.assertEqual(crypto.decrypt(saved.refresh_token_enc), REFRESH)
        self.assertEqual(crypto.decrypt(saved.access_token_enc), ACCESS)
        self.assertEqual(self.db.query(AuditLog).one().action, "oauth.connected")
        self.assertIn("oauth_error=state_expired", self.finish(state))
        self.exchange.assert_not_called()

    def test_personal_callback_and_missing_optional_scope(self):
        self.seed("gbp_personal")
        provider = "google_gbp_personal"
        grant = {k: v for k, v in GRANT.items() if k != "scope"}
        self.assertEqual(self.finish(self.start(provider), provider=provider, grant=grant),
                         "/dashboard?tab=settings&panel=gbp_personal&oauth_connected=google_gbp_personal")
        self.assertIsNone(secure_config.get_platform(self.db, "gbp"))
        self.assertEqual(self.db.query(OAuthToken).one().provider, provider)

    def test_invalid_grants_do_not_clear_existing_holds_or_emit_success(self):
        self.seed(refresh_token="preserved", reconnect_required=True, needs_reauth={"reason": "paused"})
        for grant, expected in ((dict(GRANT, refresh_token=None), "missing_refresh_token"),
                                (dict(GRANT, scope="openid profile"), "insufficient_scope"),
                                (dict(GRANT, access_token=""), "exchange_failed")):
            self.assertIn("oauth_error=" + expected, self.finish(self.start(), grant=grant))
        cfg = secure_config.get_platform(self.db, "gbp").config
        self.assertTrue(cfg["reconnect_required"])
        self.assertTrue(cfg["needs_reauth"])
        self.assertEqual(secure_config.get_secret(cfg, "refresh_token"), "preserved")
        self.assert_no_success()

    def test_cancellation_and_exchange_errors_do_not_reflect_provider_payloads(self):
        self.seed()
        state = self.start()
        self.assertIn("oauth_error=access_denied", self.finish(state, error="access_denied"))
        self.assertIsNone(self.db.get(OAuthState, state))
        self.exchange.assert_not_called()
        self.assertIn("oauth_error=exchange_failed",
                      self.finish(self.start(), error="DETAIL-MUST-STAY-PRIVATE"))
        self.assertIn("oauth_error=invalid_client", self.finish(
            self.start(), side_effect=oauth.TokenError(401, "invalid_client", "DETAIL-MUST-STAY-PRIVATE")))
        self.assert_no_success()

    def test_app_changed_during_consent_or_during_exchange(self):
        self.seed()
        state = self.start()
        self.seed(client_id="another-app-test")
        self.assertIn("oauth_error=app_changed", self.finish(state))
        self.exchange.assert_not_called()
        def switch(*args, **kwargs):
            self.seed()
            return GRANT
        self.assertIn("oauth_error=app_changed", self.finish(self.start(), side_effect=switch))
        self.assert_no_success()

    def test_failed_transaction_keeps_old_vault_and_never_claims_success(self):
        self.seed(refresh_token="preserved", reconnect_required=True)
        state = self.start()
        with patch.object(routes.audit, "record", side_effect=RuntimeError("DETAIL-MUST-STAY-PRIVATE")):
            self.assertIn("oauth_error=save_failed", self.finish(state))
        cfg = secure_config.get_platform(self.db, "gbp").config
        self.assertEqual(secure_config.get_secret(cfg, "refresh_token"), "preserved")
        self.assertTrue(cfg["reconnect_required"])
        self.assert_no_success()

    def test_other_provider_token_storage_unchanged(self):
        row = routes._store_token(self.db, "linkedin", {"access_token": ACCESS},
                                  user_id=1, email="staff@example.invalid")
        self.assertEqual(row.provider, "linkedin")
        self.assertEqual(crypto.decrypt(row.access_token_enc), ACCESS)
        self.assertIsNone(row.refresh_token_enc)
        self.assertIsNone(secure_config.get_platform(self.db, "gbp"))
