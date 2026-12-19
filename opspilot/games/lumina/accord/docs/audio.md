# Audio and original score

The game asks for audio on the first player gesture. One live Web Audio context handles all zones. The MP3 sprite decodes once to about 10.1 MB of mono 24 kHz PCM on browsers with OfflineAudioContext. A short sync pulse outside the playable slices compensates for differences in MP3 delay trimming. No separate music timer, streaming service or runtime ZIP extraction is required.

The harbor has an original harp and pad arrangement in D, set against running water and wind. Indoors the piece slows and combines with a celeste and embers. Emberblast has a suspended minor drum ostinato. The Caldera slows it down, and Frostpine mixes it with wind and ice bells. The synth adds a sub-bass drop, midrange sweep, filtered noise and pitch-varied debris to blasts. It also supplies the ferry horn, parry tone and crystal accents. Single-use voices cap at 24 with per-event cooldowns, independent of the three ambient layers. Scene changes fade out the previous layers. Muting and tab visibility control the master gain.

## Credits and file inventory

- Chequered Ink, [400+ Sounds Pack](https://ci.itch.io/400-sounds-pack) and [96 extra effects](https://ci.itch.io/400-sounds-pack/devlog/1784585/96-new-sound-effects-added). The supplied WAV packs contribute 17 and 12 clips. The author's terms allow game use, including commercial use. Do not sell or redistribute the unaltered assets as your own. The two extra ZIPs were byte-identical and were processed once.
- Kenney Vleugels, [RPG Audio](https://kenney.nl/assets/rpg-audio) and [Impact Sounds](https://kenney.nl/assets/impact-sounds), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The source licenses and samples came from a [pinned GitHub mirror](https://github.com/GeorgeQLe/assets-sfx-combat/tree/9662dc1bed3b06ae753045915f9accfac044c7ce) after the direct Kenney downloads returned HTTP 403. Eight RPG and twenty impact clips were selected.
- The supplied PSX interior archive's two demo OGG tracks were catalogued. They are preserved in the upload. The game uses its own score so the themes and transitions work together.
- [audio-sources.json](audio-sources.json) contains the exact source entry paths, hashes, sample offsets, lengths and output hash. The 57 selected clips are downmixed, gain-adjusted and trimmed. The other four cues are original generated music and embers.

## Rebuild

The finished assets are included. To regenerate, provide the original uploaded ZIP directory, Python 3.10+, NumPy and FFmpeg with libmp3lame. Run the command from the project root. The tool verifies input hashes, downloads the pinned Kenney mirror with curl if needed, updates the cue table and checks that every decoded cue still aligns with the input.

```sh
python3 tools/audio_pack.py /path/to/uploads
```

Supply an existing mirror ZIP with `--kenney /path/to/Kenney.zip`. MP3 output hashes may vary across FFmpeg versions.

## Checks

Chromium 158 was exercised with a local embedded bank under a policy denying network connections, and with an HTTP asset URL. A separate browser harness ran all five audio scenes and all event names, triggered ten explosion cues 95 ms apart and checked AudioContext output through AnalyserNode. Both paths muted to silence, resumed playback and released the one-shot voices without console errors. These are software playback checks. Physical speaker balance and iOS hardware audio sessions should still be checked on target devices.
