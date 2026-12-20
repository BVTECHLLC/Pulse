# Realm of Lumina · Nine Shores and the Crystal Accord

The [Grand Voyage guide](docs/grand-voyage.md) covers the six new dungeons, controls, sailing hazards, chest odds, workshop and save recovery.

Sign in at `/arcade/lumina/`, select one of your six travelers and press **Enter Lumina**. Each traveler resumes on their last coast. One traveler per account can be active at a time.

Choose **Journey → The Glasswake Isles** in Lumina Harbor for three new islands. Start with Orchid Wilds. Pair up with a nearby friend using **Crew** or G. The [field guide](docs/field-guide.md) has the raid, fishing and combat controls.

In Lumina Harbor, open **Journey** to sail to **Nine Shores** or take the skiff to one of six island landings. Steer with WASD or touch, or plot a course on the chart. Stop and cast at a shoal. Watch for the bite, then reel in. Six species unlock the Moon elk. On the islands, choose **Lumina Harbor** to return to the dock. The crossing loads the destination scenery and controls automatically.

Ride a stag or wolf in Explore mode. The ferry reaches Willowstead and the battle ports. Press P in the harbor for an opt-in arena duel. The [field guide](docs/field-guide.md) covers combat. See [Willowstead](docs/willowstead.md) for the eight homestead lots. Your original district still has its own building positions, structures and vaults.

## Production

The parent Node realm mounts `mount.mjs` and `dist/` at `/arcade/lumina/accord/`. These are built files. The published Docker image needs no package downloads. Both coast renderers use the same login and signed gateway. The server owns the roster, progress and destination.

Read the [save and recovery notes](docs/multiplayer.md) before deployment. The unified database is `DATA_DIR/vesper.sqlite`. Retain the old Harbor database and the checked pre-merge snapshot on the persistent volume. Never run the split and unified versions as simultaneous writers.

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
