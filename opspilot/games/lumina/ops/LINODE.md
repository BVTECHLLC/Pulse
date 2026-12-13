# Realm of Lumina on BVTech

**Private staging proposal only.** No live route, service, database, tunnel or public link has changed. Get Jordan’s approval before changing services, deploying, migrating data or restoring production.

## Verify the existing stack

The VOLT RUSH v3 handoff describes `bvtechllc/pulse`, OpsPilot FastAPI, Docker Compose, a Linode host and Cloudflare Tunnel. It mentions a separate Workers site and a deployment job that rebuilt only the API. Treat these as historical notes. Verify the current [Arcade](https://bvtech.org/arcade/) and confirm the intended URL. The earlier `/aracde/` spelling needs confirmation before routing.

Compare the current branch, `opspilot/app/main.py`, `opspilot/app/api/routes/kart.py`, Compose services, tunnel routes, arcade page and deployment job. Verify Node 24, available RAM, CPU, disk latency and transfer allowance. Use read-only access or redacted files. Exclude credentials, private headers and database rows from handoffs.

## Route the game

1. Start on a restricted staging hostname with disposable data. Run one non-root Node process on a private network with dedicated storage, resource limits and no portal secrets. Keep the portal operational if the game stops.
2. Reserve `https://bvtech.org/arcade/lumina/` for the game, linked from the existing Arcade index. Rehearse the matching path on the private portal stack first. The alternate portal-hosted address is `https://portal.bvtech.org/arcade/lumina/`. Serve HTML, assets, API and socket on a single browser-facing origin. Preserve the trailing slash and existing games.
3. Match the game prefix before catch-all routes. Preserve full paths, including `/arcade/lumina/ws`. Relay GET, HEAD, JSON POST, browser Origin and WebSocket upgrades and close codes. Disable socket buffering. Allow idle time beyond the 10-second ping interval. Avoid automatic POST retries.
4. In local-password mode forward only `vw_session` to Node and only its matching Set-Cookie back. In portal-only mode forward only `vw_portal` and inject fresh signed proof for the three specified routes. Follow [the portal contract](PORTAL.md). Preserve Path, HttpOnly, Secure and SameSite. Strip portal credentials. Bypass caching for APIs, health, sockets and session responses. Redact cookies, tokens, private headers and request bodies throughout.
5. A path shares its host’s browser security boundary. Review session exposure, script access, service workers and CSP. Use a dedicated game hostname if the portal cannot trust the game frontend. Framing is disabled. Local accounts and verified portal subjects stay separate. A portal login can only create or resume its own mapped character.
6. To keep `https://bvtech.org/arcade/lumina/` in the address bar, use an authenticated edge-to-origin reverse proxy for that prefix. Preserve paths, cookies and upgrades. Keep origin credentials server-side. Review business-site isolation. Choose one canonical origin, update `PUBLIC_ORIGIN` and require fresh login after a hostname change.

## Configuration

| Variable | Staging plan |
| --- | --- |
| `NODE_ENV` | `production` behind HTTPS |
| `PUBLIC_ORIGIN` | Exact browser HTTPS origin without a path or trailing slash |
| `BASE_PATH` | `/arcade/lumina/` |
| `HOST`, `PORT` | Default `127.0.0.1`, `3210` for a host-local proxy. Inside isolated Compose use `0.0.0.0` with no published port |
| `DATA_DIR` | Mount the entire private writable local directory outside the web root, including SQLite journals and the writer lock |
| `AUTH_MODE` | Default `local`. Use `portal` only with the gateway, issuer, audience and public verification key described in [PORTAL.md](PORTAL.md) |
| `TRUST_PROXY` | Default off. Enable only if the isolated proxy replaces X-Forwarded-For with a validated client address |

Without trusted forwarding, proxied players share one IP quota. Per IP, allow 10 registrations per hour, 20 logins, 90 API posts, 180 profile reads and 80 upgrades per minute. Each socket accepts 48 frames per second. A character gets one session and one active controller. Local password sessions last seven days. Portal sessions last eight hours with 15-minute socket leases. Code 4001 means replaced and 4003 means logout or expiry.

## Release checks

- From the package root run `npm test`, `npm run test:lumina` and `node ops/local-capacity.mjs` against temporary fixtures.
- Check `GET /arcade/lumina/health` for HTTP 200 and `{"ok":true}`. Verify two independent sign-ins and an actual socket upgrade through staging. Test shared loot, disconnects, recovery, logout, cross-origin rejection and a stopped game service. Recheck existing portal routes. Include desktop and physical phone tests.
- Keep the 16-player cap. [Development loopback measurements](LOOPBACK.md) averaged 9.78 snapshots per second per player with roughly 3.57 GB/hour outbound JSON at full capacity. Those short trials exclude TLS, portal traffic and asset downloads. Stage 2, 4, 8 and 16 players with combat, reconnects and logins alongside portal traffic. Run a longer soak before raising capacity.
- Track JSON restart, join, leave and rate-limit events. Monitor 5xx errors, CPU, memory, disk space, write latency, traffic, portal response times, backup age and snapshot gaps. Targets are 20 simulation ticks and 10 snapshots per second. Keep one writer per database.
- Review custom WebSocket handling, account recovery, abuse response, age and privacy policy, optional audio rights and a named incident contact before opening registration.

## Recovery drill

Use a local test copy with an initialized default data directory. This release uses SQLite schema 5. The backup tool accepts recognized realm snapshots from schemas 1 through 5. Startup performs pending migrations, so start it on an isolated restored copy first. See [trade recovery](ECONOMY.md) for the ledger checks. Both destinations must be new. Choose fresh names each time.

```text
node ops/backup.mjs backup ./vesper-data ../snapshot-drill-01
node ops/backup.mjs restore ../snapshot-drill-01 ../restored-drill-01
```

The online SQLite backup includes committed journal data and a checksum manifest. Protect the entire folder, including account hashes. Restore checks integrity and invalidates sessions. Point a separate local instance at the restored directory. Verify login, inventory, cooldowns, bell and boss state, pending personal relics, collected keys, final claim, appearance, selected class, charge, ability timers and escrow. The old binary requires a pre-upgrade snapshot.

Propose 24 hourly snapshots and seven encrypted daily off-host copies. Confirm acceptable loss and measure restore time. Test before migrations. A process crash can lose roughly one second of movement or passive healing. Combat and reward commits are immediate. Disk loss depends on the newest usable backup.

**Rollback.** Isolate the game route, drain players and gracefully stop its writer after approval. Preserve the failed release and take a fresh snapshot. Revert the route and image only if schema-compatible. Otherwise verify a pre-migration backup in a new directory, quantify newer progress at risk and get explicit approval before changing the data pointer. Keep the original directory intact. Verify health and a real sign-in before reopening.

## Container template

The optional `ops/Dockerfile` expects the project root as its build context. Its matching ignore file restricts the context and excludes local data and optional audio. Inspect the built image before any staging use. Supply an approved HTTPS origin at runtime. Mount a private volume writable by the image’s non-root user at `/game/data` and mount a separate private backup destination if using the in-container utility. Without a persistent volume a container replacement can lose all progress. Keep the container isolated on the private network and avoid any host port mapping. The template has not been built on Linode.

For the final BVTech address, the browser should see only the apex game prefix and `wss://bvtech.org/arcade/lumina/ws`. The portal or tunnel can act as an upstream, subject to reviewing the actual routing files. Only a single proxy path should reach the game. Do not allow untrusted traffic to select an alternate public origin.
