"""Let each game run under its own trusted wrapper without changing its origin."""
from __future__ import annotations

import json
import re
from html import escape

from starlette.requests import Request
from starlette.responses import Response

# Exact game documents only. No ancestor, link or target origin comes from headers,
# referrers or URL parameters. All auth, APIs and sockets stay on the portal.
_GAMES = {
    "/arcade/lumina/": ("https://lumina.bvtech.org", "/", b'src="./game.js"'),
    "/arcade/lumina/accord/": ("https://lumina.bvtech.org", "/accord/", b'src="./game.js"'),
    "/kart/": ("https://kart.bvtech.org", "/", b'src="/kart/assets/'),
    "/arena/": ("https://arena.bvtech.org", "/", b'src="/graveyard-shift/assets/index-'),
    "/graveyard-shift/": ("https://graveyard.bvtech.org", "/", b'src="/graveyard-shift/assets/'),
    "/graveyard-shift-beta/": ("https://graveyard.bvtech.org", "/beta/", b'src="/graveyard-shift-beta/assets/'),
}
_LINKS = {path: game[:2] for path, game in _GAMES.items()}

# Keep this outside generated game bundles so a rebuild cannot undo the public
# metadata. The wrapper and the game share one canonical, on the save origin.
_COPY = {
    "/arcade/lumina/": (
        "Realm of Lumina · Midnight Passage · v6.0.0",
        "Sail north to Bellspire Castle, fend off pirates and rescue the clockmaker in this 3D browser RPG for adults aged 18 and older."),
    "/arcade/lumina/accord/": (
        "Lumina · Grand Voyage · Midnight Passage · v6.0.0",
        "Choose a ship, explore the northern shoals and battle the Blackwake corsairs in this 3D browser adventure for adults aged 18 and older."),
    "/arena/": (
        "Breach Protocol · Blood Moon",
        "Hold three seals against the horde, evolve weapons and defeat the Gravekeeper in this free 3D survival game."),
    "/kart/": (
        "VOLT RUSH · World Tour",
        "Choose from 12 drivers including Autumn and Sonny. Tune your kart, race on 12 circuits and watch friends finish in private or public rooms."),
    "/graveyard-shift/": (
        "Graveyard Shift: Reanimated",
        "Choose your survivor, evolve weapons and battle the undead until dawn in this 3D survival game."),
    "/graveyard-shift-beta/": (
        "Graveyard Shift: Reanimated Beta",
        "Try the preview build of Graveyard Shift: Reanimated and fight to survive the night."),
}

_HEAD_FIELDS = re.compile(
    br'<title\b[^>]*>.*?</title>|'
    br'<meta\b[^>]*\b(?:name|property)=["\'](?:description|(?:og|twitter):(?:title|description|url|type|card|site_name|image))["\'][^>]*>|'
    br'<link\b[^>]*\brel=["\']canonical["\'][^>]*>', re.I | re.S)


def _game_document(path: str, body: bytes) -> bytes:
    if path in ("/arena/", "/graveyard-shift/", "/kart/"):
        # Native clients load only the game's own assets. Keep the ES module
        # and host bridge executable without a separate edge loader script.
        body = body.replace(b'<script type="module"', b'<script data-cfasync="false" type="module"')
        body = body.replace(b"<script>", b'<script data-cfasync="false">')
    name, description = _COPY[path]
    title = escape(name) + " | BVTech Arcade"
    desc = escape(description)
    url = "https://portal.bvtech.org" + path
    image = ("https://portal.bvtech.org/kart/art/crossover.webp"
             if path == "/kart/" else "https://portal.bvtech.org/arena/blood-moon.webp"
             if path == "/arena/" else "https://bvtech.org/assets/img/og-image.jpg")
    metadata = (
        f'<title>{title}</title><meta name="description" content="{desc}">'
        f'<link rel="canonical" href="{url}">'
        '<meta property="og:type" content="website"><meta property="og:site_name" content="BVTech Arcade">'
        f'<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">'
        f'<meta property="og:url" content="{url}"><meta name="twitter:card" content="summary_large_image">'
        f'<meta property="og:image" content="{image}">'
    )
    if path == "/graveyard-shift-beta/":
        metadata += '<meta name="robots" content="noindex,follow">'
    else:
        game = {"@context": "https://schema.org", "@type": "VideoGame", "@id": url + "#game",
                "url": url, "name": name, "description": description, "gamePlatform": "Web browser",
                "publisher": {"@type": "Organization", "@id": "https://bvtech.org/#org",
                              "name": "BVTech LLC", "url": "https://bvtech.org/"}}
        data = json.dumps(game, separators=(",", ":")).replace("<", "\\u003c")
        metadata += f'<script type="application/ld+json">{data}</script>'
    head, end, rest = body.partition(b"</head>")
    # The canvas games can otherwise leave a blank, unscrollable page with JS off.
    fallback = (
        '<noscript><section style="position:fixed;inset:0;z-index:2147483647;overflow:auto;'
        'padding:6vw;background:#101b29;color:#fff;font:1rem/1.6 system-ui">'
        f'<h1>{escape(name)}</h1><p>{desc}</p><p>Enable JavaScript and reload this page to play.</p>'
        '<nav><a style="color:#89e4ff" target="_top" href="https://bvtech.org/arcade/">Browse BVTech Arcade</a>'
        ' · <a style="color:#89e4ff" target="_top" href="https://bvtech.org/academy/">Visit Cyber Academy</a>'
        '</nav></section></noscript>'
    )
    rest = rest.replace(b"</body>", fallback.encode() + b"</body>", 1)
    return _HEAD_FIELDS.sub(b"", head) + metadata.encode() + end + rest

# Run in the head, independently of the game's asset downloads. Existing popup
# SSO and download targets are preserved. The parent never sees authentication,
# save data or query parameters. There is no inbound message handler.
_BRIDGE = b"""<script>
(() => {
  if (parent === window) return;
  const games = """ + json.dumps(_LINKS, separators=(",", ":")).encode() + b""";
  const path = location.pathname;
  const current = games[path];
  if (!current) return;
  const ready = () => {
    const msg = {type: 'bv:ready', path};
    if (path.startsWith('/arcade/lumina/') && document.title) msg.title = document.title;
    parent.postMessage(msg, current[0]);
  };
  if (path.startsWith('/arcade/lumina/')) addEventListener('DOMContentLoaded', ready, {once: true});
  ready();
  addEventListener('pageshow', e => { if (e.persisted) ready(); });
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]');
    if (!a || e.defaultPrevented || a.hasAttribute('download') ||
        (a.target && a.target !== '_self')) return;
    const dest = new URL(a.getAttribute('href'), location.href);
    if (dest.protocol !== 'https:') return;
    const next = dest.origin === location.origin && games[dest.pathname];
    if (next) {
      if (next[0] === current[0]) return;
      a.href = next[0] + next[1] + dest.search + dest.hash;
    }
    a.target = '_top';
  }, true);
})();
</script>"""


async def game_response(request: Request, call_next) -> tuple[Response, str | None]:
    """Return the response and its sole allowed ancestor, or None for DENY."""
    path = request.scope["path"]
    if (request.method != "GET" or path not in _GAMES
            or request.scope.get("raw_path", path.encode()) != path.encode()):
        return await call_next(request), None

    # Revalidate these small HTML shells from source. A 304 for an old game
    # bundle could otherwise reuse the pre-bridge body or its DENY headers.
    scope = request.scope
    scope["headers"] = [(k, v) for k, v in scope["headers"]
                        if k.lower() not in (b"if-none-match", b"if-modified-since")]
    if "http.response.pathsend" in scope.get("extensions", {}):
        scope["extensions"] = {k: v for k, v in scope["extensions"].items()
                               if k != "http.response.pathsend"}
    response = await call_next(request)
    h = response.headers
    if (response.status_code != 200 or "content-encoding" in h or "content-range" in h
            or h.get("content-type", "").partition(";")[0].strip().lower() != "text/html"):
        return response, None

    # Only these six fixed HTML documents are buffered, never game assets.
    body = b"".join([chunk async for chunk in response.body_iterator])
    parent = None
    # Keep the charset within the first 1024 bytes. Signal before any CSS or
    # game imports can block the parser and trip the wrapper's fallback timer.
    charset = re.search(br'<meta\s+charset=[^>]+>', body[:1024], re.I)
    if charset and b"</head>" in body and _GAMES[path][2] in body:
        pos = charset.end()
        body = _game_document(path, body[:pos] + _BRIDGE + body[pos:])
        parent = _GAMES[path][0]
        for key in ("x-frame-options", "etag", "last-modified", "accept-ranges"):
            if key in h:
                del h[key]
        h["content-length"] = str(len(body))
    out = Response(body, background=response.background)
    out.raw_headers = response.raw_headers
    return out, parent
