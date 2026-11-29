# Autonomous Cold-Email Outreach — Operator Runbook

**What it is.** A fully self-driving acquisition engine that works toward emailing
every business in Texas (then neighbouring states), ~200/day, on **free infra**:
OpenStreetMap for leads, the **free Groq** LLM for a tailored opener, and **M365
Graph** for delivery. It runs off the normal 2-minute heartbeat on the Linode box —
**no Claude, no API spend, no human in the loop** once armed.

Pipeline per heartbeat (`outbound.tick()`):
1. **Scrape** — keeps the lead tank full: when the untouched-emailable pool drops
   below ~3× today's cap it scrapes the next metro×industry combos (27 TX metros ×
   19 verticals = 513-combo rotation) from OpenStreetMap and enriches emails from
   each business's own website. Free. (`PULSE_PROSPECT=off` disables.)
2. **Research + write** — Groq pre-reads the business and writes a short, custom
   one-line opener; the touch‑1 body is concise: *"are you happy with your current
   IT provider / want to add cameras, smart-door access, cybersecurity — reach out."*
   Falls back to a deterministic opener if Groq is unreachable (still $0).
3. **Send** — M365 Graph, ramped and in business hours only (9am–6pm Central).
4. **Comply + listen** — CAN-SPAM footer (physical address + one-click opt-out),
   RFC 8058 one-click unsubscribe, suppression list, and a reply watcher that stops
   the sequence on a reply, honours STOP/unsubscribe in minutes, and retires bounces.

**Safe by construction.** It is **OFF until explicitly armed**, and even when armed it
*refuses to send* without a From: address and a real physical mailing address
(CAN-SPAM). The warm-up ramp protects your domain: **20/day on day 1, +15/day, to
200/day by ~day 12** — M365-safe so you are not flagged or banned.

---

## Arming it on the Linode box (one time)

Everything is already deployed. To turn it on, set these in the box's `.env`
(or the service environment) and restart the app:

| Variable | Value | Required? |
|---|---|---|
| `PULSE_OUTBOUND` | `test` first, then `live` | **yes** — `live` actually sends |
| `PULSE_OUTBOUND_ADDRESS` | your real registered address, e.g. `BVTech LLC, 1902 Kirby Rd, El Campo, TX 77437` | **yes** (CAN-SPAM — it will not send without it) |
| `PULSE_OUTBOUND_SENDER` | From: mailbox, e.g. `jordan@bvtech.org` | optional — defaults to the connected M365 mailbox |
| `PULSE_OUTBOUND_TARGET` | `200` | optional — default is already 200 |

Prerequisites (set once in the portal, not env):
- **M365 mailbox connected** (Integrations → M365) — this is the send transport and
  the reply/bounce inbox. Without it the tick returns `no_transport` and sends nothing.
- **Groq connector** in the secure vault (free key) — for the custom opener. Optional;
  without it the engine still runs on the deterministic opener.
- The 2-minute heartbeat/cron must be running (it already is — it drives everything else).

## Recommended first run: preview in TEST mode

Set `PULSE_OUTBOUND=test` and leave it for a day. Once per day the engine emails
**your own shop inbox** the exact batch it *would* send (recipients, subjects, and a
fully rendered sample) — **no prospect is emailed**. Read it, confirm the tone and the
targeting, then switch `PULSE_OUTBOUND=live`.

## Watching it run

- Portal → **Campaigns / Outbound** shows config, today's count, the ramp day, and cap.
- A **Monday-morning scorecard** lands in the shop inbox automatically.
- Notifications post each day: `📬 Outbound: N cold touch(es) sent today (cap C, ramp
  day D) via graph`.

## Turning it off

Set `PULSE_OUTBOUND=off` (or flip the portal Outbound toggle). In-flight sequences
stop; suppression and unsubscribe handling keep working regardless.

> Cold email is the owner's decision and the owner's legal responsibility under
> CAN-SPAM. This engine enforces the physical address + one-click opt-out on **every**
> message and honours opt-outs automatically, but arming it (and the address used) is
> intentionally left to you.
