"""BVTech outbound signature and email alternatives. No network I/O."""
from __future__ import annotations

from email.message import EmailMessage
from email.policy import EmailPolicy
from base64 import b64encode
from email.utils import make_msgid, parseaddr
from hashlib import sha256
from html import escape
from pathlib import Path
import re

PHOTO = "https://bvtech.org/assets/img/signatures/jordan-flip-v4.gif"
_GIF = Path(__file__).with_name("jordan-flip-v4.gif")
_DIGEST = "8a98dafbb619612e0f752e4ae6191e057647de586809d3c031d4466e3adfdf86"
LOGO = "https://bvtech.org/assets/img/signatures/bvtech-orbit-v4.gif"
_LOGO_FILE = Path(__file__).with_name("bvtech-orbit-v4.gif")
_LOGO_DIGEST = "50cb1d0f89162fa392845baa6cd83f0a6c94dea51a382041bdb81a7ab3246c84"
MEDAL = "https://bvtech.org/assets/img/signatures/solo-msp-2023.png"
_MEDAL_FILE = Path(__file__).with_name("solo-msp-2023.png")
_MEDAL_DIGEST = "189bb0f7da2dce4d5088b8183da8b7ed72c43d2b61ef970a3a2176a25d8cd2ce"
_AWARD = re.compile(r"""(<img\b[^>]*?\ssrc\s*=\s*)(["'])""" + re.escape(MEDAL) + r"""\2""", re.I)
# Match only the original first-party portrait, never a URL from message text.
_PORTRAIT = re.compile(
    r"""(<img\b[^>]*?\ssrc\s*=\s*)(["'])https://(?:www\.)?bvtech\.org/assets/img/"""
    r"""(?:signatures/jordan\.jpg|signatures/jordan-flip-v4\.gif|jordan-polasek-signature\.gif)(?:\?[^"'<>]*)?\2""",
    re.I,
)
_COMPANY_LOGO = re.compile(
    r"""(<img\b[^>]*?\ssrc\s*=\s*)(["'])https://bvtech\.org/assets/img/signatures/bvtech-orbit-v4\.gif\2""", re.I
)
# Match only known unedited first-party vault cards. A manual edit
# continues to take precedence over the built-in founder design.
_LEGACY_JORDAN = "b2e9cb79bac0ac5e6b2bf8642510358c0bb13637a326fb5cf309f34856c7bb61"
_PREVIOUS_JORDAN = "3d1678d26c937963a6e6519c44d18ad2c02d7b62086f90b1728e17a2523fbe36"
_MARKED = re.compile(r"<!--\s*bvtech-signature-start\s*-->(.*?)<!--\s*bvtech-signature-end\s*-->", re.I | re.S)
_UNSUB = re.compile(
    r"https://(?:(?:portal\.)?bvtech\.org/unsubscribe\?e=|"
    r"(?:www\.)?bvtech\.org/optout/?[?#](?:e|token)=)[A-Za-z0-9_.~%=-]+(?=\s|$)"
)


class _WirePolicy(EmailPolicy):
    """Leave the ASCII one-click URL intact for native mail client controls."""

    def fold_binary(self, name, value):
        if name.lower() == "list-unsubscribe":
            # The default 78-column header encoder can turn the URL into
            # encoded words. A recipient-specific URL fits one RFC 5322 line.
            line = f"{name}: {value}"
            if len(line) > 998 or not line.isascii() or not line.isprintable():
                raise ValueError("Invalid unsubscribe header")
            return (line + self.linesep).encode("ascii")
        return super().fold_binary(name, value)


WIRE_POLICY = _WirePolicy(linesep="\r\n")


def add_delivery_headers(message: EmailMessage, headers: dict) -> None:
    """Metadata may never add recipients or redirect replies."""
    seen = set()
    for name, value in headers.items():
        if value is None:
            continue
        if (not re.fullmatch(r"(?:List-Unsubscribe(?:-Post)?|X-[A-Za-z0-9-]+)", name, re.I | re.ASCII)
                or name.lower() in seen):
            raise ValueError("Unexpected or duplicate mail header")
        message[name] = str(value)
        seen.add(name.lower())
    if "list-unsubscribe" in seen:
        target = message.get("To")
        if not target or target.defects or len(target.addresses) != 1:
            raise ValueError("A personalized opt-out requires a single To address")


# One email-safe band for all senders. Use the real mailbox, never the
# recipient, subject or form data, to select a signature.
_SERVICES = {
    "business": ("BVTech Business", "Managed IT & cybersecurity", "bvtech.org", "#2552b4"),
    "academy": ("BVTech Academy", "Learning & technical labs", "academy.bvtech.org", "#5841be"),
    "portal": ("BVTech Client Portal", "Account & service support", "portal.bvtech.org", "#12509e"),
    "mail": ("BVTech Mail", "Mailbox support", "bvtech.org", "#08667d"),
    "gaming": ("BVTech Gaming", "Arcade & player support", "arcade.bvtech.org", "#5d36a9"),
    "lumina": ("Realm of Lumina", "BVTech Gaming", "lumina.bvtech.org", "#5d36a9"),
}
_IDENTITIES = {
    "help": "jordan", "jordan": "jordan", "academybot": "academy", "academy": "academy",
    "portalbot": "portal", "portal": "portal", "mailbot": "mail", "mail": "mail",
    "gamingbot": "gaming", "gaming": "gaming", "arcade": "gaming",
    "bot": "lumina", "lumina": "lumina", "luminabot": "lumina",
}


def sender_brand(sender: str) -> str:
    local, _, domain = parseaddr(sender or "")[1].strip().casefold().partition("@")
    if domain != "bvtech.org" or not local:
        return ""
    return _IDENTITIES.get(local, "business")


def has_signature(body: str) -> bool:
    return bool(re.search(r"""data-bvtech-signature|bvtech-signature-start|jordan-polasek-signature"""
                          r"""|jordan-flip-v4|bvtech-orbit-v4\.gif|id=['"]Signature['"]|(?:^|\n)-- ?\r?\n""", body, re.I)
                or ("jordan polasek" in body[-650:].casefold()
                    and "help@bvtech.org" in body[-650:].casefold()))


_FONT = "font-family:Segoe UI,Arial,sans-serif"
_LINK = "color:#224b9c;text-decoration:none"
_TABLE = 'role="presentation" border="0" cellspacing="0" cellpadding="0"'


def _card(brand: str, site: str, rows: str) -> str:
    # Width for Word-based Outlook, fluid sizing elsewhere. The whole
    # signature must stay readable with imagery or animation disabled.
    return f"""<!--[if mso]><table {_TABLE} width="448"><tr><td><![endif]-->
<table data-bvtech-signature="{brand}-v4" {_TABLE} width="100%" style="margin-top:16px;max-width:448px;width:100%;border-collapse:collapse;{_FONT};text-align:left">
<tr><td bgcolor="#0c1230" style="padding:0;background-color:#0c1230"><a href="https://{site}/" style="text-decoration:none;color:#ffffff"><img src="{LOGO}" alt="BVTech LLC" width="448" style="display:block;border:0;width:100%;max-width:448px;height:auto;color:#ffffff;{_FONT};font-size:19px"></a></td></tr>
{rows}</table>
<!--[if mso]></td></tr></table><![endif]-->"""


def service_signature(brand: str) -> str:
    title, label, site, accent = _SERVICES[brand]
    return _card(brand, site, f"""<tr><td bgcolor="#ffffff" align="left" style="padding:15px 18px 16px;background-color:#ffffff;border:1px solid #d7dfef;border-top:0;{_FONT};font-size:14px;line-height:22px;color:#42516d">
<strong style="font-size:20px;line-height:25px;color:#101939">{title}</strong><br>{escape(label)}
<div style="padding-top:7px"><a href="https://{site}/" style="color:{accent};text-decoration:none;font-weight:bold">{site}</a> &nbsp; <a style="{_LINK}" href="mailto:help@bvtech.org">help@bvtech.org</a></div></td></tr>""")


def jordan_signature(s: dict[str, str]) -> str:
    values = {k: escape(v, quote=True) for k, v in s.items()}
    phone = s["phone"] or "(210) 538-3669 ext. 1"
    number = re.sub(r"[^+0-9]", "", re.split(r"(?:ext\.?|x)", phone, 1, flags=re.I)[0])
    if number.isdigit() and len(number) == 10:
        number = "+1" + number
    site = values["site"].removeprefix("https://").rstrip("/")
    portal = values["portal"].removeprefix("https://").rstrip("/")
    return _card("jordan", site, f"""<tr><td bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid #d7dfef;border-top:0;padding:0">
<table {_TABLE} width="100%" style="width:100%;border-collapse:collapse"><tr>
<td width="76" valign="middle" style="width:76px;padding:14px 0 12px 13px"><img src="{PHOTO}" alt="Jordan Polasek" width="76" height="76" style="display:block;width:76px;height:76px;border:0;border-radius:8px;background-color:#ffffff;color:#152449;font-size:12px"></td>
<td align="left" valign="middle" style="padding:13px 12px 12px 14px;{_FONT};font-size:14px;line-height:20px;color:#35486b"><strong style="font-size:23px;line-height:28px;color:#101939">{values["name"]}</strong><br>{values["title"]} · {values["company"]}<br><span style="font-size:13px;color:#475978">{values["tagline"]}</span></td>
</tr></table>
<table {_TABLE} width="100%"><tr><td align="left" style="padding:0 17px 12px;{_FONT};font-size:14px;line-height:23px;color:#43557c">
<a style="{_LINK};white-space:nowrap;font-weight:bold" href="tel:{number}">{escape(phone)}</a> &nbsp; <a style="{_LINK};font-weight:bold" href="mailto:{values["email"]}">{values["email"]}</a><br>
<a style="{_LINK}" href="https://{site}/">{site}</a> &nbsp;·&nbsp; <a style="{_LINK}" href="https://{portal}/">Client portal</a> &nbsp;·&nbsp; <a style="{_LINK}" href="https://www.linkedin.com/company/bvtech-llc">LinkedIn</a>
</td></tr></table></td></tr>
<tr><td bgcolor="#f1f4fd" align="left" style="padding:6px 16px;background-color:#f1f4fd;border:1px solid #d7dfef">
<table {_TABLE}><tr><td width="26" valign="middle"><img src="{MEDAL}" width="26" height="40" alt="" style="display:block;border:0"></td>
<td valign="middle" style="padding-left:10px;{_FONT};font-size:12px;line-height:17px;color:#455675"><a href="https://superops.com/msp-awards/2023" style="text-decoration:none;color:#172a55;font-size:14px;font-weight:bold">Solo MSP of the Year</a><br>SuperOps Awards · 2023</td></tr></table>
</td></tr>""")


def signature_fragment(source: str, *, hosted: bool = False) -> str:
    """Retain operator markup. Strip page chrome from the published signature."""
    part = _MARKED.search(source)
    if part:
        source = part.group(1).strip()
    elif re.search(r"<!doctype|<html\b|<body\b", source, re.I):
        body = re.search(r"<body\b[^>]*>(.*?)</body>", source, re.I | re.S)
        if not body or (hosted and not _PORTRAIT.search(body.group(1))):
            return ""
        source = body.group(1).strip()
    if hosted and not re.search(r"<(?:div|p|span|img|table)\b", source, re.I):
        return ""
    if sha256(source.encode()).hexdigest() in {_LEGACY_JORDAN, _PREVIOUS_JORDAN}:
        return ""
    return _PORTRAIT.sub(lambda m: m[1] + '"' + PHOTO + '"', source)


def render_html(text: str, signature: str) -> str:
    """Preserve the plain message, with its compliance block last in HTML."""
    body, line, footer = text.rpartition("\n\n—\n")
    if not line:
        body, footer = text, ""
    if footer and 'data-bvtech-signature="jordan-v4"' in signature:
        # The plain alternative retains its sign-off and the original compliance text.
        for ending in ("\n\n— Jordan Polasek, BVTech LLC", "\n\n— Jordan, BVTech LLC",
                       "\nJordan Polasek"):
            if body.endswith(ending):
                body = body[:-len(ending)]
                break
    main = ('<div style="font-family:Segoe UI,Calibri,Arial,sans-serif;'
            'font-size:15px;color:#222222;line-height:1.5">'
            + escape(body).replace("\n", "<br>") + "</div>")
    if footer:
        safe = _UNSUB.sub(lambda m: '<a style="color:#164aa2" href="' + m[0]
                          + '">Unsubscribe</a>', escape(footer))
        safe = safe.replace("Unsubscribe instantly: <a ", "<a ")
        footer = ('<div style="font:13px/20px Segoe UI,Arial,sans-serif;color:#485666;'
                  'margin-top:18px;padding-top:10px;border-top:1px solid #c9d4df">'
                  + safe.replace("\n", "<br>") + "</div>")
    return main + signature + footer


def _inline_images(html: str) -> tuple[str, list[tuple]]:
    """Embed only original, pinned assets. Preserve HTTPS for each missing file."""
    assets = [(_PORTRAIT, _GIF, _DIGEST, "gif")]
    if 'data-bvtech-signature=' in html:
        assets.append((_COMPANY_LOGO, _LOGO_FILE, _LOGO_DIGEST, "gif"))
    if 'data-bvtech-signature="jordan-v4"' in html:
        assets.append((_AWARD, _MEDAL_FILE, _MEDAL_DIGEST, "png"))
    images = []
    for pattern, path, digest, subtype in assets:
        if not pattern.search(html):
            continue
        try:
            data = path.read_bytes()
        except OSError:
            continue
        if sha256(data).hexdigest() != digest:
            continue
        cid = make_msgid(domain="bvtech.org")
        html = pattern.sub(lambda m: m[1] + '"cid:' + cid[1:-1] + '"', html)
        images.append((data, cid, subtype, path.name))
    return html, images


def graph_inline(html: str) -> tuple[str, list[dict]]:
    html, images = _inline_images(html)
    return html, [{
        "@odata.type": "#microsoft.graph.fileAttachment",
        "contentType": "image/" + subtype, "name": name, "isInline": True,
        "contentId": cid[1:-1], "contentBytes": b64encode(data).decode("ascii"),
    } for data, cid, subtype, name in images]


def add_html_alternative(message: EmailMessage, html: str) -> None:
    html, images = _inline_images(html)
    message.add_alternative(html, subtype="html", charset="utf-8", cte="base64")
    for data, cid, subtype, name in images:
        message.get_payload()[-1].add_related(
            data, maintype="image", subtype=subtype, disposition="inline",
            cid=cid, filename=name,
        )
