# Realm of Lumina • Dawnfall — Arcade integration plan

_Target: a portal-authenticated multiplayer game at `/arcade/lumina/`, linked
from the Arcade. Review branch `claude/lumina-dawnfall-staging-review`,
**deployment disabled**. Nothing public changes without Jordan's explicit
approval. Prepared 2026-12-13._

> Honors the brief in `Dawnfall_Claude_Code.md`: inspect first, preserve existing
> games/routes/CI/Arcade index, no deploy/merge/migration/DNS/proxy changes
> without approval, no secrets printed or committed.

---

## 0. Status — what's done vs. what needs your go

**Done this session (safe, local, nothing live):**
- ✅ Source mapped; product subset staged into `opspilot/games/lumina/`
  (`vale/` client, `realm/` server, `moderation.mjs`, `package.json`, `tests/`,
  `ops/`). The old root **Signal** game, `public/`, `Solo/` (2.3 MB transient
  sim) and the Signal `deploy/` files were **excluded** — per the brief, the
  solo HTML is never the multiplayer entry.
- ✅ Game's own test suite passes from the in-repo location: **38/38** full +
  **25/25** auth/class/nav subset (incl. "gateway proof binds identity, time,
  nonce, audience, path and method", "replay refusal and logout", "portal mode
  fails closed on missing HTTPS / wrong key").
- ✅ **Gateway↔realm Ed25519 interop proven** (6/6): a Python-minted
  `X-Vesper-Assertion` is accepted by the realm's real `realm/portal.mjs`
  verifier for the valid case, and rejected on method mismatch, path mismatch,
  wrong key, expiry, and tampering. Reproducible scripts:
  `opspilot/games/lumina/ops/interop-proof/{mint.py,verify.mjs}` (they generate
  their own throwaway keys; **no key material is in the repo**).

**Needs your explicit approval before I build/enable (next steps):**
1. Build the production gateway route (`lumina_gateway.py`) + the internal
   `lumina` compose service (not auto-started), both behind `LUMINA_ENABLED`
   (default **off** → prod unchanged).
2. Generate the **production** Ed25519 keypair into OpsPilot's secret store
   (private key never leaves the gateway; realm gets the public key).
3. Run the private staging rehearsal (2/4/8/16 browsers, two real portal
   accounts, logout revocation, expiry, denied user, wrong origin, restart under
   load) and report metrics.
4. Only then: propose the reversible cutover + Arcade link for your approval.

---

## 1. Verified environment (the real layout)

- **Portal:** FastAPI (`opspilot/app`) on Linode, in `docker-compose.yml`:
  `api` (expose 8000), `db` (postgres), `redis`, `volt-rush` (internal Node/ws
  game), `caddy` (TLS / or a Cloudflare Tunnel fronts it). Node **v22.23.5** on
  the box (satisfies Lumina's `>=22.13`).
- **Existing arcade-game proxy precedent (this is our template):**
  - `app/api/routes/game_proxy.py` reverse-proxies a Node game under `/signal/`
    (HTTP + raw WebSocket at `/ws`, forwards cookie, pins `Origin`) — "live with
    ZERO DNS/tunnel/Caddy changes."
  - `app/api/routes/kart.py` + the `volt-rush` compose service: an authoritative
    Node/ws game, **internal-only**, proxied at `/kart/ws`, and **explicitly NOT
    started by the api-only auto-deploy** (`docker compose up -d --build
    volt-rush` by hand). Falls back cleanly when down.
- **Static games** are bind-mounted into `api` and mounted via `StaticFiles`
  (`/arena`, `/graveyard-shift`, `/kart`). The Dockerfile copies only
  app/migrations/agent, so game dirs must be bind-mounted.
- **CSP middleware** (`app/main.py`) sets a game-specific policy for paths
  starting `("/arena","/graveyard-shift","/kart")` — Lumina's path must be added
  here.
- **Auth:** `core/deps.py` `current_user()` (cookie/Bearer/API-key) + roles;
  revocable DB sessions. This is the live portal session the gateway validates.
- **Arcade index** linking to the games: to be located (site repo vs a
  `pages_*` generator) — a link is **added**, canonical URLs unchanged.

## 2. Lumina identity contract (from `ops/PORTAL.md`, verified in code)

`realm/portal.mjs` in `AUTH_MODE=portal` requires, per request to
`POST api/portal`, `GET api/me`, and the `GET ws` upgrade:
- Header exactly `{"alg":"EdDSA","typ":"vw-portal+jwt"}`; Ed25519 signature.
- Claims `iss`/`aud` == config; `sub` = immutable opaque account id
  (`[!-~]{1,255}`, no email/name); `method` == HTTP method; `path` == exact
  forwarded pathname (no query); `iat`/`exp` int seconds, lifetime ≤ 30 s;
  `jti` 22–128 base64url, ≥128-bit, **single-use** (SQLite consumes it once,
  across restarts).
- Browser relays only the Secure HttpOnly `vw_portal` cookie (8 h); a new
  controller displaces the old (4001); re-proof every 15 min (4010);
  `POST api/logout` revokes + closes the socket (4003).

## 3. Routing proposal

- Permanent path **`/arcade/lumina/`** (per brief; the realm already expects this
  prefix in its `path` claim, e.g. `/arcade/lumina/ws`). First target is a
  **private portal-origin staging rehearsal**, not a public link.
- Same-origin for assets + JSON + cookie + WebSocket (served from
  `portal.bvtech.org`), so the host-only portal cookie authenticates — no cookie
  scope broadening.
- `lumina_gateway.py` (new, flag-gated) mirrors `game_proxy.py`/`kart.py`:
  - Serves the `vale/` static client under `/arcade/lumina/`.
  - Reverse-proxies HTTP + WS to the internal `lumina` compose service.
  - For each proxied call: validate the live OpsPilot session (`current_user`);
    **strip every client-supplied identity header** (any-case/duplicate
    `x-vesper-assertion`, etc.); mint a **fresh** method+path-bound Ed25519
    assertion (the proven minter); relay **only** the `vw_portal` cookie; pin
    `Origin`; check Origin on POST + upgrade.
  - Deny upgrades for signed-out/blocked/unauthorized users.
  - Hook OpsPilot logout → `POST api/logout` upstream (revoke + close socket).
- Private signing key lives **only** in the gateway's secret store; the realm
  holds the public key.

## 4. Compose / service (mirrors volt-rush — NOT auto-started)

```yaml
  lumina:                     # internal-only Node realm; manual bring-up
    build: ./games/lumina
    restart: unless-stopped
    environment:
      NODE_ENV: production
      AUTH_MODE: portal
      PUBLIC_ORIGIN: https://portal.bvtech.org
      PORTAL_ISSUER: bvtech-portal
      PORTAL_AUDIENCE: lumina-prod        # distinct staging vs prod
      PORTAL_PUBLIC_KEY: |                 # Ed25519 SPKI PEM (public only)
        -----BEGIN PUBLIC KEY-----
        ...
        -----END PUBLIC KEY-----
    volumes: [ lumina_data:/data ]        # dedicated persistent volume
    expose: [ "3120" ]                    # internal only; never published
```
Brought up deliberately with `docker compose up -d --build lumina` — the
api-only auto-deploy never starts it (same guarantee as volt-rush), so this is
**deployment-disabled by construction**.

## 5. Data / migrations
- Startup auto-upgrades to **schema 5** (`realm/migrations/001–005`). Staging
  uses a **fresh** SQLite DB on its own volume — **no migration against any
  existing world** without approval + a verified backup + a recovery rehearsal
  on a separate path (per `START-HERE.md` / `ops/ECONOMY.md`).
- Keep any existing `/arcade/vesperwake/` route intact until a cutover is
  approved; switching paths forces a fresh scoped login.

## 6. CSP
Add `/arcade/lumina` to the game-CSP branch in `main.py` and allow what the
`vale/` client needs (same-origin `connect-src`/`ws:` to the portal, local
fonts, `img/`media), scoped to that path only — no loosening of the global CSP.

## 7. Rollback sequence (fully reversible)
1. `docker compose stop lumina && docker compose rm -f lumina` — game gone;
   `api`/portal untouched.
2. Set `LUMINA_ENABLED=0` (default) — gateway routes vanish; nothing else moves.
3. Remove the Arcade link (one line) if it was added.
4. The `opspilot/games/lumina/` tree is inert data when the service is down.
5. No DNS/tunnel/Caddy/existing-service change was ever made, so there is
   nothing else to revert.

## 8. Test evidence (this session)
- `node --test` realm/portal/class/nav suites: **38/38** then **25/25** in-repo.
- Ed25519 gateway interop: **6/6** (accept valid; reject method/path/key/expiry/
  tamper). Scripts in `ops/interop-proof/`.

## 9. What I will NOT do without your explicit "go"
Deploy; merge to main; start the `lumina` service against production; run any
migration against an existing world; change DNS/tunnel/Caddy/public routes; add
the public Arcade link; broaden cookie scope. All of the above are proposed
here and wait on you.
