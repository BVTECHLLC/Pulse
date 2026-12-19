# Multiplayer host

## Portal travelers

The Portal lobby at `/arcade/lumina/` owns sign-in, roster changes and logout. Both coast clients accept the same Portal, verified game email or private game session. The host checks the immutable account and traveler IDs at each crossing. A transfer saves the outgoing traveler and closes the old controller. The new connection uses the selected slot without prompting for another sign-in.

## Save merge and recovery

The parent host runs [the unification step](../../realm/confluence.mjs) before serving the world. It reads the previous `DATA_DIR/accord/accord.sqlite` in read-only mode if present. It takes and verifies a backup of the primary database and any previous Harbor database in `DATA_DIR/snapshot-before-union-v1/`. Retain the whole directory including its manifests.

Every existing traveler is matched by owner and slot identity. The records and `lumina_union_v1` marker commit in one SQLite transaction. Unmatched Harbor records or a failed integrity check stop startup. Resolve the source mismatch before retrying. Never delete unmatched records or the marker to force a new import.

The previous importer did not record the starting values it copied. For a traveler who played both coasts the merge keeps the higher of island gold plus farm shells and Harbor crystals. It uses the higher overlapping item quantities after accounting for converted materials. This avoids granting the starting inventory twice. Independent earnings since the split cannot always be reconstructed. The stronger level and XP pair and best gear carry over. The latest save determines class and starting coast. Regional quests, houses, districts and trading records retain their own details.

After the merge, back up `DATA_DIR/vesper.sqlite` with [the backup tool](../../ops/backup.mjs). The character record includes a versioned `mission_state.luminaAtlas` for Harbor progress, last coast and levels above the legacy column limit. Use the latest unified backup for ordinary recovery. Stop writers, preserve the current volume and restore to an empty directory. Restoring the pre-merge pair with the older server rolls progress back to the time of that snapshot.

Run `npm run test:lumina` from the parent directory to exercise the integration with temporary databases and synthetic identities. The standalone guest host and downloadable solo file use local identities. They never read the production database.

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

## Local host saves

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
