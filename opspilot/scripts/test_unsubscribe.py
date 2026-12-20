"""Offline route tests with synthetic data only. Run python scripts/test_unsubscribe.py."""
import base64
import hashlib
import hmac
import re
import secrets
import sys
import unittest
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

# Isolated package aliases exercise the production routes, templates, crypto,
# and middleware without importing the application or opening its database.
root = Path(__file__).resolve().parents[1] / "app"


def module(path, **kwargs):
    obj = ModuleType(path)
    obj.__path__ = [str(root.joinpath(*path.split(".")[1:]))]
    vars(obj).update(kwargs)
    sys.modules[path] = obj
    return obj


for part in ["_offline_opt", "_offline_opt.api", "_offline_opt.api.routes",
             "_offline_opt.core", "_offline_opt.services"]:
    module(part)
settings = SimpleNamespace(SECRET_KEY=secrets.token_hex(), APP_NAME="Demo",
                           APP_VERSION="test", PUBLIC_BASE_URL="https://example.test")
module("_offline_opt.core.config", get_settings=lambda: settings)
db = MagicMock()
db.get_bind().dialect.name = "sqlite"
module("_offline_opt.core.db", get_db=lambda: db, SessionLocal=lambda: db)
store = module("_offline_opt.services.secure_config", get_platform=MagicMock(), upsert_platform=MagicMock())
module("_offline_opt.services.captcha", verify=lambda data:(True, None))
module("_offline_opt.services.email_guard", check=lambda email:(True, None))
module("_offline_opt.services.crm", log_activity=MagicMock())
models = module("_offline_opt.models", CrmContact=MagicMock(email="email"), Notification=MagicMock())

from _offline_opt.api.routes import public_tools, ui
from _offline_opt.core.request_guard import RequestGuard
from _offline_opt.services import suppression

app = FastAPI()
app.include_router(ui.router)
app.include_router(public_tools.router)
app.add_middleware(RequestGuard)
address = "member+sample@example.test"
path = "/api/public-tools/unsubscribe"
one = path + "/oneclick"


class PublicUnsubscribe(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app, follow_redirects=False)
        self.addCleanup(self.client.close)
        self.row = SimpleNamespace(config={})
        store.get_platform.return_value = self.row
        store.upsert_platform.reset_mock()
        store.upsert_platform.side_effect = lambda *args: setattr(self.row, "config", args[-1])
        self.token = suppression.token_for(address)
        db.reset_mock()
        db.query.return_value.filter.return_value.first.return_value = None
        models.CrmContact.reset_mock()
        public_tools._RATE.clear()
        public_tools._LEAD_RATE.clear()

    def test_original_and_new_links_are_private_and_get_is_read_only(self):
        encoded = base64.urlsafe_b64encode(address.encode()).decode().rstrip("=")
        mac = hmac.new(settings.SECRET_KEY.encode(), ("unsub:"+address).encode(), hashlib.sha256)
        legacy = encoded+"."+mac.hexdigest()[:20]
        for value in (legacy,self.token):
            self.assertEqual(suppression.email_from_token(value),address)
            page = self.client.get("/unsubscribe", params={"e":value})
            self.assertEqual(page.status_code,200)
            self.assertIn("no-store",page.headers["cache-control"])
            self.assertIn('method="post"',page.text)
            self.assertNotIn("<script",page.text)
            self.assertNotIn(address,page.text)
            self.assertNotIn(encoded,page.text)
            self.assertNotIn('type="email"',page.text)
            self.assertFalse(self.row.config)
        code = re.search('name="token" value="([^"]+)"', page.text)[1]
        result = self.client.post("/unsubscribe",data={"token":code})
        self.assertIn("You're unsubscribed",result.text)
        self.assertNotIn(address,result.text)
        self.assertTrue(suppression.is_suppressed(db,address.upper()))

    def test_native_post_encodings_and_idempotency(self):
        url = one+"?token="+self.token
        self.assertEqual(self.client.get(url).status_code,405)
        self.assertFalse(self.row.config)
        for args in ({"data":{"List-Unsubscribe":"One-Click"}},
                     {"files":{"List-Unsubscribe":(None,"One-Click")}}, {}):
            r = self.client.post(url,**args)
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(r.json(),{"ok":True})
            self.assertNotIn("location",r.headers)
        self.assertEqual(store.upsert_platform.call_count,1)
        self.assertTrue(suppression.is_suppressed(db,address))

    def test_no_files_or_oversized_posts_and_no_bad_token_fallback(self):
        url = one+"?token="+self.token
        for args in ({"data":{"List-Unsubscribe":"No"}},
                     {"files":{"List-Unsubscribe":("payload.txt","One-Click")}}):
            self.assertEqual(self.client.post(url,**args).status_code,400)
        self.assertEqual(self.client.post(url,content=b"a"*8200).status_code,413)
        self.assertEqual(self.client.post(path,files={"f":("x","y")}).status_code,415)
        self.assertEqual(self.client.post(one+"?token=invalid").status_code,400)
        self.assertEqual(self.client.post(path,json={"token":"broken","email":address}).status_code,400)
        self.assertFalse(self.row.config)

    def test_manual_form_and_legacy_api_never_echo_addresses(self):
        r = self.client.post("/unsubscribe",data={"email":address.upper()})
        self.assertEqual(r.status_code,200)
        self.assertNotIn(address,r.text.lower())
        r = self.client.post(path,json={"email":address},headers={"Origin":"https://bvtech.org"})
        self.assertEqual(r.headers["access-control-allow-origin"],"https://bvtech.org")
        self.assertEqual(r.json()["ok"],True)
        self.assertNotIn(address,r.text)
        self.assertEqual(store.upsert_platform.call_count,1)
        self.assertEqual(self.client.post("/unsubscribe",data={"email":"invalid"}).status_code,400)

    def test_storage_failure_never_claims_success(self):
        store.upsert_platform.side_effect = RuntimeError("fixture")
        r = self.client.post("/unsubscribe",data={"token":self.token})
        self.assertEqual(r.status_code,503)
        self.assertNotIn("You're unsubscribed",r.text)
        self.assertNotIn(address,r.text)
        self.assertIn('name="token"',r.text)

    def test_postgres_lock_before_writes(self):
        with patch.object(db.get_bind().dialect,"name","postgresql"):
            self.assertTrue(suppression.suppress(db,address))
            self.assertIn("pg_advisory_xact_lock",str(db.execute.call_args.args[0]))

    def test_tool_report_never_reactivates_an_address(self):
        def submit(extra):
            data = {"email":address,"tool":"Requested report",**extra}
            reply = self.client.post("/api/public-tools/lead",json=data)
            self.assertTrue(reply.json()["ok"],reply.text)
            self.assertFalse(reply.json()["emailed"])
        submit({})
        self.assertTrue(models.CrmContact.call_args.kwargs["do_not_contact"])
        submit({"consent":True})
        self.assertFalse(models.CrmContact.call_args.kwargs["do_not_contact"])
        self.assertEqual(models.CrmContact.call_args.kwargs["status"],"review")
        suppression.suppress(db,address)
        submit({"consent":True})
        self.assertTrue(models.CrmContact.call_args.kwargs["do_not_contact"])
        existing = SimpleNamespace(status="unsubscribed",do_not_contact=True)
        db.query.return_value.filter.return_value.first.return_value = existing
        submit({"consent":True})
        self.assertEqual(existing.status,"unsubscribed")
        self.assertTrue(existing.do_not_contact)


if __name__ == "__main__":
    unittest.main()
