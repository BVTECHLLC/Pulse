# Lumina · Grand Voyage

**A first expedition takes you from Lumina Harbor to Mothglass Canopy.** Pack a turnip and fish for chowder. Open **Journey → Grand Voyage → Mothglass Canopy**. Take the ferry to Orchid Wilds, then use the spire just east of the landing. There are six routes and five tiers. Surface encounters and the original Nine Shores crossing remain open.

## Field guide

1. **Equip in the harbor.** Select your portrait to switch kits. Use the Workshop to cook, tend the 12 beds, place a sprinkler or make supplies. Spend raid dust on a charm or a trophy.
2. **Sail or travel by ferry.** On the sea chart, blue shoals double the catch. Stop, cast, then reel on gold. Gold rings give a six-second tailwind and two Crown shards on first discovery. Steering is manual near the red vortex cores. Charted courses steer around them.
3. **Enter a spire.** The radar tracks the entrance, shrines and the last 36 trail points. Step on the pressure plate, get through the ambush, light your shrine, defeat the warden and cross the damaged bridge. The central rune summons the guardian. During a run, defeat returns you to your lit shrine or the entrance with your pack. You can retrace the path to the landing from any stage.
4. **Read the cast.** Break a cast when the bar appears. If the guardian is braced, evade instead. A third light hit bypasses armor. Keep 28 stamina available when several warnings overlap. Pair frost or fire with shock, then land a light hit to discharge it. A breaker consumes bleed for extra damage.
5. **Claim your own chest.** Defeat grants XP and quest credit. Walk to the physical chest and interact for loot. Each contributor rolls separately. The blue portal extracts to Accord. The golden altar starts Tier I from a surface victory, advances a dungeon tier or replays Tier V. Press once, wait for the rune, then press again within six seconds. Leaving reach cancels confirmation. The harbor steps at (2, 15) hold any unclaimed chests after a disconnect or early extraction.
6. **Exhibit your finds.** The Trophy gallery at (6, 11) displays categories. Select Workshop → Museum to add a discovery without spending the item. Five exhibits unlock Tidewatcher and +5% stamina regeneration. Fifteen unlock Curator of Echoes and 30 unlock Star Archivist. Portal characters on the same roster share discoveries and exhibits at sign-in. Currency, consumables, plants and pity remain personal.

| Action | Keyboard or mouse | Touch or controller |
| --- | --- | --- |
| Move, look, zoom | WASD or arrows, Shift to sprint, drag and wheel | Left stick to move, drag or right stick to look |
| Interact | E or click a label | Tap the label or prompt, right stick press |
| Draw weapons | F | Fight or X on a standard controller |
| Target and strike | Tab, Shift+Tab, Space, T toggles auto | Target, Strike, Pack → Auto-strike |
| Break, roll, parry | X, Q, right mouse | Breaker, Dodge, hold Guard, or left stick press, B, left trigger |
| Kit, bomb, potion | 1, 2, 3, B, H | Ability, flask and tonic buttons |
| Navigate and prepare | V Journey, M map, U Workshop, C craft, I pack | Journey, radar, Workshop or Pack |
| Extras | G crew, J journal, L fishing, R mounts, P arena, Esc menu | Screen controls and menu |

## Systems and balance

The main tuning table and JSDoc contracts live in `src/voyage.js`. Per-guardian patterns and class kits live in `src/combat.js`, layouts in `src/depth-plan.js`, base payouts in `src/town.js` and craft costs in `src/homestead.js`.

### Guardians and guaranteed payouts

Each deeper route has nine connected rooms, three gates, a split span, four pulse stones and a final court. Routes use mirrored switchbacks with different lengths, palettes, enemies and landmarks. The second Caldera guardian, Cinderwing, remains on the surface.

| Port and deep route | Guardian and warning | Crystals | Shards | Other guaranteed items |
| --- | --- | ---: | ---: | --- |
| Orchid Wilds · Mothglass Canopy | Briar Matriarch · Petal fans widen from one to five, blooms spread around her | 24 | 1 | 2 honey, 3 scales, 1 tonic |
| Emberblast · Vault of Cinders | Vaultheart · Flank the expanding cone, then dodge artillery | 32 | 2 | 2 sunflower seeds, 1 marshal’s seal |
| Caldera surface | Cinderwing · Dodge the dive and its delayed lane | 38 | 2 | 2 orchid seeds, 1 feather |
| Shattered Caldera · Sundered Orrery | Riftbreaker · Leave the quake and find gaps among four then six fissures | 42 | 2 | 2 starfruit seeds, 1 riftstone |
| Frostpine · Midwinter Belfry | Briarhart · Sidestep the lane, avoid the hail fan and final frost echo | 30 | 2 | 2 snowdrop seeds, 2 parcels |
| Galehaven · Meridian Engine | Brass Admiral · Broadside fan, bell slam and staggered raking fire | 36 | 2 | 3 flasks, 3 ore |
| Starling Depths · Sunken Sanctuary | Sunken Oracle · Spread vortex marks, then dodge out and back through the pulse | 44 | 3 | 2 pearls, 4 essence |

### Personal trophy pools

| Guardian | Common | Uncommon | Rare | Epic | Mythic |
| --- | --- | --- | --- | --- | --- |
| Briar | Thornwood | Roseglass | Moth silk | Orchid diadem | Heart of Spring |
| Admiral | Brass ring | Fuse coil | Admiral’s seal | Storm chronometer | Crown of Thunder |
| Oracle | Salt tablet | Reef bell | Choir coral | Abyssal lens | Voice of the Deep |
| Vaultheart | Iron stud | Siege stamp | Marshal’s crest | Cinder chalice | Vault Eternal |
| Cinderwing | Drake tooth | Prism chip | Iris plume | Sunlit pinion | Wings of Dawn |
| Riftbreaker | Basalt core | Rift iron | Titan rune | Faultline idol | Worldsplitter |
| Briarhart | Pine resin | Rime thorn | Winter bell | Silver antler | Crown of Solstice |

| Tier | Common | Uncommon | Rare | Epic | Mythic | Additional behavior, cumulative |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| I | 45% | 30% | 16% | 7.5% | 1.5% | Standard |
| II | 42% | 30% | 17.5% | 8.5% | 2% | Swift, +22% chase and 12% shorter windup |
| III | 39% | 30% | 19% | 9.5% | 2.5% | Armored, 30% ordinary light resistance. Heavy impacts breach for 2.5s |
| IV | 36% | 30% | 20.5% | 10.5% | 3% | Volatile, 2.2 m echo after 0.76s at 80% power |
| V | 33% | 30% | 22% | 11.5% | 3.5% | Regenerating, 1.3% max HP/s after four untouched seconds unless bleeding or burning |

A dry chest increments pity once. After ten misses the next chest adds 1.5 percentage points to Mythic, then a further 1.5 per miss up to 100%, drawing weight from the lowest remaining bands first. Either Mythic roll resets it. No hits or a guardian time of at most 14 seconds gives a 45% chance of a second independent draw using the same weights. Raid dust equals tier plus one per duplicate discovery. Roseheart, Shipwright’s fuse and Eye of the deep have their own 20% chances, guaranteed on every fifth credited victory against that guardian while missing. The victory ordinal travels with the chest.

### Combat and movement

- Initial phase lasts to 65% HP. Phase two adds flanking during recovery. At 30% HP, chase speed becomes 1.44×, windup 0.79× and recovery 0.64×. Damage grows by 13% of base per phase. Windups have a 0.62s floor. Warden strikes add a delayed fissure. Party size locks at first contact within 14 m and adds 64% base HP per extra fighter. The three Glasswake bosses add 10% per average binding level.
- Stamina starts at 100. Dodge costs 28 for 0.32s immunity and a 1.12s cooldown. Breaker costs 24 and cools down for 2.4s. Recovery resumes after 0.55s at 21/s when guard is down. Parry within 0.22s for 20 stamina and 25 charge. Guard spends 12 per hit and admits 26% damage before class and shield multipliers. Deep elites resist repeat interrupts during stagger plus 1.4 + 0.45 × tier seconds.
- Fire ticks for four damage three times. Frost slows to 64% speed and makes windups 18% longer. Shock with burn or chill adds 18 to the next light hit. Bleed adds 16 to a breaker. Ultimates require 100 charge.
- The chart spans −90 to 90 m east and −96 to 48 m south. Kestrel, Scribe and Aurora are sailing landmarks. Storm Crown moved four metres west for clearance. The nine whirlpools pull from 6.5 m and trigger within 2.5 m. Damage rounds 8% of max HP up, with a one-HP floor. Ejection lasts 0.32s, wobble 1.3s and grace 0.95s. A spinner must release its visitor before it can hit again.
- Dungeon pulse stones show a 1.64 m footprint for 1.25s. Base power is 9 + 2 × tier. Nearby timers repeat every 4.6 − 0.3 × tier seconds. A lit shrine heals to full. Re-entry after death grants two seconds of protection.

### Harbor economy

Dry one- through four-day crops take 30, 46.67, 96.67 and 180 seconds after the introductory harvest. The island bridge retains 12 growth units per day. Introductory dry beds grow at one unit per second. Watered beds gain 1.8 units per second. Five harvested units give +20% growth, ten give +1 yield. Node mastery shortens refill to nine seconds at five gathers and adds one item at ten. The rainwheel covers a five-metre radius. Two distinct designs add 5% growth and four add 10% sailing speed. The 24 marked pads allow one-degree rotation, with walkways reserved for access.

| Supply | Recipe | Benefit |
| --- | --- | --- |
| Lighthouse chowder | Fish + turnip | +25% damage for 60s |
| Pearl ward | Turnip + essence | Half incoming damage for 12s |
| Sonar flare | Fish + honey | Double catches away from shoals and a 50% perfect rare chance for 90s |
| Attunement kit | Raid dust + carrot + ore | +10% monster damage for 180s |
| Guardian effigy | 2 raid dust + shard | Display a trophy and raise decor variety |

### Rendering

| Camera | FOV | Default pitch in radians | Follow radius |
| --- | ---: | ---: | ---: |
| Sail | 56° | 0.255 | 16 m |
| Surf | 60° | 0.37 | 17 m |
| Dungeon | 53° | 0.36 | 12 m |
| Boss intro | 59° | 0.29 | 13 m |
| Victory orbit | 50° | 0.28 | 10 m |

The eye and focus follow critically damped springs at 16/s. Target lock lifts pitch to at least 0.45 radians outside cinematics. Victory briefly adds up to 11° FOV, 78 ms of hit-stop and a 2.5s orbit. Reduced motion disables the automatic orbit, punch and camera wobble. The lid opens over 480 ms. A rarity beam lasts six seconds.

The sky uses a shared 128² noise texture. Cloud planes sample at 0.112 and 0.064, with one layer skipped at quality ≤ 0.25. Rays taper between 0.21 and 0.71 of vertical view direction. Distant scenery occupies rings of 64–73 and 99–106 m with 9% parallax. Golden light peaks at 06 and 18 in-game. Moonlight, stars, aurora and luminous water follow the day cycle. The 220 × 180 or 142 × 116 ocean mesh displaces by up to 0.169 m with three waves, cubic Fresnel reflection, shoreline foam and up to 92 spray particles per moving skiff.

## Repository and architecture

The source baseline is BVTECHLLC/Pulse at `8d75a31790d3063086b8569f4d489b5ad6e46952`. Its complete tree contained 3,485 entries. The game root is `opspilot/games/lumina/`. Paths below are relative to that root. The portal and guest server use authoritative 30 Hz simulation steps and send snapshots every second step. The solo bundle runs that same simulation locally. Client and server frame input is capped at 50 ms.

```mermaid
flowchart TD
  A["Keyboard, pad, touch"] --> B["Client intents"]
  B --> C["WebSocket validation"]
  C --> D["Shared simulation"]
  B --> E["Solo fixed steps"]
  E --> D
  D --> F["Private snapshots and events"]
  D --> G["Save v2"]
  G --> H["Portal SQLite or guest store"]
  G --> I["Solo checkpoints"]
  F --> J["Three.js world and effects"]
  F --> K["HUD, map and audio"]
```

| Concern | Implementation |
| --- | --- |
| Entry | Portal gateway → realm/server.mjs → accord/mount.mjs and accord/dist. Guest uses accord/server.mjs. Solo uses global embedded assets. |
| Build | Node 24, esbuild and npm lockfile. Three.js 0.175, WebGL 2, local GLB and terrain textures, Web Audio samples and synthesis. No new package dependencies. |
| State | accord/src/sim.js owns world, join, commands, steps, filtered snapshots and persistence. No separate campaign or character store. |
| World | depth-plan.js defines layouts. depths.js handles instances and checkpoints. navigation.js, sea.js and riding.js validate movement. models/depths.js draws the matching map. |
| Economy | voyage.js holds shared contracts and tuning. rewards.js consumes personal claims. town.js, homestead.js, relics.js and angling.js connect progression. |
| Presentation | view.js, sky.js, firmament.js, models/horizon.js, models/tidewater.js and effects.js render the world. ui.js and homestead-panel.js dispatch validated actions. Settings reports FPS, geometry and texture counts locally. |
| Delivery | tools/build.mjs makes the client and portable builds. tools/portal.mjs bundles the server. The parent Dockerfile includes dist and mount.mjs. GitHub CI on main precedes the production deploy workflow. Its SSH step is conditional, so verify the served release separately. |

## Save v2 and recovery

- On first production start, the realm holds its writer lock while the backup utility copies the current unified database, including wallets, slots and open listings. It verifies schema, SQLite integrity, foreign keys and a SHA-256 digest before committing the snapshot marker and opening play. This also runs for realms that completed the original union months earlier. Backup failure pauses startup. The next attempt uses a fresh private directory. Keep the entire `DATA_DIR/snapshot-before-voyage-v2-*/backup` folder private with both `vesper.sqlite` and `snapshot.json`.
- Check `/arcade/lumina/accord/health` for `release=grand-voyage`, `saveVersion=2`, `sharedProgress=true` and `preLaunchSnapshot=true`. The snapshot flag records successful creation. Verify retention separately. Rehearse recovery to a fresh directory with `node ops/backup.mjs restore <snapshot-folder>/backup <new-directory>`. Reconcile later player activity before considering a switch. Never replace a running database.
- The player projection receives `saveVersion: 2`. The outer unified atlas remains v1. The realm database stays at schema 5 and the guest store at schema 1. The authenticated account still owns up to six travelers. The shared wallet and item totals remain in the parent realm.
- Migration clones its input, preserves extensions, backfills known discoveries and initializes the catalog, mastery, donations, furniture, claim queue, pity counter and save clock. Unknown versions fail closed. No random roll or clock read occurs inside migration. Offline growth is calculated separately, capped at 12 hours. A return from Nine Shores uses its current farm projection instead of granting a second offline interval.
- SQLite retains the previous v1 mission document or guest save in an additive `voyage_before_v2` table. Join and first checkpoint share a transaction. A failed import rolls back and rejects that connection. The table is a document snapshot. For full recovery, stop writes and use a verified full database backup so wallets and character state stay consistent. Keep the existing pre-union snapshots.
- Solo storage keeps the first legacy save and previous good checkpoint. Failed parsing preserves the damaged bytes before recovery. If both candidates fail, the game leaves the existing save in place. A newer version is never overwritten. Temporary combat, confirmations, group membership, dungeon gates and active camera state are excluded from saves.
- A cold reconnect to a combat area, dungeon or unsafe shoreline returns the character to the harbor. Checkpoints apply to deaths during the active expedition. A pending reward follows the traveler in a personal queue until opened. A completed hall is retired after the last party member leaves.
