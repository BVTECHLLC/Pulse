"""Build in a clean directory. Only allowlisted desktop code and art enter the EXE."""
import ast
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from desktop_runtime import VERSION, WORKERS

BASE = Path(__file__).resolve().parent
SERVICES = BASE.parent / "opspilot" / "app" / "services"
HELPERS = (*WORKERS, "autoclaude", "autopilot", "channel_rewriter", "cloudflare_pages_deploy",
           "dialpad_integration", "generate_prospects", "google_business_profile", "hubspot_tracker",
           "local_automation", "post_queue", "posts_index", "retroactive_backlinks", "tacticalrmm_integration")
ART = ("bvtech-orbit-v4.gif", "jordan-flip-v4.gif", "solo-msp-2023.png")
APP = "BVTech-CommandCenter"


def cut(text, start, end, replacement=""):
    offset = text.index(start)
    return text[:offset] + replacement + text[text.index(end, offset + len(start)):]


def desktop_source():
    """Keep the existing app source intact. Prepare the Windows business edition."""
    text = (BASE / "bvtech_app.py").read_text(encoding="utf8")
    config = ast.literal_eval(next(n.value for n in ast.parse(text).body
        if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", None) == "DEFAULT_CONFIG"))
    # A published binary must never supply a postal address on behalf of a
    # fresh installation. Existing local profiles keep their configured address.
    if config.get("physical_address"):
        text = text.replace(config["physical_address"], "")
    text = re.sub(r"^- Location: .+$", "- Location: Texas", text, flags=re.M)
    for field in ("wp_relay_key", "jp_relay_key", "cf_account_id", "jp_cf_account_id", "dialpad_user_id"):
        if config.get(field):
            text = text.replace(config[field], "")
    text = re.sub(r'^app\.config\["SECRET_KEY"\] = .+$', 'app.config["SECRET_KEY"] = os.urandom(32)', text, flags=re.M)
    text = cut(text, '<!-- ===== CYBER AUDIT', '<div class="tab-content" id="tab-settings">')
    text = cut(text, '// ==================== CYBER AUDIT', '// ==================== SUPER POSTING')
    text = cut(text, '# CYBERSECURITY AUDIT', '# CLOUDFLARE PAGES ROUTES')
    text = "\n".join(line for line in text.splitlines() if "switchTab('cyberaudit'" not in line) + "\n"
    if any(token in text for token in ("/api/cyber/", "cyberaudit", "_scan_ports")):
        raise ValueError("Unexpected module in desktop app")
    text = text.replace('APP_VERSION = "32.1"', f'APP_VERSION = "{VERSION}"')
    text = text.replace('v32.1 FINAL', 'v' + VERSION).replace("lastSeen !== '32.1'", f"lastSeen !== '{VERSION}'")
    text = cut(text, '    "current_version": "32.1",', '    "history": [', '''
    "current_version": APP_VERSION,
    "codename": "BVTech Mail",
    "v31": {
        "title": "Command Center " + APP_VERSION,
        "date": "December 2026",
        "highlights": [
            "New mail includes the animated BVTech signature and inline artwork.",
            "Replies use hosted artwork. Signature checks prevent duplicate footers.",
            "The Windows app includes its Python runtime and keeps settings beside the executable.",
        ],
    },
''')
    text = text.replace('"sender_title":"Managing Partner","sender_phone":"(210) 538-3669"',
                        '"sender_title":"Founder & Managing Partner","sender_phone":"(210) 538-3669 ext. 1"')
    # Frozen workers use only bundled modules. No system Python or writable script search path.
    text = cut(text, '# v18.1: PYINSTALLER SYS.PATH FIX', 'from flask import')
    text = cut(text, '# PYTHON EXECUTABLE FINDER', '# v18.1: CONFIG', '''
PYTHON_EXE = sys.executable
APP_DIR = os.getcwd()
RESOURCE_DIR = getattr(sys, "_MEIPASS", os.path.dirname(__file__))

def kill_previous_instances(port):
    # A second launch must never terminate an unrelated process on the same port.
    import socket
    with socket.socket() as probe:
        probe.settimeout(0.5)
        if probe.connect_ex(("127.0.0.1", port)) == 0:
            try:
                import requests
                info = requests.get(f"http://127.0.0.1:{port}/api/health", timeout=2,
                                    allow_redirects=False).json()
                if info.get("modules_total") == 8 and info.get("version"):
                    webbrowser.open(f"http://127.0.0.1:{port}/")
                else:
                    raise ValueError("Another program owns this port")
            except Exception:
                if sys.platform == "win32":
                    import ctypes
                    ctypes.windll.user32.MessageBoxW(0, "Port 5678 is busy. Close the existing app before opening Command Center.", APP_NAME, 48)
            raise SystemExit(0)

''')
    text = text.replace('os.path.join(APP_DIR, "favicon.png")', 'os.path.join(RESOURCE_DIR, "favicon.png")')
    # The original favicon.png is actually a JPEG. Preserve its bytes.
    text = text.replace('send_file(fav_path, mimetype="image/png")', 'send_file(fav_path, mimetype="image/jpeg")')
    text = text.replace('os.path.join(APP_DIR, "bvtech.ico")', 'os.path.join(RESOURCE_DIR, "bvtech.ico")')
    text = cut(text, 'def _script_path(name):', '@app.route("/api/run/scraper")')
    text = re.sub(r'PYTHON_EXE, _script_path\("([a-z_]+)\.py"\)', r'PYTHON_EXE, "--worker", "\1"', text)
    if '_script_path(' in text:
        raise ValueError("Check desktop worker paths")
    text = text.replace('subprocess.Popen(["start","cmd","/k"]+cmd, shell=True, cwd=APP_DIR)',
                        'subprocess.Popen(cmd, cwd=APP_DIR, creationflags=subprocess.CREATE_NEW_CONSOLE)')
    text = cut(text, '    # Build the command: pythonw', '    if task.schedule == "hourly":',
               """    cmd = f'"{sys.executable}" --run-task {name}'\n""")
    text = text.replace('if _orm_config.get("enabled"):\n    _start_orm_scheduler()',
                        'if __name__ == "__main__" and len(sys.argv) == 1 and _orm_config.get("enabled"):\n    _start_orm_scheduler()')
    text = text.replace("setTimeout(checkWelcome, 500);", "")
    compile(text, "desktop_app.py", "exec")
    return text


def stage(dst):
    dst.mkdir(exist_ok=False)
    for name in (*HELPERS, "desktop_runtime"):
        shutil.copyfile(BASE / (name + ".py"), dst / (name + ".py"))
    (dst / "desktop_app.py").write_text(desktop_source(), encoding="utf8")
    for name in ("bvtech.ico", "favicon.png"):
        shutil.copyfile(BASE / name, dst / name)
    campaign_path = dst / "email_campaign.py"
    campaign = campaign_path.read_text(encoding="utf8")
    campaign = re.sub(r'^    "physical_address": ".*",$', '    "physical_address": "",',
                      campaign, count=1, flags=re.M)
    campaign = campaign.replace('"sender_title": "Managing Partner"',
                                '"sender_title": "Founder & Managing Partner"')
    campaign = campaign.replace('"sender_phone": "(210) 538-3669"',
                                '"sender_phone": "(210) 538-3669 ext. 1"')
    # Require a local sender address for live campaigns only.
    bridge = "    engine = EmailCampaignEngine("
    if campaign.count(bridge) != 1:
        raise ValueError("Check the campaign settings bridge")
    campaign = campaign.replace(bridge, """    if not (args.dry_run or args.sync_only or CONFIG.get("physical_address", "").strip()):
        parser.error("Save the business mailing address in Settings before running an email campaign.")

""" + bridge)
    campaign_path.write_text(campaign, encoding="utf8")
    # Import the same renderer as Pulse, from the bundle only.
    shutil.copyfile(SERVICES / "mail_signature.py", dst / "mail_signature.py")
    renderer = (BASE / "bvtech_signature.py").read_text(encoding="utf8")
    renderer = cut(renderer, "def _renderer():", "def sender_profile(",
                   "def _renderer():\n    import mail_signature\n    return mail_signature\n\n\n")
    (dst / "bvtech_signature.py").write_text(renderer, encoding="utf8")
    for name in ART:
        shutil.copyfile(SERVICES / name, dst / name)
    return dst


def run(args, cwd, **kw):
    return subprocess.run(args, cwd=cwd, check=True, timeout=360, **kw)


def main():
    if os.name != "nt" or sys.maxsize <= 2**32:
        raise SystemExit("Use 64-bit Windows Python for this build.")
    output = BASE / "dist" / "verified"
    with tempfile.TemporaryDirectory(prefix="BVTech build ") as tmp:
        path = stage(Path(tmp) / "app")
        run([sys.executable, "-I", "-c",
             "import sys,os;sys.path.insert(0,os.getcwd());import desktop_runtime;desktop_runtime.start()", "--self-test"], path)
        options = ["--onefile", "--console", "--hide-console", "hide-early", "--noupx",
                   "--noconfirm", "--clean", "--icon=bvtech.ico", "--name", APP, "--collect-data", "tzdata"]
        for name in (*HELPERS, "bvtech_signature", "desktop_app", "mail_signature"):
            options.extend(["--hidden-import", name])
        for name in (*ART, "bvtech.ico", "favicon.png"):
            options.extend(["--add-data", name + ":."])
        run([sys.executable, "-m", "PyInstaller", *options, "desktop_runtime.py"], path)
        exe = path / "dist" / (APP + ".exe")
        # Launch the standalone executable in a clean directory containing no source files.
        run([exe, "--self-test"], exe.parent)
        for worker in WORKERS:
            check = run([exe, "--worker", worker, "--help"], exe.parent, capture_output=True)
            if b"usage:" not in check.stdout.lower():
                raise ValueError(f"Worker failed: {worker}")
        data = exe.read_bytes()
        pe = int.from_bytes(data[60:64], "little")
        if data[:2] != b"MZ" or data[pe:pe+6] != b"PE\0\0\x64\x86":
            raise ValueError("Expected x64 PE executable")
        digest = hashlib.sha256(data).hexdigest()
        print(f"VERIFIED {VERSION} AMD64 {len(data)} bytes SHA256 {digest}")
        output.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(exe, output / exe.name)
        (output / "SHA256.txt").write_text(f"{digest}  {exe.name}\n", encoding="ascii")
        shutil.copyfile(BASE / "Windows-Readme.txt", output / "Readme.txt")


if __name__ == "__main__":
    main()
