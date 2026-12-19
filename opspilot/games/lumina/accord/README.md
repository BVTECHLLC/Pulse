# Realm of Lumina · The Crystal Accord

Select a character at `/arcade/lumina/` and press **Play The Crystal Accord**. The earlier **Continue Nine Shores** action remains available. Both use the original game login and six saved travelers. Choose a slot on the Accord title screen. One character per account can be active in this world.

**Journey** opens the skiff, ferry, homes, training duels, multiplayer matchmaking and catch log. Ride a stag or wolf in Explore mode. Steer with WASD or touch, or plot a course on the chart. Stop and cast at each shoal. Watch for the bite, then reel in. Six species unlock the Moon elk. The ferry connects Willowstead and four ports. Press P in the harbor for an opt-in arena duel. The [field guide](docs/field-guide.md) covers combat. See [Willowstead](docs/willowstead.md) for the eight homestead lots.

## Production

The parent Node realm mounts `mount.mjs` and `dist/` at `/arcade/lumina/accord/`. These are built files. The published Docker image needs no package downloads. Gateway HTTP and WebSocket assertions are bound to the exact route. Login, logout, original roster and email verification stay with the original service.

On first production boot the existing SQLite backup tool takes a checked snapshot in `DATA_DIR/snapshot-before-accord-v1`. Failure leaves the original realm available. The original database remains authoritative for identity and Nine Shores. Entering the Accord for the first time seeds an independent save per owned slot under `DATA_DIR/accord/`. Later trips use that save. It is a one-time copy of supported progress. There is no bidirectional wallet transfer or second grant. Keep both databases and their backups on the persistent volume.

Original quest records, auctions, exact building positions, unmapped items, outfits, old locations and historical stats remain accessible in Nine Shores. For the new map, converters adapt the original progression, catch book, farm beds, inventory, skills, settlement supplies, vault contents and structures. See [the importer](backend/convert.mjs). A player never supplies a save payload. The gateway path has no guest fallback. Set `LUMINA_ACCORD=0` on the realm process to disable the mount if recovery is necessary. Retain both sets of saves.

## Rebuild

Use Node.js 24. Run in this folder. Public assets and their optimized copies in the runtime package share Git blobs.

```sh
npm ci
npm test
npm run build
node tools/portal.mjs .
cd ..
npm run test:lumina
```

Use `npm start` in this folder for a separate local guest server. The standalone HTML build uses local browser storage. These modes have separate identities and saves. They do not connect to the Portal database. The [model manifest](docs/model-index.json), [model credits](tools/pack/README.md), [audio credits](docs/audio.md), [rules](docs/5e-sources.md) and [client credits](src/credits.txt) cover the game assets. The owner confirmed permission to publish the supplied PSX assets as part of this game.
