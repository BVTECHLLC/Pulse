"""Read-only public information. No lookup, signup, tracking or message dispatch."""
from datetime import datetime, time
import os
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from ...services.observer_delivery import EVENT_DATE

router = APIRouter()
_templates = Jinja2Templates(directory=str(Path(__file__).resolve().parents[2] / "templates"))
_CENTRAL = ZoneInfo("America/Chicago")
_CLOSES = datetime.combine(EVENT_DATE, time.min, _CENTRAL)


def _now() -> datetime:
    return datetime.now(_CENTRAL)


@router.get("/observe/", response_class=HTMLResponse, include_in_schema=False)
def observation_guide(request: Request):
    mode = os.getenv("PULSE_OBSERVER_DELIVERY", "auto").strip().lower()
    remaining = (_CLOSES.timestamp() - _now().timestamp()) * 1000
    return _templates.TemplateResponse(
        request=request,
        name="observe.html",
        context={"active": mode in {"auto", "live"} and remaining > 0,
                 "remaining_ms": max(0, int(remaining)), "event_date": EVENT_DATE},
        headers={"Cache-Control": "private, no-store, max-age=0, must-revalidate",
                 "X-Robots-Tag": "noindex, noarchive",
                 "Referrer-Policy": "no-referrer"},
    )
