"""Read-only unless explicitly authorized and a fresh observation shows an outage."""
import json
import os
from datetime import datetime, timezone
from urllib.request import HTTPRedirectHandler, Request, build_opener

ORIGIN = "https://portal.bvtech.org"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def request(path, key=None):
    req = Request(ORIGIN + path, method="POST" if key else "GET")
    if key:
        req.add_unredirected_header("X-Tick-Key", key)
    with build_opener(NoRedirect).open(req, timeout=180 if key else 20) as response:
        if response.status != 200 or response.headers.get_content_type() != "application/json":
            raise ValueError("Unexpected response")
        return json.loads(response.read(65536))


def check(fetch, now, allowed, key):
    data = fetch("/api/health")
    pulse = data["autopilot"]
    delta = (now - datetime.fromisoformat(pulse["observed_at"])).total_seconds()
    if data.get("ok") is not True or not -30 <= delta <= 180:
        return "unknown"
    state = pulse["state"]
    if pulse.get("daily_enabled") is not True:
        return "disabled"
    if state in ("healthy", "running") and pulse.get("ticking") is True:
        return "healthy" if allowed and key.strip() else "monitor_only"
    if state not in ("missing", "stale", "failed") or pulse.get("ticking") is not False:
        return "blocked"
    if not allowed or not key.strip():
        return "unavailable"
    if now.hour < pulse["post_hour_utc"]:
        return "early"
    # Exactly one attempt. Never retry an ambiguous provider outcome here.
    result = fetch("/api/content-autopilot/tick", key)
    if result.get("ran") is True and isinstance(result.get("results"), dict):
        return "processed" if all(v is True for v in result["results"].values()) else "failed"
    return "unknown"


if __name__ == "__main__":
    try:
        state = check(request, datetime.now(timezone.utc),
                      os.getenv("ALLOW_BACKUP") == "1", os.getenv("TICK_KEY", ""))
    except Exception:
        state = "unknown"
    print("Backup check:", state)
    if state == "monitor_only":
        print("::warning::Backup execution is not armed")
    if state == "processed":
        print("::warning::Primary scheduler needs review. Verify provider receipts.")
    raise SystemExit(0 if state in ("healthy", "disabled", "early", "monitor_only", "processed") else 1)
