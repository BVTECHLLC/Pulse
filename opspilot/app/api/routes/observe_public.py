"""Keep existing print links working without relaying request data."""
from fastapi import APIRouter
from fastapi.responses import RedirectResponse

router = APIRouter()


@router.get("/observe", include_in_schema=False)
@router.get("/observe/", include_in_schema=False)
def observation_guide():
    return RedirectResponse(
        "https://jordanpolasek.com/observe/", status_code=302,
        headers={"Cache-Control": "private, no-store, max-age=0, must-revalidate",
                 "X-Robots-Tag": "noindex, nofollow, noarchive",
                 "Referrer-Policy": "no-referrer"},
    )
