"""Let each game run under its own trusted wrapper without changing its origin."""
from __future__ import annotations

import json
import re

from starlette.requests import Request
from starlette.responses import Response

# Exact game documents only. No ancestor, link or target origin comes from headers,
# referrers or URL parameters. All auth, APIs and sockets stay on the portal.
_GAMES = {
    "/arcade/lumina/": ("https://lumina.bvtech.org", "/", b'src="./game.js"'),
    "/arcade/lumina/accord/": ("https://lumina.bvtech.org", "/accord/", b'src="./game.js"'),
    "/kart/": ("https://kart.bvtech.org", "/", b'src="/kart/assets/'),
    "/arena/": ("https://arena.bvtech.org", "/", b'src="mq_js_bundle.js"'),
    "/graveyard-shift/": ("https://graveyard.bvtech.org", "/", b'src="/graveyard-shift/assets/'),
    "/graveyard-shift-beta/": ("https://graveyard.bvtech.org", "/beta/", b'src="/graveyard-shift-beta/assets/'),
}
_LINKS = {path: game[:2] for path, game in _GAMES.items()}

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
  const ready = () => parent.postMessage({type: 'bv:ready', path}, current[0]);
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
        body = body[:pos] + _BRIDGE + body[pos:]
        parent = _GAMES[path][0]
        for key in ("x-frame-options", "etag", "last-modified", "accept-ranges"):
            if key in h:
                del h[key]
        h["content-length"] = str(len(body))
    out = Response(body, background=response.background)
    out.raw_headers = response.raw_headers
    return out, parent
