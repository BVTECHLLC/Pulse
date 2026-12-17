# BVTech / OpsPilot (Pulse) — Complete System Hand-off

_For a new maintainer or AI assistant (e.g. ChatGPT) to fully understand, run,
and improve the entire BVTech stack **without Claude**. Owner: Jordan Polasek /
BVTech LLC. Prepared 2026-12-17. Phone is always **(210) 538-3669**._

> **Golden rules (do not break these):**
> 1. **Automated content stays on the FREE LLM (Groq).** `FREE_LLM_ONLY=1` on the
>    box means the daily pipeline never spends a paid Claude token; if Groq is
>    down it uses a zero-token deterministic composer. Keep it that way.
> 2. **Never commit secrets.** All secrets live in the box's `.env` or the
>    encrypted Settings vault — never in git.
> 3. **`main` auto-deploys to production.** Only merge to `main` what you want live.
> 4. **No fabrication in anything public** (no fake clients/stats/certs;
>    "HIPAA-aligned", never "certified").

---

## 0. TL;DR — what this is

BVTech runs two things:

1. **The website** `bvtech.org` — a **static site** on **Cloudflare Pages**, built
   from a **GitLab** repo, plus two **Cloudflare Workers** (chat API + MTA-STS).
2. **The portal / platform** `portal.bvtech.org` — **OpsPilot** (codename *Pulse*),
   a **FastAPI** app on a **Linode** box in Docker, that is simultaneously:
   - a real **PSA + RMM** MSP platform (tickets, clients, agents, billing…),
   - the **content autopilot** that writes + publishes the site's blog/news/tools
     **into the GitLab site repo every day** (which Cloudflare Pages then rebuilds),
   - the host of the **arcade games** (incl. the Realm of Lumina multiplayer RPG).

Everything is **self-healing and auto-deploying**: push to `main` → it's live;
the content engine **runs itself daily** with no human and **no paid AI**.

---

## 1. Repositories

| Repo | Host | What it is | Deploy target |
|---|---|---|---|
| **`BVTECHLLC/Pulse`** | GitHub | OpsPilot/Pulse — the FastAPI portal + autopost engine + games | Linode box `portal.bvtech.org` |
| **`bvtechllc-group/bvtech-website-new`** (GitLab project **83904008**) | GitLab | The static `bvtech.org` site source | Cloudflare Pages (auto-build on push to `main`) |

- **Pulse dev branch:** `claude/pulse-rmm-msp-features-c4ug25` (open PRs from it to
  `main`). Merging to `main` triggers the production deploy.
- **The site repo is written to BY the portal** (the content autopilot commits
  pages into it). Humans rarely edit it directly.
- Cloudflare **Workers** live under `worker/` in the site repo (`bvtech-chat` = the
  `/api/*` chat/contact worker; `bvtech-mta-sts` = the MTA-STS policy). They deploy
  via the site repo's GitLab CI `deploy_worker` job on push to `main` touching
  `worker/**` (needs `CLOUDFLARE_API_TOKEN` scoped to Edit Workers).

---

## 2. The Linode box (production host)

- **Path:** `/opt/bvtech-portal` (a clone of `BVTECHLLC/Pulse`, kept on `main`).
- **Runtime:** Docker Compose (`opspilot/docker-compose.yml`). Services:
  - `db` — Postgres 16 (volume `pgdata`). The real database.
  - `redis` — Redis 7 (volume `redisdata`).
  - `api` — the FastAPI app (built from `opspilot/Dockerfile`), runs uvicorn on
    :8000, **non-root user `pulse` (uid 10001)**. This is OpsPilot.
  - `volt-rush` — internal Node/ws server for the `/kart` racing game.
  - `lumina` — internal Node server for the `/arcade/lumina/` multiplayer RPG.
  - `caddy` — reverse proxy / auto-HTTPS (ports 80/443). **OR** a Cloudflare Tunnel
    fronts the box instead (both patterns are supported; the box uses one).
- **Edge:** `portal.bvtech.org` and `bvtech.org` both sit behind **Cloudflare**.
  Cloudflare **challenges non-browser traffic** ("Just a moment…") — so automated
  `curl`/CI requests to the portal often get a 403 challenge. This is **by design**;
  real browsers pass it. (It's why external health pings are "best effort".)
- **Access:** SSH as the deploy user. The 2-minute cron + GitHub Actions push both
  run `opspilot/deploy.sh`.

---

## 3. Deploy pipeline — how code goes live

Two redundant paths, both run **`opspilot/deploy.sh`** on the box:

1. **GitHub Actions push-deploy** (`.github/workflows/deploy.yml`): after **CI**
   passes on `main`, it SSHes to the box and runs `deploy.sh`. Needs repo secrets
   `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_PORT`, optional
   `DEPLOY_GIT_TOKEN`. (No-op if unset.)
2. **The box's own 2-minute cron** runs `deploy.sh` continuously (self-installs on
   first run). This is the **primary** path and the fallback when the SSH push hits
   the single-run `flock` lock.

**`deploy.sh` does (in order):** fetch `origin/main` → if new commits OR running
version ≠ repo version → `git reset --hard origin/main` → prune docker images →
**`docker compose build api`** → (optional box smoke gate) → **`docker compose up -d
api`** → `alembic upgrade head` → restart api → **verify `/api/health` serves the
new version** (fails loudly if not) → **Cloudflare cache purge** → bring up the
`lumina` game (ensure key + `docker compose up -d --build lumina`) → **`destination.
publish()`** (republish the static site, throttled to once / 30 min).

**CI** (`.github/workflows/ci.yml`, on push to `main` + every PR): runs Alembic
`up/down/up` + the **full smoke test** (`opspilot/scripts/smoke_test.py`) on sqlite.
**This is the gate** — a red smoke test blocks the deploy. Always keep it green.

**To ship a change:** branch off `main` (or the dev branch) → PR → CI green →
merge to `main` → it's live in a few minutes. **Version bumps:** `APP_VERSION` in
`opspilot/app/core/config.py` (deploy.sh uses it to detect "needs redeploy").

---

## 4. The portal app (OpsPilot) — architecture

- **Stack:** FastAPI + SQLAlchemy 2.0 (typed models) + Alembic + Postgres (sqlite
  in dev/CI) + Redis. Pure-Python auth (no heavy deps).
- **Layout** (`opspilot/app/`):
  - `main.py` — entrypoint; wires ~80 routers; sets security headers + CSP; starts
    the autopilot scheduler on startup.
  - `api/routes/*` — ~84 route modules (tickets, clients, agents, alerts, deals,
    quotes, billing, rmm, m365, content_autopilot, lumina_gateway, …).
  - `services/*` — ~120 service modules (business logic, integrations, the content
    engine, publishers, etc.).
  - `core/` — `config.py` (all settings from env), `db.py` (engine/session),
    `deps.py` (auth dependencies), `security.py` (Argon2id, JWT, TOTP, API keys,
    Ed25519 agent-enroll), `request_guard.py` (WAF-ish middleware).
  - `models/__init__.py` — the whole DB schema (Client, User, Device, License,
    tickets, deals, quotes, …).
  - `templates/`, `static/`, `migrations/` (Alembic), `agent/` (the RMM agent),
    `games/` (arcade), `scripts/` (smoke_test.py, etc.).
- **Auth / RBAC:** Argon2id passwords; short-lived JWT access tokens + revocable
  DB-backed refresh sessions; TOTP MFA; API keys (SHA-256). Roles: `OWNER`, `TECH`
  (staff), `CLIENT_ADMIN`, `CLIENT_VIEWER`, `GUEST`. Tenant = `Client`
  (`user.client_id` scopes data; staff see all).
- **Local dev / run the suite** (sqlite, no Postgres needed):
  ```bash
  cd opspilot
  python3 -m venv .venv && .venv/bin/pip install -r requirements.txt httpx
  export ENV=development COOKIE_SECURE=false \
    SECRET_KEY=dev_$(openssl rand -hex 24) AGENT_ENROLL_SECRET=dev_$(openssl rand -hex 24) \
    BOOTSTRAP_ADMIN_EMAIL=admin@bvtech.org BOOTSTRAP_ADMIN_PASSWORD='ChooseOne123!'
  DATABASE_URL=sqlite:///./ci.db alembic upgrade head
  DATABASE_URL=sqlite:///./smoke.db python -X faulthandler scripts/smoke_test.py
  ```

---

## 5. Auto-posting / content autopilot — the daily engine

**This is what keeps bvtech.org fresh with zero human effort and zero paid AI.**

- **Engine:** an **in-process scheduler** (`app/services/scheduler.py`) — a daemon
  thread inside the `api` container. `FIRST_DELAY_SEC=90`, then a **master tick
  every `INTERVAL_SEC=120`s** calls `heartbeat.run_all(db, now)`, which drives
  **every** recurring job: content auto-posts, offline sweeps, SLA breach checks,
  weekly digest, scheduled reports, recurring invoices, connector syncs, listing
  self-heal, freshness tripwire, etc. Each run is logged as a `SchedulerRun` row.
  Disable with `SCHEDULER_ENABLED=0` (don't, in prod).
- **Daily posting gates** (so it posts once/day in the right window): the content
  autopilot (`app/services/content_autopilot.py` + `blog_autopilot.py`,
  `news_digest.py`, `seo_boost.py`, `weekly_digest.py`) checks enabled + hour +
  once-per-day + per-site cadence (**1 post/site/day**) before writing.
- **Backup trigger** (`.github/workflows/daily-content.yml`): a GitHub cron (14:10
  & 15:40 UTC) POSTs `https://portal.bvtech.org/api/content-autopilot/tick` as
  belt-and-braces. The in-process scheduler is **primary**; the cron is a safety net
  (and Cloudflare often challenges it — that's logged as a warning, not a failure).
- **Publishing to the site** (`app/services/destination.py` → `publish(db)`):
  regenerates the site's generated pages (the **Explore hub `/explore/`**, tool
  pages, nav, sitemap, blog/news) and ships them to the **GitLab site repo in ONE
  chunked commit** via the GitLab API. Cloudflare Pages then auto-rebuilds. It is
  **idempotent** (commits only changed files) and **throttled to once / 30 min**
  (`/var/tmp/opspilot-last-publish`). GitLab creds come from the Settings vault
  (encrypted) — provider key `gitlab`-style config (token + branch + project 83904008).
- **Other publishers** (`app/services/publishers.py`, `outbound*.py`): LinkedIn,
  Google Business Profile, optional WordPress, outbound sales email (via M365).
  All gated + logged; all degrade to no-ops when a connector isn't configured.
- **Proof-of-life:** `GET /api/health` returns `autopilot.ticking` + whether
  today's posts went out — check this first if content seems stale.

---

## 6. The AI / LLM setup — KEEP IT FREE (Groq)

`app/services/ai.py` has two tiers:

- **Interactive AI (Claude)** — `ANTHROPIC_API_KEY`. Powers in-app "Ask Pulse",
  ticket triage, alert explanations, Academy quiz refresh, and heavier on-demand
  drafting. **Optional** — if unset, those features show a friendly "connect Claude"
  message instead of failing.
- **Automated content (FREE)** — **Groq** (OpenAI-compatible). Configured via the
  Settings vault connector `groq`, or env: `FREE_LLM_BASE`
  (`https://api.groq.com/openai/v1`), `FREE_LLM_KEY`, `FREE_LLM_MODEL`
  (`llama-3.3-70b-versatile`). **Redundancy:** `FREE_LLM2_*` / `FREE_LLM3_*` (e.g.
  Google Gemini's OpenAI endpoint, OpenRouter) are tried in order if Groq fails.
- **`FREE_LLM_ONLY=1`** (set this on the box): the automated pipeline **never** calls
  paid Claude. If every free provider is down, it falls back to a **zero-token
  deterministic composer**, so **daily posting never costs a cent and never stops**.
- `ai.complete(...)` uses the free LLM when configured and raises `AIError` so each
  caller can fall back to its deterministic composer. A real `User-Agent` header is
  required (Groq/free APIs block blank UAs) — already handled in `ai.py`.

**To keep it free (the owner's requirement):** leave `FREE_LLM_ONLY=1`, keep a valid
`FREE_LLM_KEY` (Groq), and optionally add `FREE_LLM2_*`/`FREE_LLM3_*` for resilience.
Claude is a *nice-to-have for interactive use only* — the business does not depend
on it.

---

## 7. Email (first-party, free)

- **Sending:** Microsoft 365 **Graph** (app-only) — first-party **2048-bit DKIM**
  (selector1/selector2), sender `help@bvtech.org`. Env: `M365_CLIENT_ID`,
  `M365_CLIENT_SECRET`, `M365_TENANT_ID`, `M365_MAILBOX`. The site's chat/contact
  worker (`worker/worker.js`, `sendEmail`) sends **Graph-first → Resend →
  MailChannels** (fallback chain). The portal's outbound sales mail goes out as
  `Help@` via M365 SMTP.
- **If Graph fails:** the usual cause is an **expired client secret**
  (`AADSTS7000222`) — renew the secret in Entra and update `GRAPH_CLIENT_SECRET`
  (worker) / `M365_CLIENT_SECRET` (portal). Confirm `Mail.Send` app permission.
- **Deliverability/DNS:** SPF, DKIM, DMARC, MTA-STS, CAA are all configured in
  Cloudflare DNS (see the `docs/security/` runbooks in the site repo). DMARC enforce
  / MTA-STS enforce / DANE are staged but deliberately on hold until an observation
  window — flip only on the owner's go.

---

## 8. The arcade games

- **Static (WASM) games** are bind-mounted into the `api` container and served via
  `StaticFiles`: `/arena` (Breach Protocol, Rust→WASM), `/graveyard-shift` (Godot),
  `/kart` static client (VOLT RUSH).
- **Node game servers** run as internal-only compose services, proxied by the api:
  - **VOLT RUSH** `/kart/ws` → `volt-rush` service (`app/api/routes/kart.py`).
  - **Realm of Lumina** `/arcade/lumina/` → `lumina` service via
    **`app/api/routes/lumina_gateway.py`**. The gateway validates the live portal
    session, strips client identity headers, mints a fresh single-use **Ed25519
    `X-Vesper-Assertion`**, and reverse-proxies HTTP + WebSocket to the realm,
    relaying only the `vw_portal` cookie. The signing keypair is **auto-generated**
    on an api-only volume (`/gwkey`), and the **public** key is published to a shared
    volume (`/lumina-pub`) the realm reads at boot — **no secrets in git**.
  - Both game services are brought up by the deploy, not the api-only rebuild.
- **Gateway proxy gotcha (important):** do **not** forward `accept-encoding` to a
  game server and do **not** copy its `content-encoding` back — httpx auto-
  decompresses, so re-advertising `gzip` makes the browser fail to decode assets
  (white screen / stuck loader). See the comment in `lumina_gateway.py`.

---

## 9. Environment variables & secrets (where everything lives)

- **Canonical reference:** `opspilot/.env.example` (copy to `.env` on the box;
  compose reads it via `env_file: .env`). **Never commit `.env`.**
- **Two places to configure integrations:** (1) the box `.env`, or (2) the in-app
  **Settings → Connection Center** (an **encrypted vault** in the DB). **Env wins
  on boot** (overwrites the vault). Most third-party creds (Groq, GitLab, LinkedIn,
  GBP, Stripe, QuickBooks, HubSpot, M365) can live in either.
- **Core (required):** `SECRET_KEY`, `AGENT_ENROLL_SECRET`, `DATABASE_URL`,
  `REDIS_URL`, `POSTGRES_USER/PASSWORD/DB`, `BOOTSTRAP_ADMIN_EMAIL`, `COOKIE_SECURE=true`.
- **Content/AI:** `FREE_LLM_KEY` (Groq), `FREE_LLM_ONLY=1`, optional `FREE_LLM2_*`
  / `FREE_LLM3_*`, optional `ANTHROPIC_API_KEY`.
- **Site publishing:** GitLab token + branch + project (vault `gitlab` connector),
  `CLOUDFLARE_PURGE_TOKEN` (Zone.Cache Purge + Zone.Read).
- **Email:** `M365_CLIENT_ID/SECRET/TENANT_ID/MAILBOX`.
- **Deploy (GitHub repo secrets):** `DEPLOY_HOST/USER/SSH_KEY/PORT`, optional
  `DEPLOY_GIT_TOKEN`, optional `CONTENT_TICK_KEY`.
- **Full optional list** (GBP, LinkedIn, Stripe, QuickBooks, HubSpot, Tactical RMM,
  Dialpad, Google Places, WordPress, payment handles): see `.env.example`.

---

## 10. Operate it without Claude — runbook

- **Deploy code:** merge to `main` → auto-deploys. Watch GitHub Actions "CI" then
  "Deploy to production". If both green, the box converges within ~2–4 min.
- **Daily content:** happens automatically (in-process scheduler). Verify with
  `GET /api/health` (`autopilot.ticking` true, today's posts counted). The in-app
  **Doctor** page also reports it. If stale: `docker compose restart api` on the box.
- **Keep AI free:** ensure `FREE_LLM_ONLY=1` and a working `FREE_LLM_KEY` (Groq).
  Nothing in automation should call Claude.
- **Add/rotate a credential:** in-app **Settings → Connection Center** (encrypted),
  or the box `.env` + `docker compose up -d api`.
- **Restart / logs (on the box):**
  ```bash
  cd /opt/bvtech-portal/opspilot
  docker compose ps
  docker compose logs -f api            # app logs
  docker compose logs lumina            # game realm
  tail -f /var/log/opspilot-deploy.log  # deploy cron
  ```
- **Force a redeploy:** `OPSPILOT_FORCE=1 bash opspilot/deploy.sh` on the box.
- **Force a site republish sooner than 30 min:** `rm /var/tmp/opspilot-last-publish`
  then run `deploy.sh` (or wait for the next deploy ≥ 30 min after the last publish).
- **Bring a game up by hand:** `docker compose up -d --build lumina` (or `volt-rush`).

---

## 11. Develop & improve — how to add features

1. Branch off `main`. Write code under `opspilot/app/` (new route in
   `api/routes/`, logic in `services/`, model + an Alembic migration in
   `migrations/versions/` if the schema changes).
2. Wire new routers in `app/main.py` (`include_router`). Add any new game/CSP path
   to the `_game_path` tuple in `main.py` if it's a game.
3. **Extend `scripts/smoke_test.py`** to cover the new feature (the suite often
   pins exact strings in `main.py`/pages — update those pins when you change them,
   or CI goes red). Run the suite locally (section 4) until green.
4. PR → CI green → merge → auto-deploy. Bump `APP_VERSION` in `config.py` for any
   change you want the deploy's version-gate to notice.
5. **New integrations:** add settings to `config.py`, read creds from env **or** the
   vault (`secure_config.get_platform(db, "<provider>")`), and degrade gracefully
   when unconfigured (never hard-fail a page because a connector is missing).

---

## 12. Gotchas & hard-won lessons

- **Cloudflare bot challenge** blocks automated requests to `portal.bvtech.org`
  (incl. CI health pings) with a 403 "Just a moment" — **not** an outage. Verify in
  a real browser.
- **Site-publish throttle:** `destination.publish` runs at most once / 30 min, and
  only during a deploy (which needs a new commit or version change). A page change
  can sit un-published until the next qualifying deploy — bump `APP_VERSION` or
  clear the stamp to force it.
- **Deploy lock:** `deploy.sh` uses `flock`; concurrent runs skip (prevents an OOM
  pileup). A "lock held — skipping" log line is normal — the next cron tick runs.
- **Smoke test pins exact strings** (e.g. the CSP game-path tuple, the seasonal
  theme markers, featured-game markup). Change the code → update the matching
  assertion in `smoke_test.py` or CI fails.
- **`node:sqlite`** (used by the Lumina realm) is experimental — it prints a warning
  but works on Node 22.13+/24.
- **Game asset proxying:** see the gzip/`content-encoding` gotcha in section 8.
- **`FREE_LLM_ONLY=1`** must stay set or automation could start spending Claude.

---

## 13. Health checks & where to look

| Symptom | Check |
|---|---|
| Is the app up / serving the right version? | `GET /api/health` (version + `autopilot.ticking`) |
| Daily posts missing? | `/api/health` autopilot block; in-app Doctor; `docker compose logs api`; restart api |
| Deploy not landing? | GitHub Actions CI + "Deploy to production"; `/var/log/opspilot-deploy.log` on the box |
| Site not updating? | 30-min publish throttle; last GitLab commit in project 83904008; Cloudflare cache |
| Email not sending? | M365 Graph secret (AADSTS7000222 = expired); `Mail.Send` permission |
| A game won't load (white screen)? | gateway gzip gotcha (§8); `docker compose logs lumina`; realm container running |
| AI content generic/"composer"? | `FREE_LLM_KEY` valid (Groq)?; `/api/...` AI diag; free providers reachable |

---

## 14. What NOT to touch without the owner's say-so

- DMARC → reject, MTA-STS → enforce, DANE (staged, on hold pending observation).
- Production deploys of anything risky (merge to `main` = live).
- Switching automation off Groq onto paid Claude (`FREE_LLM_ONLY` must stay `1`).
- The phone number — always **(210) 538-3669**.

_This document is the single source of truth for operating the stack without
Claude. Keep it updated as the system evolves._
