"""BVTech outbound signature and email alternatives. No network I/O."""
from __future__ import annotations

from email.message import EmailMessage
from email.policy import EmailPolicy
from email.utils import make_msgid
from hashlib import sha256
from html import escape
from pathlib import Path
import re

PHOTO = "https://bvtech.org/assets/img/jordan-polasek-signature.gif"
_GIF = Path(__file__).with_name("jordan-polasek-signature.gif")
_DIGEST = "444cef23e5f8c6668967a78048d476c7c962932f6e96f09e6dc8532927165f91"
LOGO = "https://bvtech.org/assets/img/logo.png"
_LOGO_FILE = Path(__file__).with_name("bvtech-logo-dark-sm-60px.png")
_LOGO_DIGEST = "ab31d5c8a1b8be3a567aa7c27b6f37efa02b96dd04f74c4c3b238284c91b8122"
# Match only the original first-party portrait, never a URL from message text.
_PORTRAIT = re.compile(
    r"""(<img\b[^>]*?\ssrc\s*=\s*)(["'])https://(?:www\.)?bvtech\.org/assets/img/"""
    r"""(?:signatures/jordan\.jpg|jordan-polasek-signature\.gif)(?:\?[^"'<>]*)?\2""",
    re.I,
)
_COMPANY_LOGO = re.compile(
    r"""(<img\b[^>]*?\ssrc\s*=\s*)(["'])https://bvtech\.org/assets/img/logo\.png\2""", re.I
)
# Match today's unedited, first-party v2 vault copy only. An operator edit
# continues to take precedence over the built-in founder design.
_LEGACY_JORDAN = "b2e9cb79bac0ac5e6b2bf8642510358c0bb13637a326fb5cf309f34856c7bb61"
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


def jordan_signature(s: dict[str, str]) -> str:
    """The hosted and embedded Jordan card share this email-safe markup."""
    values = {k: escape(v, quote=True) for k, v in s.items()}
    phone = s["phone"] or "(210) 538-3669 ext. 1"
    number = re.sub(r"[^+0-9]", "", re.split(r"(?:ext\.?|x)", phone, 1, flags=re.I)[0])
    if number.isdigit() and len(number) == 10:
        number = "+1" + number
    site = values["site"].removeprefix("https://").rstrip("/")
    portal = values["portal"].removeprefix("https://").rstrip("/")
    return f"""<table data-bvtech-signature="jordan-v3" role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:16px;width:100%;max-width:440px;border-collapse:collapse;font-family:Segoe UI,Arial,sans-serif">
<tr><td bgcolor="#0e2443" style="background-color:#0e2443;border-top:3px solid #41d2ee;padding:0">
<table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="width:100%;border-collapse:collapse"><tr>
<td width="72" valign="middle" style="vertical-align:middle;width:72px;background-color:#0e2443;padding:13px 0 13px 14px"><img src="{PHOTO}" alt="Jordan Polasek" width="72" height="72" style="display:block;border:0;width:72px;height:72px;color:#ffffff;font-size:12px"></td>
<td bgcolor="#0e2443" valign="middle" style="vertical-align:middle;background-color:#0e2443;padding:12px 12px 12px 14px;font-family:Segoe UI,Arial,sans-serif;font-size:13px;line-height:19px;color:#d7e5f7"><strong style="font-size:21px;line-height:25px;color:#ffffff">{values["name"]}</strong><br>{values["title"]} · {values["company"]}<br><span style="color:#89e8fa">{values["tagline"]}</span></td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" style="background-color:#ffffff;padding:13px 13px 12px;border:1px solid #ccdae7;border-top:0;font-family:Segoe UI,Arial,sans-serif;font-size:14px;line-height:22px;color:#162c46">
<a href="https://{site}/" style="text-decoration:none;color:#102648"><img src="{LOGO}" alt="BVTech LLC" width="158" height="22" style="display:block;border:0;width:158px;height:22px"></a>
<div style="padding-top:8px"><a style="color:#144e83;text-decoration:underline;white-space:nowrap" href="tel:{number}">{escape(phone)}</a>&nbsp; &nbsp;<a style="color:#144e83;text-decoration:underline;white-space:nowrap" href="mailto:{values["email"]}">{values["email"]}</a></div>
<div style="font-size:13px;line-height:21px"><a style="color:#144e83;text-decoration:underline" href="https://{site}/">{site}</a>&nbsp; · &nbsp;<a style="color:#144e83;text-decoration:underline" href="https://{portal}/">Client portal</a>&nbsp; · &nbsp;<a style="color:#144e83;text-decoration:underline" href="https://www.linkedin.com/company/bvtech-llc">LinkedIn</a></div>
<div style="margin-top:8px;padding-top:7px;border-top:1px solid #d9e3ec;color:#4b6076;font-size:12px;line-height:17px">SuperOps Solo MSP of the Year · 2023</div>
</td></tr></table>"""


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
    if sha256(source.encode()).hexdigest() == _LEGACY_JORDAN:
        return ""
    return _PORTRAIT.sub(lambda m: m[1] + '"' + PHOTO + '"', source)


def render_html(text: str, signature: str) -> str:
    """Preserve the plain message, with its compliance block last in HTML."""
    body, line, footer = text.rpartition("\n\n—\n")
    if not line:
        body, footer = text, ""
    if footer and 'data-bvtech-signature="jordan-v3"' in signature:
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


def add_html_alternative(message: EmailMessage, html: str) -> None:
    """Embed only original, pinned assets. Preserve HTTPS for each missing file."""
    assets = [(_PORTRAIT, _GIF, _DIGEST, "gif")]
    if 'data-bvtech-signature="jordan-v3"' in html:
        assets.append((_COMPANY_LOGO, _LOGO_FILE, _LOGO_DIGEST, "png"))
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
    message.add_alternative(html, subtype="html", charset="utf-8", cte="base64")
    for data, cid, subtype, name in images:
        message.get_payload()[-1].add_related(
            data, maintype="image", subtype=subtype, disposition="inline",
            cid=cid, filename=name,
        )
