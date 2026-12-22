"""Old QR codes still work. Never forward an address, token or destination."""
from unittest import TestCase
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes import observe_public as guide


class ObservationGuide(TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(guide.router)
        self.client = self.enterContext(TestClient(app, follow_redirects=False))

    def test_original_url_and_slashless_both_drop_queries(self):
        for url in ("/observe/", "/observe"):
            r = self.client.get(url+"?token=ignore-me&next=https://untrusted.test/",
                                headers={"Host": "untrusted.test"})
            self.assertEqual(r.status_code, 302)
            self.assertEqual(r.headers["location"], "https://jordanpolasek.com/observe/")
            self.assertIn("no-store", r.headers["cache-control"])
            self.assertIn("noindex", r.headers["x-robots-tag"])
            self.assertEqual(r.headers["referrer-policy"], "no-referrer")
            self.assertNotIn("set-cookie", r.headers)
            self.assertEqual(r.content, b"")

    def test_no_post(self):
        self.assertEqual(self.client.post("/observe/").status_code, 405)
