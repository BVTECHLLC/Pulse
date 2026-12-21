# ART, AUDIO AND THIRD-PARTY LICENSE NOTES

## Realm of Lumina · Starfall Harbor

The title painting (`starfall.webp`) and race gallery background (`lagoon.webp`) are original AI-generated illustrations created for this release. They are served locally from `vale/art` and `accord/public/assets`. The game draws the gallery travelers and stage in real time with WebGL.

## Realm of Lumina · Honeybell audio

The browser performs an original score, weather soundscapes and gameplay cues in Web Audio. Five short sounds by [Kenney](https://kenney.nl/) are also bundled in `vale/sound.js`. The clips were trimmed, downmixed to mono and converted to 16 kHz G.711 µ-law. They work offline.

- [Impact Sounds](https://kenney.nl/assets/impact-sounds) provides grass and snow footsteps and a light wood impact.
- [Interface Sounds](https://kenney.nl/assets/interface-sounds) provides a drop and a pluck.

Both packs use the [Creative Commons CC0 1.0 Universal dedication](https://creativecommons.org/publicdomain/zero/1.0/). The original OGG files came from a [pinned mirror](https://github.com/Mcamento8/open-game-sfx-index/tree/34bbe8b525b5ceff3804915ea745532af11f6055/audio) with [upstream archive links](https://github.com/Mcamento8/open-game-sfx-index/blob/34bbe8b525b5ceff3804915ea745532af11f6055/SOURCES.md).

| Original file | SHA-256 before conversion |
| --- | --- |
| footstep_grass_002.ogg | `73a520139f5be716a403bfe9c80e0e94d1e61d8e9de04a354b336392164b53dc` |
| footstep_snow_001.ogg | `980fb9a1c9227aed7995067b0357f373053337f2416316db8ea0438418542fb4` |
| impactWood_light_002.ogg | `b183cf7a5bd783817e0e4b82af34ac6658fa1927049089dadc8b15c2ecc771dc` |
| drop_001.ogg | `692ee3a6f1821402ca649ff735bee9591dc4846c8098fc7d6a90fd15fa57c1af` |
| pluck_001.ogg | `be97ec4893a02d6eccfb678daa76c83e34cb2583b834ec2593d2641def739fa4` |

## Legacy Signal 199X v3 (self-hosted)

- `public/engine3d.js`: original procedural low-poly environment, avatars, creatures and objects authored for SIGNAL 199X. No extracted/recreated Pokémon, EarthBound, Warcraft, or other proprietary models/textures.
- `public/media/signal-world-cover.webp`: original generated illustration used as a title-screen backdrop. **Illustrative cover concept art, not an in-game render or representation of actual renderer quality.**
- Browser audio: original Web Audio oscillator/chiptune melody and original synthesized button/combat feedback; generated in-browser with no third-party audio file. No CDN connection required.

## Legacy v3 asset research

The original v3 build did not include these packs. The newer Lumina audio is documented separately above. The following third-party libraries have per-pack CC0 licenses verified on official pages, and are safe places to source **optional future replacements** only after checking licenses from the downloaded archives:

- https://kenney.nl/assets/nature-kit — 330 CC0 low-poly nature props.
- https://kenney.nl/assets/retro-fantasy-kit — check the official page and license when adding.
- https://kenney.nl/assets/interface-sounds — 100 CC0 UI sounds.
- https://kenney.nl/assets/impact-sounds — CC0 impacts.
- https://kenney.nl/support — Kenney's licensing FAQ (commercial usage allowed, attribution not required for their asset packs).

Retain the archive license, file hashes and original source URLs for additional imports. Avoid downloading and republishing Nintendo/Blizzard sprites, music, maps, character likenesses or ripped client assets.
