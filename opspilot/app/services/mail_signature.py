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
# Match only the original first-party portrait, never a URL from message text.
_PORTRAIT = re.compile(
    r"""(<img\b[^>]*?\ssrc\s*=\s*)(["'])https://(?:www\.)?bvtech\.org/assets/img/"""
    r"""(?:signatures/jordan\.jpg|jordan-polasek-signature\.gif)(?:\?[^"'<>]*)?\2""",
    re.I,
)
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
    return _PORTRAIT.sub(lambda m: m[1] + '"' + PHOTO + '"', source)


def render_html(text: str, signature: str) -> str:
    """Preserve the plain message, with its compliance block last in HTML."""
    body, line, footer = text.rpartition("\n\n—\n")
    if not line:
        body, footer = text, ""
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
    """Attach one known portrait inline. Preserve the HTTPS image if unavailable."""
    image = None
    if _PORTRAIT.search(html):
        try:
            data = _GIF.read_bytes()
        except OSError:
            data = b""
        if sha256(data).hexdigest() == _DIGEST:
            image = data
            cid = make_msgid(domain="bvtech.org")
            html = _PORTRAIT.sub(lambda m: m[1] + '"cid:' + cid[1:-1] + '"', html)
    message.add_alternative(html, subtype="html", charset="utf-8", cte="base64")
    if image is not None:
        message.get_payload()[-1].add_related(
            image, maintype="image", subtype="gif", disposition="inline",
            cid=cid, filename=_GIF.name,
        )
