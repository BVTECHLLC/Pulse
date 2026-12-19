// bvtech.org Worker entry (v1.102) — published by Pulse (services/tools_page.py
// and services/destination.py). bvtech.org is a Cloudflare WORKERS static-assets
// site (wrangler.jsonc -> assets ./dist), so Pages "functions/" are ignored.
// Static assets are served FIRST by default; this Worker only runs for paths
// that match no file. It answers the free-tool + Explore API under /tools-api/*
// and hands everything else back to the static assets unchanged, so the rest of
// the site behaves exactly as before.
import { onRequestGet as php2shellCheck } from "./php2shell-check.js";
import { onRequestPost as toolLead } from "./lead.js";
import { onRequestGet as feedsGet } from "./feeds.js";
import { onRequestGet as exploreGet } from "./explore.js";
import { onRequestGet as netGet, onRequestPost as netPost } from "./netinfo.js";
import { onRequestGet as labGet, onRequestPost as labPost } from "./labs.js";
import { onRequestGet as dailyGet, onRequestPost as dailyPost } from "./daily.js";
import { onRequestGet as answersGet } from "./answers.js";

const CORS = { "access-control-allow-origin": "https://bvtech.org",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers": "content-type", "vary": "Origin" };

// The public form shares the site origin. Send only an address to the fixed
// suppression endpoint. Keep all account data out of URLs, logs and replies.
const OPT_OUT = "https://portal.bvtech.org/api/public-tools/unsubscribe";

function preferenceResponse(status) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer"
  };
  if (status === 405) headers.allow = "POST";
  return new Response(JSON.stringify({ ok: status === 200 }), { status, headers });
}

// Bound both directions, even if a client omits Content-Length.
async function preferenceJson(message, limit) {
  const media = (message.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (media !== "application/json" || !message.body || Number(message.headers.get("content-length")) > limit) return null;
  const reader = message.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function unsubscribe(request) {
  if (request.method !== "POST") return preferenceResponse(405);
  const url = new URL(request.url);
  if (url.search) return preferenceResponse(400);
  if (!["https://bvtech.org", "https://www.bvtech.org"].includes(url.origin) ||
      request.headers.get("origin") !== url.origin) return preferenceResponse(403);

  const body = await preferenceJson(request, 2048);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || Object.keys(body).length !== 1 || email.length > 254 ||
      !/^[^\s@\x00-\x1f\x7f]+@[^\s@\x00-\x1f\x7f]+\.[^\s@\x00-\x1f\x7f]+$/.test(email)) {
    return preferenceResponse(400);
  }

  try {
    const response = await fetch(OPT_OUT, {
      method: "POST", body: JSON.stringify({ email }), redirect: "error",
      headers: { "content-type": "application/json", "origin": url.origin, "accept": "application/json" },
      signal: AbortSignal.timeout(8500)
    });
    if (response.status === 429) return preferenceResponse(429);
    if (!response.ok) return preferenceResponse(503);
    const result = await preferenceJson(response, 4096);
    // A challenge page, redirection or error payload never confirms removal.
    return preferenceResponse(result?.ok === true ? 200 : 503);
  } catch {
    return preferenceResponse(503);
  }
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const m = request.method;
    if (pathname === "/tools-api/unsubscribe") return unsubscribe(request);
    if (pathname.startsWith("/tools-api/")) {
      if (m === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      const r = { request, env, ctx };
      request.ctx = ctx;
      let resp = null;
      try {
        if (pathname === "/tools-api/php2shell-check" && m === "GET") resp = await php2shellCheck(r);
        else if (pathname === "/tools-api/lead" && m === "POST") resp = await toolLead(r);
        else if (pathname === "/tools-api/feeds" && m === "GET") resp = await feedsGet(r);
        else if (pathname.startsWith("/tools-api/explore/") && m === "GET") resp = await exploreGet(r);
        else if (pathname.startsWith("/tools-api/net/") && m === "GET") resp = await netGet(r);
        else if (pathname === "/tools-api/net/speedtest" && m === "POST") resp = await netPost(r);
        else if (pathname === "/tools-api/lab" && m === "GET") resp = await labGet(r);
        else if (pathname === "/tools-api/lab/grade" && m === "POST") resp = await labPost(r);
        else if (pathname === "/tools-api/daily" && m === "GET") resp = await dailyGet(r);
        else if (pathname === "/tools-api/answers" && m === "GET") resp = await answersGet(r);
        else if ((pathname === "/tools-api/daily/grade" || pathname === "/tools-api/notfound")
                 && m === "POST") resp = await dailyPost(r);
      } catch (e) {
        resp = new Response(JSON.stringify({ error: "temporarily unavailable" }),
          { status: 200, headers: { "content-type": "application/json" } });
      }
      if (!resp) return new Response("Not found", { status: 404 });
      const out = new Response(resp.body, resp);
      for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v);
      return out;
    }
    return env.ASSETS.fetch(request);
  },
};
