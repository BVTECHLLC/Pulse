# Places and scenery

The client calls `buildWorld(id, quality)` for the selected destination and attaches one Three.js group. The group's update method uses the simulation clock for the ferry, windmill, millrace, lights, orrery, fires and floating stone. Scene disposal releases its material, geometry and terrain texture resources. The packed model library keeps shared geometry and atlases available for later visits.

## Harbor

| Place | Visual landmark | Inside |
| --- | --- | --- |
| Honeybell Cottage | Teal timberwork, window boxes, dormer | Woven compass, bed, tea table, hearth with a display for earned decorations |
| Stonewake Manor | Sandstone, slate turrets, gold pennants | Raised seat, chessboard, ledger desk, crest and clock |
| Hollylight Chalet | Snow-covered gable, icicles, log walls | Winter tree, gifts, bunks, stockings and snowflake weaving |
| Starfall Observatory | Telescope and ribbed copper dome | Stacks, reading table, rotating orrery, orbital star chart |
| The Gilded Gull | Hall with a balcony, clock and striped awning | Two tables, serving counter, cabinet, hearth and barley weaving |
| Flint’s Forge | Fortified foundry with twin bronze stacks | Furnace, anvil, whetstone, training dummy and weapon rack |
| Crystal Market | Purple silk canopy and gilded crystal | Lit jars, crystal displays, cauldron, merchant counter and gem inlay |

The harbor clock, eaves, shutters, fountain, windmill, Winterwake ornaments and seasonal tree preserve geometry from Pulse in `src/models/honeybell/`. The plume of each fireplace, map room mechanism, street blocks, bridge and interior layouts use the same scene compiler. The old room renderer, event loop and movement controller do not run. Twelve garden beds use the positions in `src/map.js`. The west bridge crosses the channel just south of the mill. The fishing pier lies west of the ferry.

## Battle worlds

| Route | Geography | Navigation |
| --- | --- | --- |
| A | Emberblast Citadel has breached walls, furnace keeps, siege engines, battalion flags and a broken portcullis. | The two archer decks meet the combat spawn heights at three metres. Move north along the broken cart tracks. |
| B | Shattered Caldera has basalt columns, suspended rubble, crystal outcrops, magma seams and an ancient ring. | Cross the first arena to reach the northern boss circle. Only the live combat telegraphs apply hazard damage. |
| C | Frostpine Outpost has a log refuge, snow fortresses, an igloo and a vaulted ice nave. | Pass under the wreaths into the Winter King’s arena. The dungeon is continuous with the snowfield. |

The protected dock lies south of the luminous boundary. The battle simulation places enemies, destructible structures and live hazard effects separately so destroyed objects leave no static copy behind.

## Sailing, duels and homesteads

**Nine Shores** spans a 104 × 96 metre chart. Thirteen islands and reefs shape the routes. The four starred piers lead to the harbor, the citadel, the caldera and the outpost. The smaller islets are scenery. Cast at any of five shoals marked by a buoy, circling fish and a dotted foam ring. The chart in `src/sea.js` drives the water depth gradient, island meshes, hull clearances and fishing locations. Navigation samples one-metre steps at sea and checks the midpoint of each step.

**Sunspire Arena** has a gold seam at the 13 metre duel radius. Blue and red fires mark opposite sides of the ring. Spectator galleries, the cup and all twelve columns sit outside the fighting area.

**Willowstead** has eight building plots, four on each side of the main path. The noticeboard stands just inland from the ferry. Head west to the timber grove and orchard or east to the quarry and fishing dock. The settlement layer adds the owner's buildings to the lots. The center of each plot remains solid between visits.

## Rendering and verification

The compiler encodes normals as signed bytes, keeps vertex colors in linear space and gives emissive details their own shader attribute. Large static batches are partitioned into street sections for frustum culling. Repeated packed props use instancing. A feathered cutout preserves the player silhouette when the camera crosses a roof. Grass and flowers use a dithered distance fade that follows the live quality value.

At scene creation, quality below 0.64 simplifies paving and wave geometry. Quality at or above 0.72 enables the zone's normal and roughness maps. These geometry and material choices take effect on the next scene build. The separate frame watchdog can adjust pixel ratio, shadows, particles and post-processing while a scene is active.

Run `node --test tests/world.test.mjs` from the project directory to check site and exit paths, NPC positions over a simulated day, packed model references and terrain files. Chromium software WebGL rendered the scenery in all fourteen scenes. Physical phone and vehicle performance still needs a hardware test. Small decorative foliage, light posts and low fences are intentionally passable. `src/landmarks.js` lists solid objects and interior furniture.
