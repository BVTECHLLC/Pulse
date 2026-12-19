# Rebuilding the Lumina models

Play uses the completed `public/assets/models/pack.glb`. Rebuilding is optional. The GLB is self-contained with embedded textures and EXT_meshopt_compression. Use a compatible viewer.

## Source inventory

The exact source-to-ID mapping, packed hash and animation list are in `docs/model-index.json`. `imports.json` pins the upstream repository revisions and the Git blob identifier of every fetched file. Only selected files are downloaded. The original uploads remain unchanged.

| Source | Packed model IDs | Contents |
| --- | ---: | --- |
| KayKit Adventurers 2.0 FREE | 19 | Six playable characters, thirteen equipment pieces, movement and interaction animation sources |
| Stylized Nature MegaKit Standard | 20 | Trees, bushes, grasses, flowers and rocks |
| Fantasy Props MegaKit Standard | 49 | Furniture, trade tools, cooking supplies, lighting, market and forge props |
| PSX Modular Medieval | 16 | Market stalls, food, window and door details |
| PSX modular house interior | 31 | Furniture, kitchenware, globe, curtains, décor and teddy bear |
| [Kenney mirror](https://github.com/shorepine/kenney) | 28 | Holiday, fantasy-town, castle, retro-fantasy, furniture and nature models |
| [Quaternius](https://github.com/trebeljahr/quaternius-showcase) | 14 | Seven animated animals and enemies, five village assets and two crops |
| [KayKit Skeletons](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0) | 2 | Warrior, mage and shared combat stance |
| [KayKit Dungeon Remastered](https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0) | 8 | Powder keg, rubble, broken wall, chest, table, pillar, torch and barrel |
| [KayKit Medieval Hexagon](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0) | 3 | Castle, mill and catapult tower |
| [KayKit Adventures 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) | 0 | Sword combo, crossbow, casting, blocking and dodge clips retargeted to the newer humanoid rig |

The collection contains 175 prop IDs and 15 animated characters. A model can be available to the factory without being placed in a zone. `src/models/folk.js` adds 9 procedural outfits, handheld props and headpieces to those rigs. The factory caches one mesh per accessory per attachment point.

## Rebuild

Use Node 22 or newer, Python 3.10 or newer and curl. Put the five named 3D upload ZIPs in one folder. Keep the intermediate folder separate from the game and use a fresh directory for each build. Run from the project root.

```sh
cd tools/pack
npm ci
python3 acquire.py /path/to/uploads /path/to/staging
node pack.js /path/to/staging
```

The builder keeps albedos, prunes unused channels, shrinks the largest atlases to 512 px or less, preserves alpha-tested leaves, merges compatible meshes, welds duplicate vertices and compresses the final geometry. This downsampling applies to every profile. Tiled UVs outside the unit interval intentionally retain full precision. Materials, geometry, textures and keyframe clips are shared. Bones and mixers belong to individual actors. Destroying an actor calls its own disposal method and leaves shared assets available for the next zone.

## Credits and permissions

Kay Lousberg's [KayKit](https://kaylousberg.com/) packs and [Quaternius](https://quaternius.com/) models use CC0 as documented in the source license files. Kenney identifies game assets on its asset pages as CC0 in the [official usage guidance](https://kenney.nl/support). This selection comes from [Castle](https://kenney.nl/assets/castle-kit), [Fantasy Town](https://kenney.nl/assets/fantasy-town-kit), [Furniture](https://kenney.nl/assets/furniture-kit), [Nature](https://kenney.nl/assets/nature-kit), [Holiday](https://kenney.nl/assets/holiday-kit) and [Retro Fantasy](https://kenney.nl/assets/retro-fantasy-kit). The two user-supplied PSX archives contain no standalone license file. The owner confirmed permission for public use of the embedded assets in this game. All repository files above can be traced to the paths and commits in `imports.json`.
