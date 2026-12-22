"""VOLT RUSH — reverse-proxy for the multiplayer race socket.

The VOLT RUSH browser client is served statically by the portal at ``/kart``
(see ``app.main``) and plays single-player on its own. Online multiplayer runs on
an authoritative Node/ws race server shipped as the separate ``volt-rush`` compose
service (internal network only, never exposed publicly). This module bridges the
browser's same-origin ``/kart/ws`` socket to that Node server.

Routing everything through the portal's own ``api:8000`` entrypoint keeps it
proxy-agnostic: it works the same whether the box is fronted by Caddy or a
Cloudflare Tunnel, and needs no reverse-proxy config change. If the Node service
is not running yet, the bridge just closes cleanly — the client falls back to its
offline solo race, so the portal is never harmed.
"""
from __future__ import annotations

import asyncio
import inspect
from ipaddress import ip_address
import os
from pathlib import Path

import httpx
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse

router = APIRouter()

# Internal compose address of the authoritative race server. Override via env.
_UPSTREAM = os.getenv("KART_WS_UPSTREAM", "ws://volt-rush:3108/kart/ws")
_HTTP_BASE = os.getenv("KART_HTTP_UPSTREAM", "http://volt-rush:3108")

# The Vite build hashes every JS/CSS/asset filename (new build = new names), so
# the entry HTML only needs to refresh often enough to pick up the latest hashes.
# We serve /kart/ with a SHORT cacheable TTL on purpose: the portal sits behind
# Cloudflare Bot Fight Mode, which serves cached static responses without a bot
# challenge but challenges (and 403s) uncached HTML — so a `no-store` entry page
# would be blocked at the edge. A 60s cache lets Cloudflare serve the page as
# static (no challenge), and the deploy-time cache purge makes a new build show
# immediately. Registered before the /kart static mount so these take precedence.
_KART_DIST = Path(__file__).resolve().parents[3] / "games" / "volt-rush" / "dist"
_HTML_CACHE = {"Cache-Control": "public, max-age=60"}


@router.get("/kart/", include_in_schema=False, response_model=None)
@router.get("/kart/index.html", include_in_schema=False, response_model=None)
def kart_index():
    idx = _KART_DIST / "index.html"
    if not idx.is_file():
        return JSONResponse(status_code=503, content={
            "ok": False, "error": "VOLT RUSH build missing — run npm run build"})
    return FileResponse(str(idx), media_type="text/html; charset=utf-8", headers=_HTML_CACHE)


@router.get("/kart/health")
async def kart_health() -> JSONResponse:
    """Report whether the VOLT RUSH race server is reachable (and its load).
    Short cache so Cloudflare serves it as cacheable content (its Bot Fight Mode
    would otherwise 403 this uncached, extension-less path for the browser)."""
    _h = {"Cache-Control": "public, max-age=10"}
    try:
        async with httpx.AsyncClient(timeout=4.0) as c:
            r = await c.get(_HTTP_BASE + "/kart/health")
        return JSONResponse(status_code=r.status_code, content=r.json(), headers=_h)
    except Exception:
        return JSONResponse(
            status_code=503, headers=_h,
            content={"ok": False, "race_server": "down",
                     "hint": "docker compose up -d --build volt-rush"},
        )


@router.websocket("/kart/ws")
async def kart_ws(client: WebSocket) -> None:
    await client.accept()
    try:
        # Provided by uvicorn[standard]; imported lazily so a missing optional
        # dep can never break app import.
        import websockets
    except Exception:  # pragma: no cover - dependency always present in prod image
        await client.close(code=1011)
        return

    try:
        # Match the portal gateway's Cloudflare client address policy. Pass
        # only a parsed address, never arbitrary forwarding headers or cookies.
        peer = client.client.host if client.client else ""
        try:
            address = str(ip_address(client.headers.get("cf-connecting-ip") or peer))
        except ValueError:
            address = ""
        option = ("additional_headers" if "additional_headers" in inspect.signature(
            websockets.connect).parameters else "extra_headers")
        headers = {"X-Real-IP": address} if address else {}
        upstream = await websockets.connect(
            _UPSTREAM, open_timeout=5, max_size=2 ** 16, **{option: headers})
    except Exception:
        # Node race server is not up yet (run: docker compose up -d --build volt-rush).
        # 1013 = "try again later". The client's solo mode keeps working.
        await client.close(code=1013)
        return

    async def client_to_upstream() -> None:
        try:
            while True:
                await upstream.send(await client.receive_text())
        except Exception:
            pass

    async def upstream_to_client() -> None:
        try:
            async for msg in upstream:
                await client.send_text(msg if isinstance(msg, str) else msg.decode("utf-8", "ignore"))
        except Exception:
            pass

    pump = [asyncio.create_task(client_to_upstream()), asyncio.create_task(upstream_to_client())]
    try:
        await asyncio.wait(pump, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in pump:
            task.cancel()
        await asyncio.gather(*pump, return_exceptions=True)
        try:
            await upstream.close()
        except Exception:
            pass
        try:
            # Seat moved to another tab. Preserve this code to prevent
            # the old client trying to reclaim the same seat in a loop.
            await client.close(code=4001 if getattr(upstream, "close_code", None) == 4001 else 1000)
        except (WebSocketDisconnect, Exception):
            pass
