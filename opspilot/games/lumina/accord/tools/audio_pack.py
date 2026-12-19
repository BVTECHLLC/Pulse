"""Build Realm of Lumina's pre-trimmed audio sprite and cue table.
Requires Python 3.10+, numpy and ffmpeg with libmp3lame. See docs/audio.md.
"""
import argparse
import hashlib
import io
import json
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path

import numpy as np


ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'public/assets/sounds'
KENNEY = 'https://codeload.github.com/GeorgeQLe/assets-sfx-combat/zip/9662dc1bed3b06ae753045915f9accfac044c7ce'
RATE = 24000
PADDING = RATE // 12
RNG = np.random.default_rng(507)
SOURCES = {
    'CI': 'e8bdac392d48e27936d7387198b8f803b37b8e2defc46afd4336cb0af1858a49',
    'Extra': '5750cbbee91ecd6efd0862175668bfcd0240641d7b65dd11e1be3d0135057f33',
    'Kenney': '7fd99abc1907915d8b690b952f330562a8f69a9bb19b764637952e71d6d78d4a',
}
FILES = {
    'CI': [
        'Environment/ambient_wind', 'Environment/water_babbling_loop',
        'Environment/water_drop_medium', 'Environment/water_splashing',
        'Environment/fire_lighting', 'Environment/ice_in_water',
        'Items/jingle_bells_2', 'Items/shovel_dig', 'Items/coins_gather_small',
        'Weapons/sword_unsheath', 'Weapons/sword_clash', 'Weapons/sword_light',
        'Weapons/sword_slice', 'Weapons/weapon_unequip', 'Weapons/shot_muffled',
        'Materials/glass_ping_small', 'Other/whoosh_1',
    ],
    'Extra': [
        'bird_tweet', 'leaves_chop', 'leaves_rustle_quick', 'impact_heavy_dull',
        'stone_rumble', 'bricks_drop', 'splash_quick', 'wood_creak_1', 'door_clunk',
        'human_gulp', 'land_in_dirt', 'chest_open',
    ],
    'Kenney': [
        'rpg-audio/Audio/' + f for f in (
            'cloth3', 'knifeSlice', 'knifeSlice2', 'metalClick', 'bookFlip2',
            'doorOpen_1', 'handleCoins2', 'chop',
        )
    ] + [
        'impact-sounds/Audio/' + f for f in (
            'impactGlass_heavy_001', 'impactGlass_light_002',
            'impactMetal_heavy_003', 'impactMetal_medium_000',
            'impactPlate_heavy_002', 'impactPunch_heavy_000',
            'impactMining_003', 'impactBell_heavy_004',
        )
    ] + [
        f'impact-sounds/Audio/footstep_{ground}_{n:03d}'
        for ground in ('snow', 'wood', 'grass', 'concrete') for n in (0, 2, 4)
    ],
}


def read_packs(uploads, kenney):
    archives = {}
    # Skip the hundreds of MB of other uploads, including the second identical Extra ZIP.
    for path in sorted(Path(uploads).glob('*.zip')):
        if not path.name.startswith(('96 Extra SFX', '400 Sounds Pack')):
            continue
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        for label in ('CI', 'Extra'):
            if digest == SOURCES[label]:
                archives[label] = path
    if not kenney.exists():
        subprocess.run(['curl', '-fLsS', '--max-time', '90', KENNEY, '-o', str(kenney)], check=True)
    if hashlib.sha256(kenney.read_bytes()).hexdigest() != SOURCES['Kenney']:
        raise RuntimeError('Mirror archive differs from the reviewed Kenney bundle')
    archives['Kenney'] = kenney
    missing = set(FILES) - set(archives)
    if missing:
        raise FileNotFoundError('Expected verified ZIPs for ' + ', '.join(missing))
    for label, files in FILES.items():
        with zipfile.ZipFile(archives[label]) as z:
            for path in files:
                entry = f'assets-sfx-combat-{KENNEY.split("/")[-1]}/assets/kenney/{path}.ogg' if label == 'Kenney' else path + '.wav'
                yield label, entry, z.read(entry)


def decode(data):
    pcm = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', 'pipe:0', '-vn', '-ac', '1', '-ar', str(RATE),
        '-f', 'f32le', 'pipe:1',
    ], input=data)
    return np.frombuffer(pcm, '<f4').astype(float)


def shape(data, loop=False):
    """Gate only the edges. Keep a short lead so the first transient stays intact."""
    data -= np.mean(data)
    if loop:
        # Equal-power crossfade over the seam of natural ambiences.
        n = int(.32 * RATE)
        ramp = np.linspace(0, np.pi / 2, n)
        data[:n] = data[:n] * np.sin(ramp) + data[-n:] * np.cos(ramp)
        data = data[:-n]
    else:
        nonzero = np.where(np.abs(data) > np.max(np.abs(data)) * .012)[0]
        data = data[max(0, nonzero[0] - RATE // 180):nonzero[-1] + RATE // 25]
        data[:48] *= np.linspace(0, 1, 48)
        data[-240:] *= np.linspace(1, 0, 240)
    return normalize(data)


def normalize(data):
    # Leave headroom for MP3 and overlapping layers.
    return data * min(.79 / np.max(np.abs(data)), .125 / np.sqrt(np.mean(data**2)))


def hearth():
    """Loopable embers, with sparse crackle over a changing low-frequency bed."""
    n = 6 * RATE
    white = RNG.normal(size=n)
    out = np.zeros(n)
    for box, level in [(35, 1.4), (94, 4.2), (8, .15)]:
        out += level * np.convolve(white, np.ones(box) / box, 'same')
    for _ in range(62):
        k = RNG.integers(0, n - 720)
        out[k:k+720] += RNG.normal(size=720) * RNG.uniform(.4, 2.3) * np.exp(-np.arange(720)/110)
    return shape(out, True)


def score(beat, progression, phrases, cold=False, battle=False):
    """Original cyclic arrangement. Sustains wrap exactly through the loop boundary."""
    out = np.zeros(round(len(progression) * beat * 4 * RATE))
    for i, root in enumerate(progression):
        def note(start, key, length, level, voice):
            t = np.arange(round(length * RATE)) / RATE
            phase = 2 * np.pi * 440 * 2 ** ((key - 69) / 12) * t
            fade = np.minimum(1, (length - t) / .08)
            if voice == 'harp':
                signal = (np.sin(phase) + .42*np.sin(phase*2.003)*np.exp(-4*t)
                          + .19*np.sin(phase*3.01)*np.exp(-7*t))
                signal *= np.minimum(1, t/.007)*np.exp(-2.6*t)
            elif voice == 'bell':
                signal = np.sin(phase) + .21*np.sin(phase*2.72)*np.exp(-3*t)
                signal *= np.minimum(1, t/.014)*np.exp(-2*t)
            elif voice == 'drum':
                signal = np.sin(phase + 16*(1-np.exp(-50*t))) * np.exp(-7*t) * np.minimum(1, t/.005)
            else:
                signal = np.sin(phase) + .21*np.sin(phase*2.005) + .34*np.sin(phase*.996)
                signal *= np.sin(np.pi*t/length)**2
            pos = round((i*4 + start) * beat * RATE)
            at = (np.arange(len(t)) + pos) % len(out)
            out[at] += signal * fade * level

        if battle:
            for start in (0, 1.5, 3.25):
                note(start, root, .67, .55 if start == 0 else .21, 'drum')
        if not cold:
            note(-1, root, beat*6, .28, 'pad')
            note(-.3, root+7, beat*5, .15, 'pad')
        for start, key in phrases[i]:
            note(start, key, 2.6, .29 if cold else .38, 'bell' if cold else 'harp')
    return normalize(out)


def originals():
    yield 'embers', hearth()
    # Harbor in D major, opening with a rising fifth and resolving over Asus.
    yield 'harborSong', score(.79, [38, 35, 43, 45, 38, 40, 43, 45], [
        [(0,62),(.75,69),(1.5,74),(3,78)], [(0,71),(2.5,66)],
        [(.5,67),(1.5,74),(2.25,76),(3,74)], [(0,69),(2,64)],
        [(0,66),(.75,69),(1.5,74),(2.5,76),(3,78)], [(.5,79),(2,71)],
        [(0,67),(1,69),(2.5,74),(3,71)], [(0,69),(1,64),(2,62)],
    ])
    # War drum under a suspended D minor ostinato.
    yield 'warSong', score(.57, [38,38,34,33,38,36,31,33], [
        [(0,50),(1.5,57),(2,62)], [(1,57),(3,53)], [(0,53),(3,57)],
        [(.5,52),(2,49)], [(0,50),(1.5,57),(2,65)], [(1,60),(3,55)],
        [(0,50),(1.5,53),(2.5,58)], [(0,57),(2,52)],
    ], battle=True)
    yield 'iceSong', score(.93, [0]*4, [
        [(.5,81),(1,78),(2,74)], [(0,69),(3,71)], [(.5,74),(2,78)], [(0,76),(1.5,69)],
    ], cold=True)


def build(args, tmp):
    TARGET.mkdir(exist_ok=True, parents=True)
    cues, sources = {}, []
    out = io.BytesIO()
    # A short calibration pulse outside the playable cues lets browsers compensate
    # for inconsistent MP3 encoder-delay trimming, including on older WebKit.
    t = np.arange(int(.08 * RATE)) / RATE - .04
    out.write((.75 * np.exp(-(t/.00045)**2)).astype('<f4').tobytes())

    def append(key, sample):
        assert key not in cues, key
        out.write(bytes(PADDING * 4))
        start = out.tell() // 4
        cues[key] = [start, len(sample)]
        out.write(sample.astype('<f4').tobytes())

    for pack, path, data in read_packs(args.uploads, args.kenney or tmp / 'Kenney.zip'):
        name = Path(path).stem
        append(name, shape(decode(data), name in ('water_babbling_loop', 'ambient_wind')))
        sources.append({'id':name, 'source':pack, 'path':path, 'sha256':hashlib.sha256(data).hexdigest()})
    for name, sample in originals():
        append(name, sample)
    out.write(bytes(PADDING * 4))
    mp3 = TARGET / 'sfx.mp3'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE),
                    '-ac', '1', '-i', 'pipe:0', '-codec:a', 'libmp3lame', '-b:a', '64k',
                    '-map_metadata', '-1', str(mp3)], input=out.getvalue(), check=True)
    # Decode from a seekable file to verify gapless MP3 timing and every cue.
    pcm = np.frombuffer(subprocess.check_output([
        'ffmpeg','-v','error','-i',str(mp3),'-f','f32le','pipe:1']), '<f4')
    assert abs(len(pcm) - out.tell() // 4) < PADDING
    for label, (start, length) in cues.items():
        a = pcm[start:start+length]
        b = np.frombuffer(out.getvalue(),'<f4', length, start*4)
        assert np.corrcoef(a, b)[0,1] > .8, label
    doc = {'sampleRate': RATE, 'archives':SOURCES, 'kenneySource':KENNEY,
           'files':sources, 'cues':cues, 'outputSHA256':hashlib.sha256(mp3.read_bytes()).hexdigest()}
    (ROOT / 'docs/audio-sources.json').write_text(json.dumps(doc, indent=2) + '\n')
    src = ROOT / 'src/audio.js'
    code = src.read_text()
    table = '// @audio-generated\nconst RATE = %d;\nconst cues = {\n' % RATE
    table += ''.join(f'  {name}: [{start}, {length}],\n' for name,(start,length) in cues.items())
    table += '};\n// @audio-end'
    result, total = re.subn(r'// @audio-generated.*?// @audio-end', table, code, flags=re.S)
    assert total == 1
    src.write_text(result)
    print(f'{len(sources)} sources, {len(cues)} cues, {len(pcm)/RATE:.1f}s, {mp3.stat().st_size:,} bytes, timing verified')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('uploads', type=Path)
    parser.add_argument('--kenney', type=Path, help='already downloaded CC0 mirror ZIP')
    with tempfile.TemporaryDirectory() as work:
        build(parser.parse_args(), Path(work))
