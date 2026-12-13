# Realm of Lumina • Dawnfall • BVTech integration brief for Claude Code

## Brief from Jordan

This is the Dawnfall class and combat upgrade to Realm of Lumina, originally Vesperwake. Prepare Realm of Lumina for a **private staging review** with existing BVTech portal access. Work on a review branch with deployment disabled. Preserve current games, accounts, portal access checks, route names, CI gates and the Arcade index. Do not deploy, merge, change live services, run migrations against an existing world or change DNS, proxy, tunnel or public routes without explaining the specific change and obtaining Jordan’s approval. Do not print or commit tokens, passwords, cookies, private configuration, signing material, personal records or database contents.

## 1. Check the real environment before editing

Inspect the current BVTech website and portal repositories. Historical material mentions a Workers site, OpsPilot/FastAPI, Docker Compose and a Linode tunnel. Verify the actual layout, deployment triggers, access policy, account issuer, immutable user ID, current logout behavior, WebSocket support and available resources. Look for the existing arcade game proxy pattern. Confirm which changes trigger automatic publication before pushing anywhere.

The supplied package contains the original Signal source alongside the upgraded game. For this game use `vale/`, `realm/`, `moderation.mjs`, `package.json`, `tests/` and `ops/`. Use `node realm/server.mjs` or `npm run lumina`. The central content registry is `vale/luminaConfig.js`. The shared class definitions are in `vale/classes.js`. The root Signal server and its deploy files run a different game. The standalone HTML runs a transient simulation and has no connection to an online character. Never use that file as the multiplayer entry point.

Return a short file-by-file plan, routing proposal and rollback sequence. If anything important is absent, request only the missing redacted code or configuration. Do not request secrets in chat.

## 2. Adapt the gateway, preserving isolation

1. The intended permanent location is a link from the [Arcade](https://bvtech.org/arcade/) to `/arcade/lumina/`. Preserve existing routes. Treat the earlier spelling `/aracde/` as unconfirmed. Do not create an alias or change canonical URLs silently. A private portal-origin staging rehearsal is the first target.
2. Use a single same-origin browser path for assets, JSON, cookies and the WebSocket. A host-only cookie for portal.bvtech.org will not authenticate an apex-domain request. Choose an existing BVTech identity flow that works for the chosen origin. Prefer a portal-hosted game linked from the apex until a reviewed same-origin gateway exists. Do not broaden cookie scope to all subdomains. Confirm game origin isolation, CSP, storage and service worker boundaries before choosing a permanent host.
3. Follow [ops/PORTAL.md](ops/PORTAL.md). Reuse existing server-side session validation, account status and authorization. The trusted gateway strips all incoming identity headers and generates fresh, method- and path-bound Ed25519 assertions. Configure portal-only mode. Keep the private signing key exclusively in the gateway’s secret store. The game receives a public verification key. Never pass a portal password to the game. No automatic linking by email or name.
4. Pass through the dedicated game cookie only and handle websocket upgrades with fresh proof. Ensure portal logout revokes the game session and closes the socket. Deny upgrades for blocked, signed-out or unauthorized users. Test stable subject mapping with distinct users and with a colliding display name. If the existing auth contract is incompatible, document the gap and propose an adapter before changing it.
5. Follow [ops/LINODE.md](ops/LINODE.md). Preserve the entire prefix, the exact browser origin and the WS upgrade. Expose only the trusted proxy. Start with one private Node 24 process, a dedicated persistent volume and explicit resource limits. Keep registration isolated. Verify health, restart policy and monitoring. Review the actual Compose and CI files to ensure an API-only rebuild cannot silently skip the new game.

## 3. Rehearse the Lumina upgrade

Use the accompanying Lumina_Dawnfall_Source.zip. Keep the prior Lumina release and its live data isolated. Retain the private Vesper protocol names, cookie names, database name, immutable identities, account numbers, escrow and historical reward IDs. Switching the game path requires a new scoped login. Keep any existing /arcade/vesperwake/ route intact until cutover is approved. Keep writers separate. Rehearse on a verified restore in a fresh directory with a separate port. Startup upgrades to schema 5 automatically. Test on a recovered copy. Retain the previous image and a pre-migration backup together. Use [ops/ECONOMY.md](ops/ECONOMY.md) for field mapping.

Test an old character, an open lot, first Guardian, collecting a keystone after a disconnect, ordered gates, final claim, side missions, co-op credit, Arena opt-in and the safety rim. Check that a second browser cannot control the same identity at once. Inspect the release under load. Never trust the solo file or browser-reported inventory, unlocks or positions.

## 4. Test the new class system

- The sign-in payload now includes a private character summary. Check the roster for a local character and two different portal subjects. The client should never decide which account a character belongs to.
- Check that an existing schema 4 character keeps all holdings with Arcanist as the starting class. Change to Bastion via L in Dawnwell. Wait five seconds, change hero appearance, disconnect, then sign in again. Check that appearance, charge, maximum health and timers match the realm.
- Play Nightblade and Lifebinder together against Briarhart. Test support credit using an actual wound, the taunt and guard in a group encounter, a locked target going out of range, a player leaving during a cast, repeated ultimate inputs and switching in a dangerous area. Confirm that spectators, arena opt-in and the safety rim still work.
- Load the new browser files together with the matching realm build. Verify that `vale/classes.js`, `vale/interface.js`, `vale/navigation.js` and `vale/dawn.css` reach the browser along with the existing modules. Do not deploy the Solo folder. Confirm right-click, drag, Tab targeting and the clickable action bar on the staging path.

## 5. Prove readiness before requesting deployment

Run the checks in [START-HERE.md](START-HERE.md) against temporary databases. Make a consistent backup and rehearse recovery on a fresh path with approval for any access to existing data. Verify player balances, escrowed items, quest state, revoked sessions, held loot, respawn deadlines and ledger integrity after recovery.

Run two authenticated browser profiles through a full session, including a cooperative kill, a market purchase, a stale purchase attempt, reconnect during combat, normal logout, a portal account switch and more than one 15-minute socket lease. Test gateway failure, a denied user, wrong origin and restart under load. Confirm other portal functions work throughout. Do a longer 2/4/8/16-player rehearsal using real browsers, including Jordan’s Windows laptop and a phone. Record frame times, traffic, p95 snapshot gaps, CPU, memory, disk and portal latency. Keep the 16-player cap until staging evidence supports a change.

Give Jordan the diff, exact tests, limitations, backup verification, proposed public URL, load budget and reversible cutover steps. Stop before any public deployment. If the proxy, backup or identity checks fail, keep the existing site and portal serving normally.
