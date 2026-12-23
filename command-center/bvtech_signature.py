"""Shared Graph sign-off for Command Center. No file downloads or message sends."""
from email.utils import parseaddr
from functools import lru_cache
from html import escape
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import re

_ORBIT = "https://bvtech.org/assets/img/signatures/bvtech-orbit-v4.gif"
_LEGACY = re.compile(r'<p data-bvtech-legacy="1">.*?</p>', re.S)
_HEADER = {"name": "X-BVTech-Signature", "value": "bvtech-v2"}
_SERVICES = {
    "business": ("BVTech Business", "bvtech.org"),
    "portal": ("BVTech Client Portal", "portal.bvtech.org"),
    "academy": ("BVTech Academy", "academy.bvtech.org"),
    "gaming": ("BVTech Gaming", "arcade.bvtech.org"),
    "lumina": ("Realm of Lumina", "lumina.bvtech.org"),
    "mail": ("BVTech Mail", "bvtech.org"),
}


@lru_cache(maxsize=1)
def _renderer():
    # The portable Command Center folder and EXE can run without OpsPilot.
    path = Path(__file__).resolve().parents[1] / "opspilot/app/services/mail_signature.py"
    if not path.is_file():
        return None
    spec = spec_from_file_location("pulse_mail_signature", path)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def sender_profile(cfg):
    return {key: cfg.get(key) for key in ("sender_name", "sender_phone", "sender_title")}


def _portable_brand(local):
    if local in ("help", "jordan"):
        return "jordan"
    if local == "bot":
        return "lumina"
    local = local[:-3] if local.endswith("bot") else local
    return "gaming" if local == "arcade" else local if local in _SERVICES else "business"


def _hosted(brand, name, title, phone, address, site):
    # HTTPS version for a standalone installation or a different staff member.
    portrait = ('<img src="https://bvtech.org/assets/img/signatures/jordan-flip-v4.gif" '
                'width="62" height="62" alt="Jordan Polasek"><br>') if brand == "jordan" else ""
    return (
        f'<table role="presentation" data-bvtech-signature="{brand}-v4" width="100%" '
        'cellpadding="0" cellspacing="0" style="max-width:448px;margin-top:16px;border-collapse:collapse">'
        f'<tr><td bgcolor="#0c1230"><a href="https://{site}/"><img src="{_ORBIT}" width="448" '
        'style="display:block;width:100%;max-width:448px;height:auto;border:0" alt="BVTech LLC"></a></td></tr>'
        '<tr><td bgcolor="#ffffff" style="padding:14px;color:#101939;border:1px solid #d7dfef;'
        'font:14px/21px Segoe UI,Arial,sans-serif">'
        f'{portrait}<strong style="font-size:20px">{escape(name)}</strong><br>'
        + (escape(title) + '<br>' if title else '')
        + (escape(phone) + '<br>' if phone else '')
        + f'<a href="https://{site}/">{site}</a> &nbsp; '
        f'<a href="mailto:{escape(address)}">{escape(address)}</a></td></tr></table>'
    )


def sign_message(message, sender, profile, *, reply=False):
    """Only alter the Graph body, approved inline assets and signature header."""
    address = parseaddr(sender)[1]
    local, _, domain = address.casefold().partition("@")
    if not local or domain != "bvtech.org":
        return
    renderer = _renderer()
    brand = renderer.sender_brand(sender) if renderer else _portable_brand(local)
    content = message["body"]
    body = content["content"]
    html = content["contentType"] == "HTML"
    slot = html and _LEGACY.search(body)
    existing = renderer.has_signature(body) if renderer else re.search(
        r"""data-bvtech-signature|bvtech-signature-start|id=['"]Signature['"]|(?:^|\n)-- ?\r?\n|bvtech-orbit-v4\.gif""",
        body, re.I)
    if slot or not existing:
        name = (profile.get("sender_name") or "Jordan Polasek").strip()
        title = profile.get("sender_title") or "Founder & Managing Partner"
        phone = profile.get("sender_phone") or "(210) 538-3669 ext. 1"
        site = "bvtech.org"
        custom = name.casefold() != "jordan polasek" and brand in ("jordan", "business") and not local.endswith("bot")
        if custom:
            brand = "business"
        elif brand != "jordan":
            name, site = _SERVICES[brand]
            title, phone, address = "", "", "help@bvtech.org"
        if not html:
            lines = [name, title, phone, address, site]
            content["content"] = body + "\n\n-- \n" + "\n".join(item for item in lines if item)
        else:
            if not renderer or custom:
                card = _hosted(brand, name, title, phone, address, site)
            elif brand == "jordan":
                card = renderer.jordan_signature(dict(name=name, title=title, phone=phone, email=address,
                    company="BVTech LLC", tagline="Managed IT & Cybersecurity for Texas businesses",
                    site=site, portal="portal.bvtech.org"))
            else:
                card = renderer.service_signature(brand)
            if slot:
                start, end = slot.span()
            else:
                close = re.search(r"</body\s*>", body, re.I)
                start = end = close.start() if close else len(body)
            # Preserve native reply threading with a body-only signature and HTTPS art.
            if renderer and not reply:
                card, images = renderer.graph_inline(card)
                if images:
                    message.setdefault("attachments", []).extend(images)
            content["content"] = body[:start] + card + body[end:]
    headers = message.setdefault("internetMessageHeaders", [])
    if not any(h["name"].casefold() == "x-bvtech-signature" for h in headers):
        headers.append(dict(_HEADER))
