# OpsPilot → Resellable Multi-Tenant MSP SaaS Suite — Master Game Plan

_Owner: Jordan Polasek / BVTech LLC · Platform: OpsPilot (a.k.a. Pulse), portal.bvtech.org · Status as of 2026-12-13 · Codebase v1.183.0_

> This is the living master plan for turning OpsPilot from BVTech's in-house
> PSA/RMM platform into a **white-labelled, multi-tenant, resellable MSP software
> suite** that other MSPs can buy — either as a seat on the portal BVTech owns,
> or as their own fully-branded instance for a premium fee. It is grounded in a
> direct read of the codebase, not aspiration. Every claim below was verified
> against real files.

---

## 0. TL;DR (read this first)

- **OpsPilot is already a deep, working platform**, not a prototype. ~281 Python
  files / ~69K LOC, 84 route modules, 121 services, a real downloadable RMM
  agent, a native PSA (tickets/clients/deals/quotes/contracts/billing), Stripe
  billing, Argon2id+JWT+TOTP auth with RBAC, and a **white-label branding system
  that was explicitly built for resellers**. The full e2e smoke suite passes
  green today.
- **The one true gap for reselling to _other MSPs_ is the tenancy ceiling.**
  Today the tenant is `Client` (BVTech's customer) and staff (`OWNER`/`TECH`)
  see **all** clients. There is no `Partner` (reseller MSP) entity _above_
  Client. That's the central architectural work.
- **Recommended path: two tracks, Track A first.**
  - **Track A — Dedicated Branded Instance** (ship in weeks): sell another MSP
    their *own* portal (own subdomain, own DB, own brand). The platform already
    supports this; we harden provisioning + make branding reach *everywhere* +
    add licensing. **This earns revenue first and forces the white-label work
    that Track B also needs.**
  - **Track B — Shared Multi-Tenant Partner Portal** (the scalable play): add the
    `Partner` layer so many MSPs log into one portal, each isolated, each
    branded. Bigger, higher-risk refactor — done deliberately behind an
    isolation test harness.
- **In-house SaaS (BVTech runs it for its own clients) is the status quo and
  continues unchanged** underneath both tracks.

---

## 1. Current-state assessment (verified)

### 1.1 Architecture
- **Stack:** FastAPI + SQLAlchemy 2.0 (typed `Mapped[]` models) + Alembic
  migrations + Postgres in prod / sqlite in dev & CI. Redis available.
  Argon2id passwords, PyJWT, in-house RFC-6238 TOTP (no external dep).
- **Layout:** `opspilot/app/` → `api/routes/` (84 modules), `services/` (121),
  `models/__init__.py` (single ~98KB schema file), `core/` (config, db, deps,
  security, request_guard), `templates/`, `static/`, plus `agent/` (the RMM
  agent) and `migrations/`.
- **Entrypoint:** `app/main.py` wires ~60+ routers. `FastAPI(docs_url=None,
  redoc_url=None)` — API docs are closed by default (good).
- **Deploy:** `opspilot/deploy.sh` is a self-healing deploy (build → smoke-gate →
  promote → Cloudflare cache purge → site publish). Triggered two ways: a 2-min
  cron on the Linode box, **and** a failproof GitHub Actions SSH push-deploy
  (`.github/workflows/deploy.yml`) after CI passes on `main`. Box lives at
  `/opt/bvtech-portal`.
- **CI:** `.github/workflows/ci.yml` runs Alembic `up/down/up` + the e2e smoke
  test on sqlite on every push/PR. `build-agent.yml` compiles the agent to
  standalone Windows `.exe` + Linux binaries via PyInstaller and publishes them
  as GitHub Releases.

### 1.2 Identity, auth & RBAC (strong)
- `core/security.py`: Argon2id (+ rehash check), short-lived JWT access tokens,
  DB-backed **revocable** refresh sessions (`AuthSession`), TOTP MFA, **signed
  agent enrollment tokens scoped to a `client_id`** with TTL, API keys
  (SHA-256-hashed, revocable), HMAC webhook signing. OWASP-aligned.
- `core/deps.py`: `current_user()` (cookie / Bearer / `X-API-Key`),
  `require_roles()` guard factory, `assert_client_access()` (staff → any client;
  client users → only their own `client_id`).
- **Roles** (`models.Role`): `OWNER`, `TECH` (= `STAFF_ROLES`), `CLIENT_ADMIN`,
  `CLIENT_VIEWER` (= `CLIENT_ROLES`), `GUEST` (lowest — allow-listed read-only
  mailbox window only; `guest_scopes` table).
- Login hardening: per-minute rate limits + account lockout (fail-window + lock)
  in `config.py`. Staff SSO auto-provision by owned email domain; client SSO via
  M365/Google OAuth (`MS_OAUTH_TENANT='organizations'` default).

### 1.3 Multi-tenancy TODAY (the gap)
- **Tenant = `Client`** (`clients` table). `User.client_id` → a client;
  `Device.client_id`, `License.client_id`, `SupportTicket.client_id`,
  `SLAPolicy.client_id`, etc. `client_id` is referenced **1,115×** across the
  app and scoping is enforced per-route (e.g. `tickets.py` filters
  `SupportTicket.client_id == user.client_id` for client users).
- **Ceiling:** a single MSP (BVTech) operating many clients. `OWNER`/`TECH` are
  global — they see **every** client. **There is no entity above `Client`**, so
  a *second MSP* cannot be isolated from BVTech on the same instance today.
- **Implication:** for resale we either (Track A) give each MSP its own instance,
  or (Track B) introduce a `Partner` entity above `Client` and make staff
  scoping partner-aware everywhere.

### 1.4 PSA (native, real)
Tickets + threaded comments + internal-note isolation + SLA policies;
clients/contacts/companies; deals pipeline + **signable public quotes** (token
accept/decline → auto-converts to Client + drafts onboarding invoice — verified
green in smoke); assessments; contracts + contract-intel; AR aging; invoices;
time tracking + timers; projects; catalog/line-items; onboarding.

### 1.5 RMM (native, real)
- **Agent:** `agent/opspilot_agent.py` (+ `.ps1`, `install_service.bat`,
  `opspilot_remote.py`). Enrolls with a signed `client_id` token, checks in,
  reports software/updates/services, takes commands. Shipped as a no-Python
  standalone `.exe`/binary via Releases; installer can also pull the raw `.py`
  from GitHub raw (Cloudflare-free) so Bot-Fight-Mode never blocks installs.
- **Server side:** `/agents/*` (updates scan/install, reboot, services,
  software), `/devices/*` (+ `commands`, `detail`), `/alerts/*` (+ policies, ack,
  resolve, bulk, AI-explain), `/deployments/*` (approve/cancel/reject),
  `/detections`, monitoring + auto-remediation + offline-sweep engine (verified
  green). Patching service present.

### 1.6 Branding / white-label (built for resale — partial)
- `services/branding.py` docstring: _"Everything a reseller MSP needs to make the
  portal theirs… a reseller turns [Powered by] off to run the platform fully as
  their own."_ Fields: company, product, logo_url, accent + accent2,
  support_email/phone, website, company_address (CAN-SPAM footers),
  email_from_name, tagline, footer_note, **powered_by** toggle.
- `/api/branding`: public GET (login page reads it), `OWNER`-only PUT, audited.
- **Limitation:** it's **one global brand per instance** (a single `branding`
  vault row). Perfect for Track A (per-instance); for Track B it must become
  **per-partner**.
- **Leak risk:** brand/phone/`bvtech.org`/logo literals appear in ~20 service
  files (emails, PDFs, generated pages, agent). A reseller's brand must reach
  *all* of these — this is the Phase-1 "white-label everywhere" worklist.

### 1.7 Billing (real)
`services/stripe_pay.py`, `payment_methods.py`, `recurring_billing.py`;
`/billing` + `/invoices` + `/payments` routes; MRR/renewals rollup with tenant
isolation (verified green). This is client-billing (MSP → its clients). **Resale
billing (BVTech → partner MSPs) is a separate, new layer** (see §4.4).

### 1.8 Integrations
Microsoft 365 Graph (app-only, multi-tenant), Anthropic/Claude (with a
free-LLM fallback chain so automation never depends on paid tokens), Cloudflare
(cache purge), GitHub (agent releases + site autopost), QuickBooks, HubSpot,
Google (GBP/OAuth), M365 SSO.

### 1.9 Maturity verdict
**Genuinely production-grade** for a single MSP. The security model, the test
discipline (green e2e + migration up/down/up in CI), the self-healing deploy, and
the breadth of real PSA+RMM features are well above "prototype." The work ahead
is **productization for resale**, not building the core.

---

## 2. The core architectural decision — tenancy model

| | **Track A: Dedicated Branded Instance** | **Track B: Shared Multi-Tenant Partner Portal** | **In-house SaaS (status quo)** |
|---|---|---|---|
| What the MSP gets | Own subdomain, own DB, own brand | A branded, isolated space on BVTech's portal | BVTech serves its own clients |
| Isolation | **Physical** (separate DB/instance) — strongest | **Logical** (`partner_id` scoping) — needs test harness | n/a |
| Eng. effort | **Low** (already ~supported) | **High** (new `Partner` layer across ~84 route modules) | none |
| Marginal cost/partner | Higher (a running instance each) | Low (one platform) | n/a |
| Time to first revenue | **Weeks** | Months | now |
| Price point | Premium / "your own portal" | Per-seat / per-endpoint SaaS | n/a |
| Risk | Ops sprawl (many instances) | Cross-tenant data-leak bugs | n/a |

**Recommendation: build Track A first, then Track B.** Track A earns revenue
fast, de-risks the model with real paying MSPs, and — crucially — forces the
"brand reaches everywhere" and "clean provisioning" work that Track B depends on
anyway. Track B then reuses all of it and adds the `Partner` scoping layer.

---

## 3. Target architecture

### 3.1 Track A — Dedicated Branded Instance
Each partner MSP = one deployment (own subdomain e.g. `portal.theirmsp.com` or
`theirmsp.bvtech.app`, own Postgres DB, own secrets, own brand). Deliverables:
- **One-command provisioner** (`scripts/provision_instance.py`): new DB →
  `alembic upgrade head` → seed bootstrap `OWNER` → set brand (company, product,
  logo, colors, support email/phone, `powered_by=off`) → mint agent-enroll
  secret → health-gate. Idempotent, logged.
- **Brand-everywhere pass** (shared with Track B): no `bvtech.org`, BVTech logo,
  or `(210) 538-3669` leaks in emails, PDFs, generated pages, the agent UI, or
  download filenames unless that instance is BVTech's.
- **Per-instance licensing/activation** (`services/license_guard.py`): a signed
  license (plan, endpoint cap, expiry) checked at startup + daily; soft-degrades
  (read-only) on expiry rather than hard-failing.
- **Isolation is physical** → inherently safe; no cross-tenant query risk.

### 3.2 Track B — Shared Multi-Tenant Partner layer
Introduce `Partner` **above** `Client`:
```
Partner (reseller MSP)  1─┬─*  Client (end customer)  1─┬─*  Device
                          └─*  User (staff of that MSP)  └─*  User (client users)
```
- **Data model:** new `partners` table; add nullable→backfilled `partner_id` to
  `Client`, `User`, and every tenant-owned table; BVTech itself becomes
  `Partner #1` so existing data migrates cleanly.
- **Scoping:** a `require_partner_scope` dependency + a query helper that *always*
  filters staff queries by `user.partner_id` (OWNER/TECH become partner-scoped;
  a new `PLATFORM_ADMIN` super-role is the only cross-partner view). The 1,115
  `client_id` sites get a partner-aware base query.
- **Per-partner branding:** `branding` vault row keyed by `partner_id`;
  `public_branding(db, partner_id)` resolves brand from the request's
  host/partner.
- **Agent enrollment chain:** enrollment token carries `partner_id`+`client_id`;
  agent reports route to the right partner only.
- **Guardrail:** an **isolation test harness** (two partners, assert neither can
  see/mutate the other's clients/devices/tickets/invoices via any route) runs in
  CI and gates every deploy.

### 3.3 Shared foundation (both tracks need)
Brand-everywhere, clean provisioning, licensing, resale billing, per-tenant
secrets vault, backups + restore drills, and an admin "platform console."

---

## 4. Resale / go-to-market model

### 4.1 Two products
1. **OpsPilot Partner Portal (SaaS seat)** — Track B. Priced per technician seat
   and/or per managed endpoint. Fastest for the partner to start; BVTech runs the
   infra.
2. **OpsPilot Dedicated** — Track A. The partner's *own* branded portal + DB +
   subdomain. Premium setup fee + higher monthly. "Run it as if you built it."

### 4.2 Packaging (illustrative — owner to set real prices)
- Tiers by endpoint count + feature gates (RMM-only / PSA-only / full suite /
  automation + AI add-on). Feature gating via the license/plan flag, not forks.
- Add-ons: branded mobile-friendly client portal, AI automation, VMC/BIMI-style
  branded reports, dedicated instance.

### 4.3 What "franchise software" means concretely
A partner MSP signs up → gets a branded portal → downloads *their* branded agent
→ deploys to *their* clients → runs tickets/alerts/patching/billing under *their*
logo. BVTech is the software provider (and can offer NOC/SOC overflow as a
service on top). This is the TSP/"MSP-in-a-box" model.

### 4.4 Resale billing (new layer)
BVTech→partner billing is distinct from partner→client billing. New
`subscriptions` concept at the `Partner` level (Stripe, metered by
seats/endpoints), separate from the existing client invoicing. Dunning +
license-state sync (unpaid → read-only degrade).

### 4.5 Legal / compliance (owner + counsel — not code)
Reselling software other MSPs use to manage *their* regulated clients needs:
a reseller/partner agreement, a Data Processing Addendum, clear
data-ownership + breach-notification terms, and a support SLA. **Flagged, not
drafted here** — no fabrication of legal terms. A SOC 2 readiness path makes the
suite enterprise-sellable (see §6).

---

## 5. Phased roadmap

> Each phase is independently shippable, test-gated, and done on the dev branch
> with MRs. Production deploys (merge→main→SSH to Linode) only on explicit
> owner approval.

**Phase 0 — Baseline & harness ✅ DONE (2026-12-13)**
- ✅ Green e2e baseline reproduced locally (sqlite, clean venv). ✅ Migrations
  up/down/up. ✅ White-label leak audit (Appendix A). ✅ This plan committed.

**Phase 1 — White-label everywhere (shared foundation) ⬅ NEXT**
- Audit + fix every hardcoded brand/phone/domain/logo leak (emails, PDFs,
  generated pages, agent, download names). Drive them all through
  `branding`/settings. Deliverable: a "brand-neutral build" that shows a test
  brand with zero BVTech leakage. Test: brand-leak grep gate in CI.

**Phase 2 — Track A: Dedicated-instance provisioning + licensing**
- `provision_instance.py` + `license_guard.py` + ops runbook. Test: provision a
  throwaway "DemoMSP" instance in CI, run the full smoke suite against it,
  assert zero BVTech branding.

**Phase 3 — Track B foundation: the `Partner` layer**
- `partners` table + `partner_id` everywhere + backfill BVTech as Partner #1 +
  `PLATFORM_ADMIN` super-role + partner-aware base query + per-partner branding.
- **Isolation test harness** (two partners, exhaustive cross-access assertions)
  added to CI as a hard gate. This phase is large and will be split into
  sub-MRs (schema → scoping → branding → agent chain → UI).

**Phase 4 — Resale billing + partner self-service signup + platform console**
- Partner subscriptions (Stripe, metered), partner onboarding/signup, and a
  platform-admin console (list partners, usage, license state, impersonate for
  support with audit).

**Phase 5 — Polish, tool-by-tool completeness pass**
- Walk every client-facing tool: works, branded, downloadable where relevant,
  does its job, no dead ends. Fix/finish stubs. Expand the smoke suite per tool.

**Phase 6 — Enterprise readiness**
- Backups + tested restore drills, per-tenant secret isolation review,
  rate-limit/abuse review for a multi-partner world, status page, SOC 2
  readiness checklist (controls, logging, access reviews).

---

## 6. Security & compliance for multi-tenant SaaS
- **Isolation tests are non-negotiable** (Phase 3 harness, CI-gated).
- Per-tenant secrets: confirm no shared signing keys across partners (agent
  enroll secret, JWT secret) in Track B; Track A is naturally separated.
- Audit log already exists (`services/audit`) — extend to carry `partner_id` and
  cover impersonation.
- Backups + **restore drills** (not just backups) per instance/DB.
- Honest posture language only (no "certified" claims) — mirror the website's
  HIPAA-*aligned* standard.

## 7. Testing & release strategy
- Keep CI's migration up/down/up + e2e smoke as the floor.
- Add: brand-leak gate (Phase 1), dedicated-instance provision test (Phase 2),
  cross-tenant isolation harness (Phase 3), per-tool coverage (Phase 5).
- Staging: provision a `demo` instance to click through before each prod deploy.

## 8. How we run this program
- **Multi-session effort.** Each phase = its own focused session with this doc as
  the anchor. Dev branch `claude/pulse-rmm-msp-features-c4ug25`; MR per sub-phase;
  prod deploy only on explicit approval.
- Recommend a **fresh chat per phase** (keeps context sharp); this doc + the MR
  history carry state between them.

---

## 9. Decisions & open items

**Decided 2026-12-13 (owner):**
- ✅ **Track A first** (Dedicated Branded Instance), then Track B. In-house SaaS
  continues underneath both.
- ✅ **Fresh chat per phase.** This doc + MR history carry state between sessions.

**Still open (owner, when relevant to each phase):**
1. **Dedicated-instance hosting:** more Linode boxes, or containerize for
   one-box-many-instances? (Phase 2 decision.)
2. **Subdomain strategy:** `*.bvtech.app` for partners, or bring-your-own-domain?
3. **Pricing** (owner sets real numbers).
4. **Legal:** partner agreement + DPA (owner + counsel).

_This document is the source of truth; update it as phases land._

---

## Appendix A — Verified white-label leak audit (2026-12-13)

Quantified brand leakage (`BVTech` / `bvtech.*` / `(210) 538-3669` literals):

**Key insight — "product" vs "operator growth machine".** The large leak counts
live in BVTech's **own marketing/growth subsystem**, which is *not* part of what
a reseller runs and should **stay BVTech-branded**:
- `content_autopilot` (35), `jp_site` (15), `outbound` + `outbound_campaigns`,
  `news_digest`, `blog_autopilot`, `seo_boost`, the `pages_*` **site publishers**,
  `academy` marketing, `threat-map` public page, and the `games/` tree.
- **Architectural consequence:** draw a clean boundary. The **reseller SKU** =
  PSA + RMM portal + agent + client-facing tools + branded reports/emails. The
  **BVTech growth module** (content/outbound/site-publishing/games) is
  operator-specific and ships only to BVTech's own instance. This boundary
  becomes a feature flag / module split in Phase 1.

**In-scope product surface — the real Phase-1 worklist (small & tractable):**

| File | Leak hits | Note |
|---|---|---|
| `app/templates/dashboard.html` | 49 | main portal shell — drive all brand from `branding` |
| `agent/opspilot_agent.py` | 12 | agent UI/strings — must show the partner's brand |
| `app/api/routes/download.py` | 10 | download names/paths ("opspilot-agent") |
| `app/templates/unsubscribe.html` | 8 | CAN-SPAM footer → `branding.company_address` |
| `agent/opspilot_agent.ps1` | 8 | installer strings |
| `app/templates/login.html` | 7 | already reads branding partly — finish it |
| `app/services/pages_pdf.py` | 7 | borderline (public PDF tools = growth) |
| `app/services/posture_report.py` | 6 | client-facing report — must be branded |
| `app/services/email.py` | 6 | transactional email chrome |
| `app/services/branded_pdf.py` | 5 | **does NOT import `branding` yet** — the "branded" PDF isn't white-labelled |

~118 hits across ~10 files — a focused, finishable Phase-1. **First concrete fix
identified:** wire `services/branded_pdf.py` (and `posture_report.py`) to
`services/branding.public_branding()` so client-facing PDFs carry the operator's
logo/company/colors instead of hardcoded BVTech.

**Baseline proof (2026-12-13):** full v1.183.0 e2e smoke suite + Alembic
`up/down/up` reproduced **green** locally on sqlite in a clean venv.

