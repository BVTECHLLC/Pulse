"""Public BVTech worksheets. Fixed public editorial content only, no database or credentials."""
from html import escape
from fastapi import APIRouter, HTTPException, Response
from fastapi.responses import HTMLResponse
from ...services import linkedin_series as series

router = APIRouter(prefix="/guides", tags=["public worksheets"])
_HEAD = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;font:17px/1.54 system-ui,sans-serif;background:#f2f7fb;color:#09223e}
header{background:#071e39;color:#fff}header a{color:white;text-decoration:none;font-weight:650}
header span{color:#58f0cf}header b{font-size:25px;letter-spacing:-1px}
header div,main{max-width:1050px;padding:18px 5vw;margin:auto}
header div,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:12px}
header div{font-size:14px}main{padding-top:34px}small{font-size:13px;letter-spacing:.09em;font-weight:750;color:#00685f;text-transform:uppercase}
h1{font-size:clamp(30px,5vw,52px);letter-spacing:-.04em;line-height:1.06;margin:10px 0 22px}h2{margin:6px 0;font-size:26px;line-height:1.18;letter-spacing:-.03em}
a{color:#16479a;text-underline-offset:3px}nav{gap:6px;margin-bottom:24px}
nav a{flex:1;text-align:center;color:#103459;border:1px solid #c6dae7;border-radius:9px;padding:9px 0;font-size:15px;text-decoration:none;font-weight:700}
nav [aria-current]{background:#123d75;color:white}article{display:grid;gap:32px;grid-template-columns:40% auto;align-items:start}
img{max-width:100%;height:auto;border-radius:14px}p{margin:12px 0}aside{background:white;border-left:4px solid #0e9888;padding:15px 19px;margin:18px 0;border-radius:0 10px 10px 0}
details{margin:26px 0;border-block:1px solid #c6dae7;padding:16px 0}summary{cursor:pointer;font-weight:750}
label{display:flex;gap:12px;padding:12px 0;font-size:15px}input{width:19px;height:19px;flex-shrink:0;accent-color:#00685f}
footer{padding-bottom:36px;flex-wrap:wrap;font-size:15px}footer a:last-child{background:#104a93;color:white;padding:10px 17px;border-radius:9px;text-decoration:none;font-weight:650}button{background:transparent;color:#16479a;border:0;padding:5px 0;font:inherit;text-decoration:underline;cursor:pointer}
@media(max-width:700px){article{display:flex;flex-direction:column-reverse;gap:16px}main{padding-top:22px}img{max-width:430px;width:100%}header div{font-size:12px}nav a{font-size:13px}}
@media print{header,nav,article,footer,summary,button,.download{display:none}main{padding:0}body{background:white;font-size:13px}label{break-inside:avoid;border-bottom:1px solid #aaa;padding:15px 0}details{border:0}h1{font-size:30px}details>label{display:flex}}
</style>"""
_LABELS = ("Mon", "Tue", "Wed", "Thu", "Fri")
_SOURCES = {
    "is-that-really-the-help-desk": ("FTC guidance on tech support scams",
        "https://consumer.ftc.gov/articles/how-spot-avoid-and-report-tech-support-scams"),
    "when-a-work-phone-goes-missing": ("Microsoft guidance for IT administrators",
        "https://learn.microsoft.com/en-us/entra/identity/users/users-revoke-access"),
    "direct-deposit-change-requests": ("FBI guidance on payroll diversion",
        "https://www.ic3.gov/PSA/2019/psa190910"),
    "a-vendor-list-you-can-trust": ("FBI guidance on verifying changes",
        "https://www.ic3.gov/PSA/2024/PSA240911"),
    "microsoft-365-guest-access": ("Microsoft Teams guest access",
        "https://learn.microsoft.com/en-us/microsoftteams/guest-access"),
    "a-simpler-teams-channel": ("Microsoft Teams channel information",
        "https://support.microsoft.com/en-us/teams/teams-channels/show-channel-info-in-microsoft-teams"),
    "moving-authenticator-safely": ("Microsoft Authenticator recovery",
        "https://support.microsoft.com/en-us/authenticator/restore-account-credentials-from-microsoft-authenticator"),
    "sharing-one-file-safely": ("Microsoft OneDrive sharing options",
        "https://support.microsoft.com/en-us/onedrive/share-files-and-folders-in-microsoft-onedrive"),
    "a-practice-employee-departure": ("Microsoft 365 departure checklist",
        "https://learn.microsoft.com/en-us/microsoft-365/identity/remove-former-employee?view=o365-worldwide"),
    "payment-changes": ("FBI guidance on payment changes", "https://www.ic3.gov/PSA/2024/PSA240911"),
    "restore-test": ("CISA backup guidance", "https://www.cisa.gov/sites/default/files/2025-03/StopRansomware-Guide%20508.pdf#page=5")
}


def _check(slug, step):
    if slug not in series.library() or not 1 <= step <= 5:
        raise HTTPException(404)
    return series.library()[slug]


@router.get("/{slug}/{step}.png", include_in_schema=False)
def graphic(slug: str, step: int):
    _check(slug, step)
    return Response(series.picture(slug, step), media_type="image/png",
                    headers={"Cache-Control": "public, max-age=86400"})


@router.get("/{slug}/{step}", response_class=HTMLResponse, include_in_schema=False)
def guide(slug: str, step: int):
    week = _check(slug, step)
    theme = escape(week["theme"])
    spec = series.card(slug, step)
    day = week["days"][step - 1]
    base = "/guides/" + slug + "/"
    link = base + str(step)
    nav, tasks = "", ""
    for n, row in enumerate(week["days"], 1):
        current = ' aria-current="page"' if n == step else ""
        nav += f'<a href="{base}{n}"{current}>{_LABELS[n-1]}</a>'
        tasks += (f'<label><input type="checkbox"><span><b>{escape(row[0])}</b><br>'
                  f'{escape(row[-1])}</span></label>')
    source = ""
    if slug in _SOURCES:
        name, url = _SOURCES[slug]
        source = f'<p><a href="{url}">{name}</a></p>'
    alt = escape(". ".join(f"{k} — {v}" for k, v in spec["rows"]))
    title = escape(spec["title"])
    body = "".join(f"<p>{escape(para)}</p>" for para in day[3].split("\n\n"))
    extra = escape(day[-1])
    return _HEAD + f"""<title>{title} | BVTech</title><meta name="description" content="{extra}">
<meta property="og:image" content="https://portal.bvtech.org{link}.png"></head>
<body><header><div><a href="https://bvtech.org/"><b><span>BV</span>Tech</b></a>Small business IT &nbsp; / &nbsp; Texas</div></header>
<main><small>BVTech &nbsp; / &nbsp; Field guide</small><h1>{theme}</h1>
<nav aria-label="Five steps">{nav}</nav>
<article><a class="download" href="{link}.png" download><img width="1200" height="1350" alt="{alt}" src="{link}.png"></a>
<div><small>Step {step} of 5</small><h2>{title}</h2>{body}
<aside><b>Try this with your team</b><br>{extra}</aside>{source}
<a href="{link}.png" download>Save this graphic</a></div></article>
<details open id="week"><summary>Five steps for the week</summary>{tasks}
<button type="button" onclick="window.print()">Print the checklist</button></details>
<footer><span>Jordan Polasek &nbsp; / &nbsp; BVTech LLC</span>
<a href="https://bvtech.org/contact/">Talk to BVTech about your setup</a></footer></main></body></html>"""
