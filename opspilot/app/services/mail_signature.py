"""BVTech outbound signature and email alternatives. No network I/O."""
from __future__ import annotations

from email.message import EmailMessage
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
_UNSUB = re.compile(r"https://(?:portal\.)?bvtech\.org/unsubscribe\?e=[A-Za-z0-9_.~%=-]+(?=\s|$)")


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
    message.add_alternative(html, subtype="html")
    if image is not None:
        message.get_payload()[-1].add_related(
            image, maintype="image", subtype="gif", disposition="inline",
            cid=cid, filename=_GIF.name,
        )
