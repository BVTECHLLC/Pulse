# Multiplayer host

## Portal campaign and existing travelers

Open Nine Shores at `/arcade/lumina/` to sign in or create a traveler. The Crystal Accord runs at `/arcade/lumina/accord/` inside the same process. The parent game owns account and roster changes. The campaign accepts the current Portal, verified game mail or private game session. Its game and API routes create no additional credentials. Local tests exercise signed assertions and synthetic mail identities without delivering messages.

The character picker uses the current roster and all six slots. Selecting a traveler opens a separate campaign save bound to the account ID and immutable character ID. The server checks ownership at each join. A preview never creates a campaign record. An incomplete source record prevents import and leaves the previous save untouched.

The first join copies the following progress when available.

- Class, level, XP, equipment tier, gold and farm shells converted to crystals, combat resources and supported inventory items.
- Garden beds, harvests still growing in the beds, seeds, friendship, five farm skills, the catch book and Moon elk unlock.
- Camp stock, meals, timber, scrap and harvest count. Existing vault deposits become scrap. The settlement converter maps cabins, towers, vaults and planters into up to eight building lots and refunds remaining parts in timber.

After that first copy, achievements and spending stay in the campaign where they happened. Returning to Nine Shores restores access to its original world, earlier progression, unsupported cosmetics, quests, escrow listings and exact district layouts. Neither world can overwrite the other world’s campaign record. The downloadable solo file and local guest host also have their own saves.

The Portal host uses `DATA_DIR/vesper.sqlite` for Nine Shores and `DATA_DIR/accord/accord.sqlite` for the expansion. In production the parent creates a pre-expansion backup under `DATA_DIR/snapshot-before-accord-v1/` if it does not already exist. Preserve both live databases and this backup. The one-time snapshot only covers Nine Shores. Keep ongoing backups for both campaigns. For rollback the operator can set `LUMINA_ACCORD=0` and restart the parent server, leaving both databases intact.

The sidecar build uses `backend/mount.mjs`. Its parent handles origin checks, authenticated roster changes and logout. To repeat the integration tests inside the combined Portal source, run `node --test tests/accord.mjs` from `opspilot/games/lumina/`. This exercises the old game, signed Portal roster, verified mail session, WebSocket handoff, independent class change and restart. It checks the original player values and pre-expansion backup digest.

## Start a local world

With Node 24, the prebuilt release runs with `node host/lumina.mjs` from the extracted project root. To rebuild from source, run the following in the same directory.

```sh
npm ci
npm run build
npm start
```

Open [the local realm](http://127.0.0.1:8787/). Use two browser profiles to test two travelers. Two tabs of one profile control one hero. Joining from the newer tab disconnects the older tab. Check [the health endpoint](http://127.0.0.1:8787/health) for the active count. The host serves files only from `dist/`. For automated checks, run `node --test tests/server*.test.mjs`.

Each host runs one world for up to 16 concurrent players. The shared simulation resolves movement, hazards, combat, rewards, farming and quests at 30 steps per second and sends up to 15 snapshots per second. Zone peers see the public appearance and actions of other characters. Only each player receives their own pack and private notices. Explosion events are collected once per broadcast. The socket negotiates compression and limits message size, command rate and stalled readers.

For a short, repeatable load check, run `node backend/bench.mjs`. This creates a temporary host and 16 local clients, simulates eight seconds of Emberblast combat, prints per-client snapshot frequency and incoming bandwidth, and removes the temporary world. These measurements cover local transport and simulation. They exclude GPU rendering, remote networks and the Portal proxy.

## Saves

The default server stores characters in `.lumina/accord.sqlite`. Use `LUMINA_DATA_DIR` for a separate persistent volume outside the static files. Run one writer per database. The host commits saves at join, every five seconds, on disconnect and on a clean stop. A sudden crash can lose the last interval. Enemy health, scenery destruction, weather and battle timers restart with the host. An unsafe saved position returns the hero to the harbor.

An opaque guest cookie identifies a local browser for 90 days from its latest visit. A guest loses access after clearing cookies or changing browser profiles. An identical display name does not grant access. The downloadable standalone game's save is separate. This release uses one active traveler per account.

## Separate host with a trusted identity gateway

The bundled verifier and username checks come from the Lumina sidecar at `BVTECHLLC/Pulse` commit `0f2347ee3457d6753b7bb2d7a919ab552f324100`. The existing Python gateway remains external. Keep its private signing key, Portal session cookie and email credentials outside the browser and game server.

| Setting | Value |
| --- | --- |
| `HOST`, `PORT` | Default loopback, port 8787. For an isolated compose service reached by the existing gateway, configure its internal address and port, typically 3210. |
| `PUBLIC_ORIGIN` | HTTPS origin without a path or trailing slash. Required for non-loopback serving and Portal mode. Terminate TLS at a trusted reverse proxy with WebSocket upgrades. |
| `BASE_PATH` | Default `/` locally or `/arcade/lumina/` in Portal mode. Keep a trailing slash. |
| `AUTH_MODE` | Default `local` for guest sessions. Set `portal` to require gateway identity. |
| `PORTAL_PUBLIC_KEY` | Gateway Ed25519 public key in PEM format, with actual newlines. |
| `PORTAL_ISSUER`, `PORTAL_AUDIENCE` | Exact values configured in the gateway. |
| `LUMINA_DATA_DIR` | Separate writable directory for the new database and its writer lock. |

The gateway supplies a fresh method- and path-bound assertion on a signed-in WebSocket upgrade. Portal connections renew via reconnect after 15 minutes. The game-only mail flow accepts the gateway's signed exchange at `api/portal` and creates an eight-hour scoped `vw_portal` cookie. The existing gateway must handle email verification and the browser must already have established the appropriate session. Synthetic gateway tests cover both flows. No live SSO, email delivery or migration ran as part of this build.

## Optional offline import for a separate host

The integrated Portal campaign performs its own on-demand conversion. The following operator tool is for a separate one-character host only. Use an offline, self-contained SQLite backup of the old v5 game database. Do not point the importer at the live directory. Keep both backups. Set the new host's `LUMINA_DATA_DIR` and original `PORTAL_ISSUER` first. Stop the new host before writing.

```sh
node backend/import-legacy.mjs /backups/vesper.sqlite
node backend/import-legacy.mjs /backups/vesper.sqlite --write
```

The first command checks the source in read-only mode and reports the eligible count. The second inserts missing characters in one transaction and skips existing owners. Run before first login. Slot 1 is the original account hero. Add `--slot 2` through `--slot 6` to select an alternate slot for accounts with that slot. Importing additional slots will never replace an existing hero.

Matching requires the preserved subject digest for the configured Portal issuer or verified mail issuer. The importer reads no passwords, tokens or signing keys. It maps class, level, bounded XP, equipment tier, gold plus farm shells into crystals, combat resources, supported bag items, the 24 crop and seed pairs, garden beds, friendship and farm skills. Older catch types become fish. Cedar, obsidian and prisms become fir, ore and shards. Prior map positions, quests, market listings, district structures, outfits, unmapped items and unlinked local accounts stay in the old backup. New heroes begin in Lumina Harbor.

## Session status

On the separate host, a same-origin GET of `api/me` returns `portal`, `signedIn`, `mode` and an optional `hero` preview containing only the current name and job. Local play reports `guest` with `signedIn` false. Portal mode reports `required` until a valid signed assertion or scoped game mail session provides `portal` or `mail`. A disconnected browser can resume on the same identity. Close code 4001 means another tab took control, 4003 means logout, 4010 means the session lease needs renewal and 4016 means the world has 16 players.
