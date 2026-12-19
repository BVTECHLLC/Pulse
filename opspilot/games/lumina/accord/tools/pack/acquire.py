"""Stage source files in a private scratch directory. Never extract arbitrary ZIP paths."""
import argparse, concurrent.futures, hashlib, json, subprocess, zipfile
from pathlib import Path, PurePosixPath

parser = argparse.ArgumentParser()
parser.add_argument('uploads', type=Path)
parser.add_argument('stage', type=Path)
args = parser.parse_args()
stage = args.stage.resolve()
stage.mkdir(parents=True, exist_ok=True)
sets = {'KayKit_Adventurers': 'heroes', 'PSX_Modular_Medieval': 'medieval',
        'PSX modular house': 'house', 'Stylized Nature': 'nature', 'Fantasy Props': 'props'}
for prefix, subdir in sets.items():
    source = next(args.uploads.glob(prefix+'*.zip'))
    with zipfile.ZipFile(source) as archive:
        for entry in archive.infolist():
            path = PurePosixPath(entry.filename)
            if path.suffix.lower() not in ('.png', '.jpg', '.glb', '.gltf', '.bin', '.txt'):
                continue
            if '..' in path.parts or path.is_absolute() or '\\' in entry.filename or ':' in entry.filename:
                raise ValueError(entry.filename)
            if '.fbx' in entry.filename.lower() or '/fbx' in entry.filename.lower():
                continue
            dst = stage/'provided'/subdir/path
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(archive.read(entry))

def fetch(row):
    repo, commit, path, expected = row
    dst = stage / 'remote' / repo / path
    if dst.is_absolute() and not dst.resolve().is_relative_to(stage):
        raise ValueError(path)
    dst.parent.mkdir(parents=True, exist_ok=True)
    if not dst.exists():
        url = 'https://raw.githubusercontent.com/'+repo+'/'+commit+'/'+path
        subprocess.run(['curl','-fsSL','--retry','2','--max-time','45','-o',str(dst),url],check=True)
    data = dst.read_bytes()
    digest = hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
    if digest != expected:
        raise ValueError('Git blob mismatch: '+path)
sources = json.loads(Path(__file__).with_name('imports.json').read_text())
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(fetch, [(repo,s['commit'],path,checksum) for repo,s in sources.items()
                          for path,checksum in s['files'].items()]))
print('Staged', len(sources), 'repositories and', len(sets), 'user archives.')
