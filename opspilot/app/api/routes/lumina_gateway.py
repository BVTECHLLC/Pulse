"""Realm of Lumina — portal gateway + reverse proxy (/arcade/lumina/).

The multiplayer realm runs as an internal-only Node service (compose service
``lumina``). This module is the trusted gateway between the browser and that
realm:

* It reverse-proxies all of ``/arcade/lumina/*`` (static client, JSON API and the
  WebSocket) to the realm, carrying only the scoped ``vw_portal`` game cookie and
  a pinned ``Origin`` so the realm's same-origin guard is satisfied.
* On the authenticated routes (``api/portal``, ``api/me`` and the ``ws`` upgrade)
  it validates the live OpsPilot portal session, strips any client-supplied
  identity header, and injects a FRESH, single-use, method- and path-bound
  Ed25519 ``X-Vesper-Assertion`` the realm verifies. The browser never sees the
  signing key or the assertion.
* No portal password or OpsPilot session token is ever forwarded to the realm.

Mirrors the proven proxy pattern in ``game_proxy.py``/``kart.py`` (zero
DNS/tunnel/Caddy changes), plus the signing layer the realm requires.
"""
from __future__ import annotations

import asyncio
import base64
import json
import os
import secrets
import time

import httpx
from fastapi import APIRouter, Depends, Request, Response, WebSocket
from fastapi.responses import RedirectResponse

from ...core.deps import optional_user
from ...models import User
from ...services import lumina_keys

router = APIRouter(tags=["lumina"])

BASE = "/arcade/lumina/"
_LUMINA_HTTP = os.environ.get("LUMINA_INTERNAL_URL", "http://lumina:3210").rstrip("/")
_LUMINA_WS = _LUMINA_HTTP.replace("http://", "ws://").replace("https://", "wss://")
PUBLIC_ORIGIN = os.environ.get("LUMINA_PUBLIC_ORIGIN",
                               os.environ.get("GAME_PUBLIC_ORIGIN", "https://portal.bvtech.org"))
ISSUER = os.environ.get("LUMINA_PORTAL_ISSUER", "bvtech-portal")
AUDIENCE = os.environ.get("LUMINA_PORTAL_AUDIENCE", "lumina-prod")

# Routes whose upstream call must carry a signed assertion (everything else —
# the static client, fonts, images — is proxied unsigned).
_AUTH_ROUTES = {"api/portal", "api/me", "ws"}

# Request headers we relay upstream (never Host/Origin/Cookie verbatim — those are
# set/filtered below; never any client-supplied x-vesper-assertion/x-forwarded-*).
# NB: we deliberately do NOT forward accept-encoding, and do NOT copy back
# content-encoding. httpx transparently decompresses the upstream body, so if the
# realm gzipped it and we re-advertised content-encoding:gzip the browser would
# try to gunzip already-plain bytes and every asset would fail to load. Letting
# the realm serve uncompressed (and leaving edge/Cloudflare to compress) keeps the
# proxied bytes and their headers consistent.
_REQ_HDRS = {"content-type", "accept", "accept-language",
             "range", "if-none-match", "if-modified-since"}
_RESP_HDRS = {"content-type", "cache-control", "etag",
              "last-modified", "expires", "content-disposition", "content-range",
              "accept-ranges", "vary"}

_client: httpx.AsyncClient | None = None


def _get_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=httpx.Timeout(20.0, read=30.0),
                                    follow_redirects=False)
    return _client


def _b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _subject(user: User) -> str:
    # Immutable, opaque, portal-scoped account id — never a name or email.
    return f"u{user.id}"


def _mint_assertion(user: User, method: str, path: str) -> str | None:
    """Fresh single-use EdDSA assertion bound to this user, method and exact path."""
    priv = lumina_keys.private_key()
    if priv is None:
        return None
    now = int(time.time())
    header = {"alg": "EdDSA", "typ": "vw-portal+jwt"}
    claims = {
        "iss": ISSUER, "aud": AUDIENCE, "sub": _subject(user),
        "method": method.upper(), "path": path,
        "iat": now, "exp": now + 25, "jti": _b64u(secrets.token_bytes(16)),
    }
    signing_input = (_b64u(json.dumps(header, separators=(",", ":")).encode())
                     + "." + _b64u(json.dumps(claims, separators=(",", ":")).encode())).encode()
    return signing_input.decode() + "." + _b64u(priv.sign(signing_input))


def _game_cookie(cookie_header: str | None) -> str | None:
    """Relay ONLY the scoped vw_portal game cookie (never the OpsPilot session)."""
    if not cookie_header:
        return None
    parts = [p.strip() for p in cookie_header.split(";") if p.strip().startswith("vw_portal=")]
    return "; ".join(parts) if parts else None


def _client_ip(request: Request | WebSocket) -> str:
    return (request.headers.get("cf-connecting-ip")
            or (request.client.host if request.client else ""))


@router.get("/arcade/lumina", include_in_schema=False)
async def _lumina_root() -> RedirectResponse:
    # The client uses relative paths, so it must load from the trailing-slash URL.
    return RedirectResponse(url=BASE, status_code=307)


@router.api_route(BASE + "{path:path}", methods=["GET", "POST", "HEAD", "OPTIONS"],
                  include_in_schema=False)
async def _lumina_proxy(path: str, request: Request,
                        user: User | None = Depends(optional_user)) -> Response:
    if path == "ws":  # the WebSocket is handled by the ws route, never proxied here
        return Response(status_code=426, content="Upgrade Required")

    if path == "api/traveler" and request.headers.get("origin") != PUBLIC_ORIGIN:
        return Response(status_code=403)
    full_path = BASE + path                      # exact path the realm will see
    headers = {k: v for k, v in request.headers.items() if k.lower() in _REQ_HDRS}
    headers["origin"] = PUBLIC_ORIGIN            # pin so the realm's origin guard passes
    ck = _game_cookie(request.headers.get("cookie"))
    if ck:
        headers["cookie"] = ck
    ip = _client_ip(request)
    if ip:
        headers["x-forwarded-for"] = ip          # replaces any client-supplied XFF

    params = None                                 # auth routes must have no query string
    if path in _AUTH_ROUTES:
        if user is not None:
            tok = _mint_assertion(user, request.method, full_path)
            if tok:
                headers["x-vesper-assertion"] = tok
        # not signed in → forward unsigned; the realm returns the signed-out state
    else:
        params = request.query_params or None

    body = await request.body()
    try:
        up = await _get_client().request(request.method, f"{_LUMINA_HTTP}{full_path}",
                                          content=body or None, headers=headers, params=params)
    except httpx.HTTPError:
        return Response(status_code=502, content="The game service is unavailable.",
                        media_type="text/plain")
    out = Response(content=up.content, status_code=up.status_code)
    for k in _RESP_HDRS:
        if k in up.headers:
            out.headers[k] = up.headers[k]
    for cookie in up.headers.get_list("set-cookie"):
        out.raw_headers.append((b"set-cookie", cookie.encode("latin-1")))
    return out


@router.websocket(BASE + "ws")
async def _lumina_ws(ws: WebSocket) -> None:
    # Resolve the portal session manually from the handshake headers — robust for
    # WebSockets (mirrors the other game proxies, which read headers directly
    # rather than via Depends).
    from ...core.db import SessionLocal
    _db = SessionLocal()
    try:
        _u = optional_user(db=_db, access_token=ws.cookies.get("access_token"),
                           authorization=ws.headers.get("authorization"),
                           x_api_key=ws.headers.get("x-api-key"))
        assertion = _mint_assertion(_u, "GET", BASE + "ws") if _u is not None else None
    finally:
        _db.close()
    # A game-only session must be verified by the realm before accepting.
    ck = _game_cookie(ws.headers.get("cookie"))
    if assertion is None and (not ck or ws.headers.get("origin") != PUBLIC_ORIGIN):
        await ws.close(code=4401)
        return
    headers = {"Origin": PUBLIC_ORIGIN}
    if assertion is not None:
        headers["X-Vesper-Assertion"] = assertion
    if ck:
        headers["Cookie"] = ck
    ip = _client_ip(ws)
    if ip:
        headers["X-Forwarded-For"] = ip

    try:
        import websockets  # provided by uvicorn[standard]
    except Exception:  # pragma: no cover
        await ws.close(code=1011)
        return
    try:
        upstream = await websockets.connect(
            f"{_LUMINA_WS}{BASE}ws", additional_headers=headers,
            open_timeout=10, max_size=2 ** 20, ping_interval=20, ping_timeout=20)
    except Exception:  # realm down, full (503), or refused → let the client fall back
        try:
            await ws.close(code=1013)
        except Exception:
            pass
        return

    try:
        await ws.accept()
    except Exception:
        await upstream.close()
        return

    async def browser_to_realm() -> None:
        try:
            while True:
                await upstream.send(await ws.receive_text())
        except Exception:
            pass

    async def realm_to_browser() -> None:
        try:
            async for msg in upstream:
                if isinstance(msg, bytes):
                    await ws.send_bytes(msg)
                else:
                    await ws.send_text(msg)
        except Exception:
            pass

    pumps = [asyncio.create_task(browser_to_realm()), asyncio.create_task(realm_to_browser())]
    try:
        await asyncio.wait(pumps, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for t in pumps:
            t.cancel()
        try:
            await upstream.close()
        except Exception:
            pass
        try:
            await ws.close()
        except Exception:
            pass
