# Realm of Lumina · Nine Shores and the Crystal Accord

The [Grand Voyage guide](docs/grand-voyage.md) covers the six new dungeons, controls, sailing hazards, chest odds, workshop and save recovery.

Confirm you are 18 or older at `/arcade/lumina/`, sign in, select one of your six travelers and press **Enter Lumina**. Each traveler resumes on their last coast. One traveler per account can be active at a time.

Choose **Journey → The Glasswake Isles** in Lumina Harbor for three new islands. Start with Orchid Wilds. Pair up with a nearby friend using **Crew** or G. The [field guide](docs/field-guide.md) has the raid, fishing and combat controls.

In Lumina Harbor, open **Journey** to sail to **Nine Shores** or take the skiff to the Outer Isles and other charted landings. Steer with WASD or touch, or plot a course on the chart. Stop and cast at a shoal. Watch for the bite, then reel in. Six species unlock the Moon elk. On the islands, choose **Lumina Harbor** to return to the dock. The crossing loads the destination scenery and controls automatically.

Ride a stag or wolf in Explore mode. The ferry reaches Willowstead and the battle ports. Press P in the harbor for an opt-in arena duel. The [field guide](docs/field-guide.md) covers combat. See [Willowstead](docs/willowstead.md) for the eight homestead lots. Your original district still has its own building positions, structures and vaults.

## v7.0.0 · The Borrowed Hour

**Open the Glass Lane cases.** Talk to Mira, Finch and Pearl in Lumina Harbor. Take a few steps while talking and the conversation stays open until you move out of earshot. Open **Quest journal → Glass Lane** to find your next witness. Look for 30 testimonies along the east and west shores of 15 islands.

**Boost across open water.** The sea now spans 600 by 500 meters. Hold Shift while steering or push the stick to its rim for up to four seconds at 25 m/s. Ease off the boost for eight seconds to refill while cruising at 15 m/s.

**Sail north.** Choose **Ferry → Free Sail** and open **Chart → Rescue Iona at Bellspire**. Pick **Tideback** in the Shipyard for the turtle warship. All four hulls share base handling and hitboxes. Upgrade guns and armor separately.

**Cross the patrols.** Red flags mark nine Blackwake patrols. Open **Duels & rankings** (K) at sea to choose a captain or read the logs of defeated crews. Take the outer channels to slip by, or tap the water to fire and brace before a volley. Flee to disengage. Sail over turquoise diamonds for cargo. Three northern shoals hold six new fish.

**Reach the belfry.** Dock at Bellspire, walk through the courtyard and listen for the chimes in the Hall of Hours. Rescue Iona from Captain Minutehand. Look for the two beacon lenses on Glassfin Cay and Wicklight Isle, then visit Sen.

**Take the west stair.** From the Hall of Hours, follow the laundry trail into the Drowned Registry. Use the press, defeat Caisson and balance the Tide Engine. Return after freeing Iona to choose a beam at Lantern Crown. Either relay can be selected again. The first choice pays once per traveler.

Look for **v7.0.0** on the loading screen and the lower rim of the minimap. In Grand Voyage, open **Settings → What’s new** for the release notes. On Nine Shores, open the Guide. Your game version is independent of the save format.

**Choosing a traveler**. Select **Meet the races** on the signed-out Grand Voyage title to see all four 3D models. Drag to rotate or use the arrow buttons and switch stances with the crossed swords. This preview never changes a slot. On the roster, use a new slot or edit an existing look to select a Human, Kitten, Vesperi or Hartkin. Race and face options are cosmetic.

**Sound**. The first interaction enables sound on a new device. Use the speaker on the title, age screen or in play to mute it. The two coasts share this setting when browser storage is available.

**Leaving Willowstead**. Tap **Free Sail** on the island toolbar or choose **Ferry → Free Sail**. Your skiff launches next to the island. Open the chart and choose Lumina Harbor to plot your return. If you prefer a direct crossing, choose **Return to Lumina Harbor** at the ferry or in Journey.

**Visiting a friend**. Join the same world while both players are online. Use the visitor board at Willowstead to find open islands. Only the owner can build, collect resources and set the featured trophy in the lodge. The shared meadows on Nine Shores have their own craft buildings.

**Exploring the capital**. Open **Journey → Harbor districts**. Pick a district and follow the walking route to a trader. Deliver two orders to unlock that district’s riddle. Light its beacon for free return trips and a clue to the hidden cache.

**Exploring the five towns**. Approach the door of a shop or watchtower and enter. Talk to the keeper, complete the two local tasks and look for a concealed reward. Collect all eight seals in a town for a furnishing.

## Cannon Tides

In Lumina Harbor press **F** to join the shared raid. Nine residents defend seven buildings. The town rebuilds 20 minutes after the first player starts the raid. Switch back to Explore whenever you want to leave. Your cat keeps its appearance and friendship progress.

Visit the east pier or press **K** for quick duels and best-of-three matches. Both players must agree. On Nine Shores, press **V** to challenge a nearby traveler on foot. When sailing there, the Cannon battle shortcut takes you through the harbor and launches your skiff into open water.

For naval combat, choose **Free Sail** and open **Battle** to challenge another skiff or practice unranked. Steer with WASD or the stick, tap the water to lead a shot, or press Space to fire at your rival. X fires scattershot and Q braces. Sink the opposing boat twice to win a series.

Visit the west pier or press **Y** to change your hull, paint, cannon and armor. Three designs are free immediately. Earn the other five and upgrade equipment through play. For fishing, press **L**, aim and tap a spot in range, then reel with **L** when the float dips. Four and twelve catches extend the line. Chart the five offshore beacons from your skiff for crystals.

## Production

The parent Node realm mounts `mount.mjs` and `dist/` at `/arcade/lumina/accord/`. These are built files. The published Docker image needs no package downloads. Both coast renderers use the same login and signed gateway. The server owns the roster, progress and destination.

Read the [save and recovery notes](docs/multiplayer.md) before deployment. The unified database is `DATA_DIR/vesper.sqlite`. Retain the old Harbor database and the checked pre-merge snapshot on the persistent volume. Never run the split and unified versions as simultaneous writers.

Production preserves the Lantern Coast archive and verifies a new recovery copy at `DATA_DIR/snapshot-before-starfall-harbor-v1/backup` before opening the realm. Check `/arcade/lumina/accord/health` for `gameVersion=5.0.0`, `sharedProgress=true` and `starfallSnapshot=true`. A missing or damaged copy inside an existing snapshot folder stops startup. Preserve both the active database and the backup before investigating any failure. Restore only into a separate directory and verify character slots and listings before switching writers.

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
