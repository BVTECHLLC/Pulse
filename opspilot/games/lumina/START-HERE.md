# Realm of Lumina • Honeybell Harbor

[Play on BVTech](https://portal.bvtech.org/arcade/lumina/). Choose a traveler, then sign in with BVTech email and password. Enter your authenticator code if prompted. Single sign-on uses a separate Portal tab. Return to Lumina and choose **I’ve signed in**. Signing out of the game leaves your Portal session intact.

## Your first morning

Choose **Go to Mira** and accept **The spare key** to begin the harbor story. You can also plant straight away. Tap **Garden**, choose a seed, then touch empty beds to prepare, plant and water each one. Or tap an empty plot first, then choose its seed. Plant pearl turnips for your first harvest. The selected packet stays active until you tap it again, tap the ground beside the beds or run out.

Choose **Next day** to grow watered crops. Tap ripe crops or use **Pick ripe**. Water dry beds together with **Water all**. Dry plants wait safely. Each season lasts seven days. Visit Pipkin with **Seeds** to restock, or use the shipping crate to sell extra produce. If you run out of turnip seeds, Pipkin offers a free replacement.

Tap the world to walk and interact. Drag to look around. A neighbor or shop stays alongside the world while you browse. **Journal** leads to the atlas, bag, field album, skills and guide. Use **Walk there** to follow a goal. Pick **Ferry** to walk to the pier, then tap your destination to sail. Find a relic on each of the six islands, beginning with the harbor, to unlock rare seeds. Bring festival ingredients to Lark. Collect all 24 crops for a daily rare seed.

With a keyboard, use **WASD** to walk and **Shift** to sprint. **E** interacts nearby, **J** opens quests, **M** the map, **K** skills, **I** your pack and **H** the guide. **Escape** closes the current view. Use the mouse wheel to zoom while exploring.

**Wilds & caves** resumes your optional expedition. **Tab** and **Shift + Tab** cycle targets. **T** toggles automatic basic attacks against monsters in range. This defaults to on and is remembered by the browser when local storage is available. Duels always use manual attacks. **Home** returns you to your farm outside the duel court after five seconds out of combat. Adventure gear, classes and the earlier storyline remain available. Your farm, crops and friendships are personal even when you can see other players nearby.

## Start playing locally

On Node 24, run `npm run test:lumina`. Use `npm run solo -- Lumina_Honeybell.html` with a new output filename to create a WebGL 2 game for one browser tab. This version uses no accounts or network. Closing or reloading discards the solo character and world. Only the auto-attack preference is saved.

The online game keeps the existing v5 database schema. Mission data holds each farm and its island location. The SQL fallback is Dawnwell, so a server rollback can still read characters. Back up the game volume before deploying.

**Shared, persistent characters** — Extract the whole ZIP into a new, writable folder. Use Node.js 24 on the server. Players need only a browser. Double-click **PLAY-LUMINA.cmd** on Windows or start from that folder in PowerShell, macOS or Linux.

```sh
node --version
npm run lumina
```

If your PowerShell profile blocks npm scripts, use `node .\realm\server.mjs`. There are no npm dependencies to install. When `realm_ready` appears, open [Dawnwell](http://127.0.0.1:3210/arcade/lumina/). Leave the server window open. Ctrl+C stops the realm. Reopen the same folder to reuse its data. The default database is in `vesper-data`. Begin with an empty folder for game data. Use original test names and unique test passwords.

**Before an upgrade** — Startup migrates recognized older Lumina and Vesperwake data automatically. Keep the original folder separate. Test on a restored copy first, following [the recovery procedure](ops/LINODE.md). Use only fresh data for a new realm. The original Signal project remains intact. Its README, launchers, deployment files, `npm start` and `server.mjs` run that game independently.

## Pick a class

Each account still owns one persistent character. On first login, choose **Traveler** and **Expedition class**, then create your character. Returning players can preview their level, class, health, looks, quest and last location before resuming. Use **L** or the class emblem in town to try a new role or hero appearance. Changing class clears combo points and charge. Health cannot increase from switching and the cooldown clocks carry over. Wait five seconds after a fight or change. Hair, skin and cloak colors are set at creation. A returning pre-class hero starts as an Arcanist.

| Class | Job in the group | 4 | 5 | 6 at full charge |
| --- | --- | --- | --- | --- |
| Arcanist | Area damage | Starfall | Stillstorm | Skybreak |
| Bastion | Tank | Challenge | Sunwall | Citadel |
| Nightblade | Single-target damage | Twin Cut | Sever | Afterimage |
| Lifebinder | Healer | Briar Spark | Bloom | Springtide |

**A good first fight** is Nightblade versus Briarhart. Walk north from Orra, select the guardian, press **4**, land one basic hit with **F**, then use **5** before your combo fades. Watch the red ring and step outside before it closes. For group combat, try Bastion's Challenge and Sunwall together while a Lifebinder restores health. Nearby allies appear on the left.

Build charge with successful attacks and healing. When the meter reaches 100% and the cooldown ends, a gem and chime signal the ultimate. Press **6** in range. Your regular charge survives server restarts. Duel charge is separate. Health, cooldowns and damage come from the realm. Role skills and equipment are independent of Aether powers.

## Controls

| Keys | Action |
| --- | --- |
| WASD or arrows, Shift | Move relative to the camera and sprint |
| Drag, wheel, R | Look around, zoom and face north |
| E | Talk, shop, mine, fish or use the nearest doorway |
| Left click on a foe | Lock that enemy and attack if in range. Hold left or F to keep casting. |
| Right click | Walk to clear ground or approach and use a nearby NPC, resource or gate |
| Hold both mouse buttons | Run in the camera direction. Steering with WASD cancels a planned walk. |
| Tab / Shift+Tab | Select next / previous enemy |
| F | Attack the locked foe or the nearest eligible foe within 4.5 m, or 5.5 m as Lifebinder |
| L | Class spellbook, role tips and town switching |
| 4 / 5 / 6 | Two class techniques and a charged ultimate |
| J / 3 | Open quests and equip an Aether Crystal / activate the equipped power |
| V | Toggle PvP on the safe outer ring of Halo Court in the shared game |
| 1 / 2 | Burst against enemies within 7 metres / use a healing tonic |
| Space / Q | Jump / wave to nearby players |
| I / C / K | Pack / recipes / skills |
| M / B / H | Set a waypoint / browse the exchange / guide and logout |
| Esc | Close the journal, clear targeting or movement, then open the guide |
| G / F3 | Cycle Auto, Ultra and Eco / show FPS, render size and position |

Touch players can drag the movement pad toward its edge to sprint. Drag the scene to look, tap the compass for the atlas and use the on-screen action buttons. Reading the journal leaves the shared world running. Jumping is visual. Step outside enemy rings to dodge.

## The Heart of Lumina

1. **Dawnwell.** Walk forward with W. Speak to Orra with E. Walk north past the sanctuary line to the antlered guardian. Hold F at close range, press 1 for Burst and 3 for Solar Flare. Step outside the red ring before the attack lands. Collect your Verdant Keystone by walking into the green beam. Each contributor gets a separate drop. Return the scale to Orra with E to light the bell and finish her side quest.
2. **Gilded Deep.** Follow the road east past the gold seam and press E at the mine gate. Head north, gather rich ore and defeat Vaultheart. Collect the Cobalt Keystone. Return to the southern doorway and press E to exit.
3. **Ember Crucible.** Follow the north road across the bridge at Starfall Rise. Use the portal at the stone circle. Fight Cinderwing for the Crimson Keystone. At the far end of this dungeon, go through the next barrier.
4. **Skyglass Vault.** Face Veyra, the Last Star. Take the Astral Keystone and press E at the north gate. Follow the beacon across the Prime Cavern. Press E beside the Prime Lumina Crystal. The completion reward is paid once per character.
5. **Revisit the vale.** Talk to Finn north of Briarhart, Auri near the lighthouse in Aurora Quay and Neris in Mirrorhaven. Interact once to accept each errand and again with supplies for a payout. The ferry east of the lighthouse leads to Tideglass Reach. Use M to plan a trip and J to resume tracking the main quest.

The number 3 activates your selected power. Solar Flare is available immediately. The Verdant Keystone unlocks Prism Shield and Cobalt unlocks Astral Dash. Change your power in the quest journal. Powers share a cooldown. Approach the bright harvestable nodes and press E for Lumen Shards. Move close to drops to draw them in. A key requires closer contact than currency. The online game keeps uncollected drops if you leave.

## Activities and playing together

- **Fishing and mining** use E at the western pier and eastern seam. Both have an eight-second cooldown. At five successful gathers, that skill gives double yield. Restore the bell and gather twice at both sites to attract a lantern moth. Finding a moon pearl changes its wings.
- **Pip’s shop and player exchange** are near spawn. Sell supplies or buy items. On the shared realm use B near Pip to trade whole lots. Talk to Sella to brew tonics and improve a binding. Gold ore is a material. Lumen Shards are currency. Crown shards are crafting items. Reed offers one rotating bounty per UTC day.
- **Co-op combat** grants personal rewards. Stay within nine metres in the same zone and hit the enemy in the final 12 seconds. Healing an ally's recent wound from that creature or protecting an ally from its attack can also earn credit. Find the three-creature packs at Thornwake Thicket southeast of town and Glassfin Shoal in Tideglass Reach. Select a camp on M for guidance. You keep your pack on defeat. The journal does not pause combat.
- **Halo Court** lies through the portal south of spawn. Both players must opt in with V at the safe rim, then move into the inner ring. Spectators and the outer ring are protected. Duels pay no rewards. Town sanctuaries protect against monsters.

## Play with a friend

Use the character creation button with a fictional name and a unique test password. The account flow requires age 18+ self-attestation. Open the local URL in a second browser profile or a private window and make another account. Two normal tabs share the same session. The newest controller takes over. Test a shared boss, a trade, refresh, sign-out and login. Separate devices require an approved network setup. Password recovery is pending. Optional BVTech identity uses a separate mode described in [the portal contract](ops/PORTAL.md).

## Local checks

```sh
npm test
npm run test:lumina
node ops/local-capacity.mjs
node ops/build-solo.mjs Lumina_Dawnfall.html
```

The checks use disposable local data. The HTML builder requires a new filename. [Milestones and verification](MILESTONES.md) list what was tested. For hosting, start with [the Claude Code handoff](CLAUDE_CODE_HANDOFF.md).

## Audio and graphics

Start with Auto. Use G for Ultra when your GPU has headroom, or Eco to prioritize response on lower-powered devices. F3 displays actual render resolution and FPS. A browser using software graphics may remain slow. Keep hardware acceleration enabled.

Use the sound control in the upper right on the title screen or the lower right in play. Web Audio performs an original score and effects by default. The two supplied archives contain 496 distinct WAV files. No license file was found. The optional importer reads 11 verified cues for private testing. Keep the archives outside the project. For a Windows example, place both original ZIPs in Downloads, install Python 3.9 or later if needed and run the following from the extracted folder.

```powershell
py -3 .\ops\import_sounds.py "$HOME\Downloads"
```

Then open [the local version with pack sounds](http://127.0.0.1:3210/arcade/lumina/?packs=1) and enable audio. The importer refuses an existing destination. The original cues remain available by omitting the query string. Keep `vale/sfx/` out of any deployment until rights are confirmed. Cormorant Garamond and Jost are included with their SIL Open Font Licenses in `vale/fonts/`.

## If something goes wrong

- **Page unavailable** — Check Node 24, the terminal’s ready event, port 3210 and the exact URL. Opening `vale/index.html` directly cannot connect to the server.
- **Graphics unavailable** — Enable WebGL 2 and hardware acceleration in your browser. Try a current desktop browser if the device lacks support. A phone-sized test window cannot verify physical phone performance.
- **Server stopped** — Check for another process holding the dedicated writer lock, a port conflict, permissions or full disk. Keep the database and journals intact. Review the recovery guide before changing the data location.
- **Unexpected logout** — A replacement login, a restored backup or session expiry requires a fresh login. Keep both test profiles separate.
