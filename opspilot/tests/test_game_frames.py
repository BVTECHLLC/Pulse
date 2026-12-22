"""Run from opspilot with python -m unittest discover -s tests -p test_game_frames.py."""
import json
from pathlib import Path
import re
import unittest

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.testclient import TestClient

from app.services.game_frames import game_response

GAMES = Path(__file__).resolve().parents[1] / "games"
PAGES = {
    "/arcade/lumina/": ("lumina", "lumina/vale"),
    "/arcade/lumina/accord/": ("lumina", "lumina/accord/dist"),
    "/arena/": ("arena", "arena-web"),
    "/kart/": ("kart", "volt-rush/dist"),
    "/graveyard-shift/": ("graveyard", "graveyard-3d"),
    "/graveyard-shift-beta/": ("graveyard", "graveyard-shift-beta"),
}

app = FastAPI()


@app.middleware("http")
async def record_parent(request: Request, call_next):
    response, parent = await game_response(request, call_next)
    response.headers["x-test-parent"] = parent or "DENY"
    return response


@app.api_route("/{path:path}", methods=["GET", "HEAD", "POST"])
async def game(request: Request, path: str):
    if "if-none-match" in request.headers or "if-modified-since" in request.headers:
        return HTMLResponse("", status_code=304)
    if "login" in request.query_params:
        return HTMLResponse("<head></head><body>Login</body>")
    folder = PAGES.get("/" + path, PAGES["/kart/"])[1]
    file = GAMES / folder / "index.html"
    mode = request.query_params.get("mode")
    if mode in ("error", "asset"):
        return HTMLResponse(file.read_bytes(), status_code=502 if mode == "error" else 200,
                            media_type="application/json" if mode == "asset" else "text/html")
    return FileResponse(file, headers={"X-Frame-Options": "DENY"})


class GameFrameTests(unittest.TestCase):
    def setUp(self):
        self.client = self.enterContext(TestClient(app))

    def test_real_pages(self):
        for path, (host, _) in PAGES.items():
            with self.subTest(path=path):
                r = self.client.get(path + "?room=PrivateRoom", headers={
                    "If-None-Match": '"old"', "If-Modified-Since": "Fri, 01 Jan 2027 00:00:00 GMT",
                    "Origin": "https://untrusted.example", "Host": "untrusted.example",
                })
                self.assertEqual(r.status_code, 200)
                if host in ("arena", "graveyard"):
                    # Retired pages are inert links back to the public catalog.
                    # No frame permission, game imports or game metadata remain.
                    self.assert_denied(r)
                    self.assertIn("This game is offline", r.text)
                    self.assertIn('href="https://bvtech.org/arcade/"', r.text)
                    self.assertIn('content="noindex,follow"', r.text)
                    self.assertNotIn("<script", r.text)
                    self.assertNotIn("PrivateRoom", r.text)
                    continue
                self.assertEqual(r.headers["x-test-parent"], f"https://{host}.bvtech.org")
                self.assertEqual(int(r.headers["content-length"]), len(r.content))
                for header in ("etag", "last-modified", "x-frame-options"):
                    self.assertNotIn(header, r.headers)
                self.assertEqual(r.text.count("bv:ready"), 1)
                self.assertNotIn("PrivateRoom", r.text)
                self.assertNotIn("untrusted.example", r.text)
                canonical = "https://portal.bvtech.org" + path
                self.assertEqual(r.text.count("<title>"), 1)
                if host == "lumina":
                    source = (GAMES / PAGES[path][1] / "index.html").read_text(encoding="utf-8")
                    game_title = re.search(r"<title>(.*?)</title>", source).group(1)
                    self.assertIn(f"<title>{game_title}</title>", r.text)
                    self.assertIn(f'<meta property="og:title" content="{game_title}">', r.text)
                self.assertEqual(r.text.count('<meta name="description"'), 1)
                self.assertEqual(r.text.count('rel="canonical"'), 1)
                self.assertIn(f'<link rel="canonical" href="{canonical}">', r.text)
                self.assertIn(f'<meta property="og:url" content="{canonical}">', r.text)
                fallback = r.text.split("<noscript>", 1)[1].split("</noscript>", 1)[0]
                for url in ("https://bvtech.org/arcade/", "https://bvtech.org/academy/"):
                    self.assertIn(f'href="{url}"', fallback)
                if path.endswith("-beta/"):
                    self.assertIn('content="noindex,follow"', r.text)
                    self.assertNotIn("application/ld+json", r.text)
                else:
                    self.assertNotIn("noindex", r.text)
                    data = re.search(r'<script type="application/ld\+json">(.*?)</script>', r.text)
                    game = json.loads(data.group(1))
                    self.assertEqual(game["url"], canonical)
                    self.assertEqual(game["@type"], "VideoGame")
                    self.assertIn(game["name"], fallback)
                    self.assertIn(game["description"], fallback)

    def test_every_other_document_denied(self):
        for path in ("/", "/login", "/api/oauth/google/login", "/api/auth/login",
                     "/academy", "/arcade/lumina/api/me", "/arcade/lumina/ws",
                     "/kart/index.html", "/kart/health", "/kart/extra/", "/arena%2F",
                     "/arena/?login", "/arena/?mode=asset", "/arena/?mode=error"):
            with self.subTest(path=path):
                self.assert_denied(self.client.get(path))
        self.assert_denied(self.client.head("/kart/"))
        self.assert_denied(self.client.post("/kart/"))
        self.assert_denied(self.client.get("/kart/", headers={"Range": "bytes=0-100"}))

    def assert_denied(self, r):
        self.assertEqual(r.headers["x-test-parent"], "DENY")
        self.assertNotIn("bv:ready", r.text)
        self.assertNotIn('rel="canonical"', r.text)
