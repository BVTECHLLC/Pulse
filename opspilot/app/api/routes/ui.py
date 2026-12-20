"""Server-rendered HTML pages. Auth is enforced client-side via /api/auth/me
plus the API itself rejecting unauthenticated calls — pages are shells that
fetch their data. Sensitive data never ships in the HTML itself."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session

from ...core.config import get_settings
from ...core.db import get_db

router = APIRouter(tags=["ui"])
_templates = Jinja2Templates(directory=str(Path(__file__).resolve().parents[2] / "templates"))
_s = get_settings()


def _ctx(request: Request, **extra):
    return {"request": request, "app_name": _s.APP_NAME, "version": _s.APP_VERSION, **extra}


# HTML shells must NEVER be cached: the footer version + the JS they load are tied
# to the running build, so a cached page makes a freshly deployed site look stale
# (and can pin clients to an old installer flow). `no-store` defeats both the
# browser cache and any intermediary (e.g. Cloudflare) so a new deploy is visible
# on the very next request. Static assets (/static) keep their own caching.
def _page(name: str, request: Request, **extra) -> HTMLResponse:
    resp = _templates.TemplateResponse(name, _ctx(request, **extra))
    resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    resp.headers["Pragma"] = "no-cache"
    return resp


@router.get("/human.js", include_in_schema=False)
def human_js():
    """The in-house bot-check widget (slide-puzzle + proof-of-work) as a standalone
    script, so server-rendered portal pages can protect their public forms with
    <script src="/human.js">. Cacheable for a day — the logic is version-stable."""
    from ...services import captcha
    return Response(content=captcha.WIDGET_SRC_JS, media_type="application/javascript; charset=utf-8",
                    headers={"Cache-Control": "public, max-age=86400"})


@router.get("/academy/certificate/{code}", response_class=HTMLResponse, include_in_schema=False)
def academy_certificate(code: str, db: Session = Depends(get_db)):
    """Public, shareable, verifiable Academy certificate. Only renders when the
    HMAC-signed code re-confirms the learner actually completed the requirement."""
    from ...services import academy
    cert = academy.certificate_by_code(db, code)
    if not cert:
        return HTMLResponse(
            "<!doctype html><meta charset=utf-8><title>Certificate not found</title>"
            "<body style='font-family:system-ui;background:#0a1424;color:#eaf1ff;text-align:center;padding:12vh 20px'>"
            "<div style='font-size:46px'>🔍</div><h1>Certificate not found</h1>"
            "<p style='color:#9fb0c9'>This certificate link is invalid or has expired.</p>"
            "<p><a style='color:#f2c766' href='/academy'>Go to the Academy →</a></p></body>",
            status_code=404)
    return HTMLResponse(academy.render_certificate_html(cert),
                        headers={"Cache-Control": "public, max-age=300"})


@router.get("/", response_class=HTMLResponse)
def chooser_page(request: Request):
    """The front door: pick BVTech (staff), Client Portal, or the Academy — so the
    three audiences are separated from the very first tap."""
    return _page("chooser.html", request)


@router.get("/arcade", include_in_schema=False)
@router.get("/arcade/", include_in_schema=False)
def arcade_index() -> RedirectResponse:
    """Keep the Portal's game directory in sync with the public Arcade."""
    return RedirectResponse("https://bvtech.org/arcade/", status_code=307)


@router.get("/login", response_class=HTMLResponse)
def login_page(request: Request):
    return _page("login.html", request)


@router.get("/join", response_class=HTMLResponse)
def join_page(request: Request):
    """Open, self-serve Academy registration (students / CTF players / anyone)."""
    return _page("join.html", request)


@router.get("/signup", response_class=HTMLResponse)
def signup_page(request: Request):
    return _page("signup.html", request)


def _preferences(request: Request, *, token="", done=False, error="", status=200):
    return _templates.TemplateResponse(
        request=request, name="unsubscribe.html",
        context=_ctx(request, token=token, done=done, error=error),
        status_code=status, headers={"Cache-Control": "private, no-store",
                                     "X-Robots-Tag": "noindex, nofollow"})


@router.get("/unsubscribe", response_class=HTMLResponse)
def unsubscribe_page(request: Request, e: str = "", db: Session = Depends(get_db)):
    """Read only. Link scanners must never change an email preference."""
    from ...services import suppression
    email = suppression.email_from_token(e)
    if not email:
        return _preferences(request, error="This link is incomplete. Enter your email below." if e else "")
    if suppression.is_suppressed(db, email):
        return _preferences(request, done=True)
    # Rewrap legacy links. No plaintext address or legacy token in the HTML.
    return _preferences(request, token=suppression.token_for(email))


async def _preferences_input(request: Request) -> dict:
    async with request.form(max_files=0, max_fields=2) as data:
        return dict(data)


@router.post("/unsubscribe", response_class=HTMLResponse)
def unsubscribe_submit(request: Request, body: dict = Depends(_preferences_input),
                       db: Session = Depends(get_db)):
    from .public_tools import _limited, save_optout
    from ...services import suppression
    token = body.get("token", "")
    if not token and _limited(request):
        return _preferences(request, error="Please wait a minute and try again.", status=429)
    status = save_optout(db, token, body.get("email"), "public_unsubscribe")
    if status == 200:
        return _preferences(request, done=True)
    if status == 503:
        email = suppression.email_from_token(token)
        return _preferences(request, error="We could not save your choice. Please try again.",
                            token=suppression.token_for(email) if email else "", status=status)
    return _preferences(request, error="Enter a valid email address to unsubscribe.", status=400)


@router.get("/dashboard", response_class=HTMLResponse)
def dashboard(request: Request):
    return _page("dashboard.html", request)


@router.get("/portal", response_class=HTMLResponse)
def portal(request: Request):
    return _page("portal.html", request)


@router.get("/helper", response_class=HTMLResponse)
def helper_page(request: Request):
    """Partner / Helper portal — a scoped, read-only mailbox window for external
    collaborators (Fiverr / LinkedIn / referral partners). Public shell; every
    /api/guest call requires an active GUEST session and is allow-list enforced."""
    return _page("helper.html", request)


@router.get("/academy", response_class=HTMLResponse)
def academy_page(request: Request):
    """Pulse Cyber Academy (v1.2) — mobile-first gamified security training for
    staff and client users alike. The page itself is public shell; every API it
    calls requires a session, and the JS bounces to login on 401."""
    return _page("academy.html", request)


@router.get("/invoice/{invoice_id}", response_class=HTMLResponse)
def invoice_view(invoice_id: int, request: Request):
    return _page("invoice.html", request, invoice_id=invoice_id)


@router.get("/report/{client_id}", response_class=HTMLResponse)
def report_view(client_id: int, request: Request):
    return _page("report.html", request, client_id=client_id)


@router.get("/remote/{token}", response_class=HTMLResponse)
def remote_view(token: str, request: Request):
    return _page("remote.html", request, token=token)


@router.get("/status", response_class=HTMLResponse)
def status_page(request: Request):
    """Public, branded uptime/incident page an MSP can share with its clients.
    The shell fetches /api/status/public; if the page isn't enabled the API
    returns 404 and the page shows a neutral 'not available' message."""
    return _page("status.html", request)


@router.get("/developers", response_class=HTMLResponse)
def developers(request: Request):
    """Branded developer hub: how to authenticate, the event catalog, webhook
    signature verification, inbound ingest, and a link to the live OpenAPI."""
    return _page("developers.html", request)


@router.get("/api/openapi.json")
def openapi_schema(request: Request):
    """The full machine-readable API schema, so any tool (Postman, Zapier, Make,
    a code generator) can import the entire Pulse API. Public by design — it
    describes the surface, never data; every endpoint still enforces auth."""
    return request.app.openapi()
