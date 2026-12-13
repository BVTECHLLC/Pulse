"""Optional private audio pack import. Requires Python 3.9+ and no dependencies.

From the project folder run python3 ops/import_sounds.py "/path/to/both/zips"
On Windows use py -3 ops/import_sounds.py "C:\\path\\to\\both\\zips"
Append ?packs=1 to the local game URL, then enable sound in the game.
The uploaded ZIPs contain no license text. Check distribution rights before
hosting any imported sounds. The default game uses its own synthesized audio.
"""

import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path


# Only the exact reviewed WAVs can be imported. No archive paths are extracted.
# Each tuple contains the output stem, archive member and SHA-256 of the WAV.
PACKS = {
    "400 Sounds Pack.zip": [
        ("water", "Environment/water_babbling_loop.wav", "5b6888c9c6d6ad0cf33453f280ac42f5818c3b80fa304f6d48fd5f86eaff6162"),
        ("step1", "Footsteps/foley_footstep_gravel_1.wav", "c5787413c573d6af367f8839d2a3aa2fb322b8b00afea018e575f2379e5839d6"),
        ("step2", "Footsteps/foley_footstep_gravel_3.wav", "809e011cf70b36e9f6f4d23b1112159b35cf32fdde9f308ce10c381f1818c368"),
        ("swing", "Other/whoosh_1.wav", "a5c147611caa5fb2ffd41ebe199cacce7817b00f59d4e1f1107447112b258e9a"),
        ("coin", "Items/coins_gather_small.wav", "370a0d65c850f78feefae068ed6a80289f2acb58d3eea4f5c9edea05d8cd3a7f"),
        ("page", "Items/book_open.wav", "5f2ec2e3dd0ed10bbb6c47eac86b4c0278db1f6b5e42e9b201b8f3a071df240a"),
    ],
    "96 Extra SFX.zip": [
        ("bird", "bird_tweet.wav", "cb35c1c00d452e971dea12ef1a20f66cb95fa9cf0e694e0d89a6e139d12d001e"),
        ("splash", "splash_quick.wav", "8902fb8573bd482f6d75e73e011a9f913f8ee8756c53f373ec79863b5e8f01db"),
        ("mine", "stone_on_stone.wav", "ad0426909525d61977864be623dfe34cf8594a183ef8a48f76a622be219d3d6a"),
        ("impact", "impact_heavy_dull.wav", "cb54c0d98c1e9b3a8e396ea1418dcade322abb091fd1a97a778a4f86567cc106"),
        ("hurt", "hit_muffled.wav", "e153a5fca277d69db6704dec40e543358dc23fe53d13f8d306d4a5c772a3adb8"),
    ],
}


def import_sounds(folder):
    verified = {}
    for name, members in PACKS.items():
        with zipfile.ZipFile(folder / name) as archive:
            for stem, member, expected in members:
                with archive.open(member) as stream:
                    data = stream.read(800_001)
                if len(data) > 800_000 or hashlib.sha256(data).hexdigest() != expected:
                    raise ValueError(f"Unexpected audio content in {name} / {member}")
                verified[stem] = data

    # Validate both packs before creating anything. Reserve the directory
    # exclusively and write the manifest last so incomplete sets stay disabled.
    destination = Path(__file__).resolve().parents[1] / "vale" / "sfx"
    destination.mkdir(exist_ok=False)
    for stem, data in verified.items():
        with (destination / f"{stem}.wav").open("xb") as output:
            output.write(data)
    with (destination / "manifest.json").open("x", encoding="utf-8") as output:
        json.dump({"version": 1, "clips": sorted(verified)}, output)
    print(f"Imported {len(verified)} verified clips. Add ?packs=1 to the local game URL.")
    print("Keep vale/sfx/ private until you confirm public distribution rights.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Import optional local Vesperwake effects.")
    parser.add_argument("folder", type=Path, help="Directory containing both original ZIPs")
    try:
        import_sounds(parser.parse_args().folder)
    except FileExistsError:
        sys.exit("The destination already exists. Refusing to overwrite local audio.")
    except (OSError, ValueError, KeyError, RuntimeError, zipfile.BadZipFile) as exc:
        sys.exit(f"Audio import failed. {exc}")
