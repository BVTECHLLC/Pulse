"""Packaged desktop startup and offline self-test. Runs before the Flask server."""
import base64
import importlib
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile

WORKERS = ("email_campaign", "sms_campaign", "power_dialer", "prospect_scraper", "super_scraper")
VERSION = "32.1.1"


def start():
    # Keep writable files beside the EXE. Never add that directory to the
    # module search path or load executable scripts from a user data folder.
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    root = Path(sys.executable).parent if getattr(sys, "frozen", False) else Path(__file__).parent
    os.chdir(root)
    if sys.argv[1:2] == ["--self-test"]:
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as sandbox, patch(
            "socket.socket.connect", side_effect=AssertionError("Offline check attempted a connection")
        ):
            os.chdir(sandbox)
            try:
                check_desktop()
            finally:
                os.chdir(root)
        return
    if sys.argv[1:2] == ["--worker"]:
        if len(sys.argv) < 3 or sys.argv[2] not in WORKERS:
            raise SystemExit("Unknown Command Center worker")
        # Unlike the background helpers, the interactive dialer needs its window.
        if sys.argv[2] == "power_dialer" and os.name == "nt" and "--help" not in sys.argv:
            import ctypes
            ctypes.windll.kernel32.GetConsoleWindow.restype = ctypes.c_void_p
            window = ctypes.windll.kernel32.GetConsoleWindow()
            if window:
                ctypes.windll.user32.ShowWindow(ctypes.c_void_p(window), 5)
        sys.argv = sys.argv[2:]
        runpy.run_module(sys.argv[0], run_name="__main__", alter_sys=True)
        return
    runpy.run_module("desktop_app", run_name="__main__", alter_sys=True)


def check_desktop():
    from unittest.mock import patch
    from bvtech_signature import sign_message
    import desktop_app as desktop
    import email_campaign
    import tacticalrmm_integration as inbox

    def require(ok, label):
        if not ok:
            raise RuntimeError(label)

    require(not Path("bvtech_config.json").exists(), "Unexpected configuration in self-test")
    require(not email_campaign.CONFIG["physical_address"], "Bundled campaign address")
    require(not any(desktop.DEFAULT_CONFIG.get(k) for k in (
        "physical_address", "wp_relay_key", "jp_relay_key", "client_secret", "gh_token",
        "cf_api_token", "cf_account_id", "jp_cf_account_id", "dialpad_user_id")), "Bundled account data")
    client = desktop.app.test_client()
    health = client.get("/api/health").get_json()
    require(health["ok"] and health["version"] == VERSION and health["modules_ok"] == 8, str(health))
    page = client.get("/")
    require(page.status_code == 200 and b'compose-body' in page.data, "Dashboard failed")
    with client.get("/favicon.png") as icon:
        require(icon.mimetype == "image/jpeg" and icon.data.startswith(b"\xff\xd8\xff"), "Application icon missing")
    require(all(not rule.rule.startswith("/api/cyber/") for rule in desktop.app.url_map.iter_rules()), "Unexpected module")
    for worker in WORKERS:
        require(callable(importlib.import_module(worker).main), worker)

    def check_message(msg, sender, brand, count, reply=False):
        sign_message(msg, sender, {}, reply=reply)
        html = msg["body"]["content"]
        require(html.count('data-bvtech-signature=') == 1 and f'"{brand}-v4"' in html, brand)
        require(msg.get("internetMessageHeaders") == [
            {"name": "X-BVTech-Signature", "value": "bvtech-v2"}], "Missing duplicate guard")
        images = msg.get("attachments", [])
        require(len(images) == count == html.count('src="cid:'), "Inline image count")
        for item in images:
            data = base64.b64decode(item["contentBytes"], validate=True)
            require(item["isInline"] and html.count("cid:" + item["contentId"]) == 1, "Broken reference")
            require(data.startswith((b"GIF8", b"\x89PNG")), "Invalid image")
        if reply:
            require(html.count("bvtech-orbit-v4.gif") == 1 and html.count("jordan-flip-v4.gif") == 1, "Reply images")

    with patch.object(inbox.M365InboxClient, "_post", return_value=({"ok": True}, None)) as post:
        for endpoint, reply in [("/api/inbox/send", False), ("/api/inbox/reply/test", True)]:
            response = client.post(endpoint, json={"to": "test@example.invalid", "subject": "Offline", "body": "<p>Check</p>"})
            require(response.status_code == 200 and post.called, endpoint)
            check_message(post.call_args.args[1]["message"], "help@bvtech.org", "jordan", 0 if reply else 3, reply)
            post.reset_mock()
    with patch.object(email_campaign.msal, "ConfidentialClientApplication"), patch.object(
        email_campaign.requests, "post"
    ) as post:
        post.return_value.status_code = 202
        mc = email_campaign.GraphMailClient("test", "test", "test")
        mc._get_token = lambda: "offline"
        mc.send_email("help@bvtech.org", "test@example.invalid", "Offline", "<p>Check</p>")
        check_message(post.call_args.kwargs["json"]["message"], "help@bvtech.org", "jordan", 3)
    for sender, brand in [("support", "business"), ("academybot", "academy"), ("portal", "portal"),
                          ("mail", "mail"), ("gaming", "gaming"), ("bot", "lumina")]:
        msg = {"body": {"contentType": "HTML", "content": "Check"}}
        address = sender + "@bvtech.org"
        sign_message(msg, address, {})
        check_message(msg, address, brand, 1)
    print(json.dumps({"version": VERSION, "modules": health["modules_ok"], "brands": 7,
                      "dashboard": True, "send_reply_campaign": True, "offline": True}))


if __name__ == "__main__":
    start()
