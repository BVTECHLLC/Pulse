"""Outbound email.

If SMTP is configured (SMTP_HOST set), messages are sent via smtplib. If not,
they are logged to stdout and the call returns False — so every environment runs
without crashing, and a real mail server can be dropped in later via env vars.
send() never raises; delivery failures are swallowed and logged.
"""
from __future__ import annotations

import re
import smtplib
from email.message import EmailMessage

from ..core.config import get_settings

SIGNATURE_HEADER = "X-BVTech-Signature"
SIGNATURE_VERSION = "bvtech-v2"
# Keep the action lines from the existing account, invoice, report and
# classroom templates clickable. Never turn credentials, query strings or
# arbitrary links in submitted text into navigation or signature fields.
_PORTAL_ACTION = re.compile(
    r"(?<=>)(Sign in:  |Review in the dashboard: |Save it here: |Full interactive report: |  )"
    r"(https://portal\.bvtech\.org(?:/(?:portal(?:#client-start)?|academy|dashboard|invoice/[0-9]+|report/[0-9]+)?)?|https://bvtech\.org/review/)"
    r"(?=<br>|</div>)"
)


def signed_headers(headers: dict | None = None) -> dict:
    """Tell Exchange this message already has its intended sign-off."""
    return {**(headers or {}), SIGNATURE_HEADER: SIGNATURE_VERSION}


def graph_signature_headers() -> list[dict]:
    return [{"name": SIGNATURE_HEADER, "value": SIGNATURE_VERSION}]


def _from_addr(s) -> str:
    return s.SMTP_FROM or s.SUPPORT_EMAIL


def service_html(sender: str, text: str, service: str | None = None) -> str | None:
    """Render transactional mail without assigning an employee's identity to a bot."""
    from .mail_signature import has_signature, render_html, sender_brand, service_signature
    identity = sender_brand(sender)
    if not identity or (not service and has_signature(text)):
        return None
    brand = service or ("business" if identity == "jordan" else identity)
    # Preserve original sign-offs in the plain part. Remove only exact endings
    # from these first-party templates in the HTML part, never customer text.
    if service == "portal":
        closing = "\n\n— BVTech Client Portal"
        text = text.removesuffix(closing + "\nhttps://portal.bvtech.org")
        text = text.removesuffix(closing + "\nhttps://portal.bvtech.org/").removesuffix(closing)
    elif service == "academy":
        text = text.removesuffix("\n\n— Pulse Cyber Academy")
    elif service == "lumina":
        text = text.removesuffix("\n\nBVTech Gaming · Realm of Lumina\nlumina.bvtech.org")
    html = render_html(text, service_signature(brand))
    return _PORTAL_ACTION.sub(r'\1<a href="\2" style="color:#284caa;text-decoration:underline">\2</a>', html)


def send(to: str, subject: str, body: str, attachments: list[tuple] | None = None,
         headers: dict | None = None, *, html_body: str | None = None,
         service: str | None = None) -> bool:
    """Send plain text with optional HTML and attachments. Each attachment is a
    (filename, content_str_or_bytes, mimetype) tuple, e.g.
    ('report.csv', csv_text, 'text/csv'). ``headers`` adds extra RFC 5322 headers
    (e.g. List-Unsubscribe). Returns True if handed to SMTP."""
    s = get_settings()
    if not s.email_enabled:
        extra = f" attachments={[a[0] for a in attachments]}" if attachments else ""
        print(f"[email:disabled] to={to} subject={subject!r}{extra} "
              f"(set SMTP_HOST to enable real delivery)")
        return False
    try:
        msg = EmailMessage()
        msg["From"] = _from_addr(s)
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(body, cte="base64" if headers else None)
        # Campaigns supply their own HTML, including deliberate Exchange-only
        # and custom configurations. Do not append a second card to them.
        if html_body is None:
            html_body = service_html(_from_addr(s), body, service)
        if html_body:
            from .mail_signature import add_html_alternative, sender_brand
            if sender_brand(_from_addr(s)) and 'data-bvtech-signature="' in html_body:
                headers = signed_headers(headers)
            add_html_alternative(msg, html_body)
        if headers:
            from .mail_signature import WIRE_POLICY, add_delivery_headers
            add_delivery_headers(msg, headers)
            msg.policy = WIRE_POLICY
        for fname, content, mimetype in (attachments or []):
            data = content.encode() if isinstance(content, str) else content
            maintype, _, subtype = (mimetype or "application/octet-stream").partition("/")
            msg.add_attachment(data, maintype=maintype, subtype=subtype or "octet-stream",
                               filename=fname)
        with smtplib.SMTP(s.SMTP_HOST, s.SMTP_PORT, timeout=20) as smtp:
            if s.SMTP_STARTTLS:
                smtp.starttls()
            if s.SMTP_USER:
                smtp.login(s.SMTP_USER, s.SMTP_PASSWORD or "")
            smtp.send_message(msg)
        print(f"[email:sent] to={to} subject={subject!r}")
        return True
    except Exception as exc:  # never let email break a request flow
        print(f"[email:error] to={to} subject={subject!r} err={exc}")
        return False


# --------------------------------------------------------------------------- #
# Composed messages
# --------------------------------------------------------------------------- #
def send_invite(to: str, full_name: str | None, temp_password: str, role: str) -> bool:
    s = get_settings()
    name = full_name or to
    body = (
        f"Hi {name},\n\n"
        f"An account has been created for you on BVTech OpsPilot ({role}).\n\n"
        f"Sign in:  {s.PUBLIC_BASE_URL}\n"
        f"Email:    {to}\n"
        f"Temp password: {temp_password}\n\n"
        "Please sign in and change your password right away, then enable MFA.\n\n"
        "— BVTech Client Portal"
    )
    return send(to, "Your BVTech OpsPilot account", body, service="portal")


def send_signup_confirmation(to: str, name: str, *, sender=None) -> bool:
    s = get_settings()
    # A public form must not relay arbitrary names or links to the recipient.
    body = (
        "Hello,\n\n"
        "Thanks for requesting access to BVTech OpsPilot. Our team will review "
        "your request and reach out shortly.\n\n"
        f"Questions? Reply to this email or contact {s.SUPPORT_EMAIL}.\n\n"
        "— BVTech Client Portal\n"
        f"{s.PUBLIC_BASE_URL}"
    )
    return (sender or send)(to, "We received your BVTech OpsPilot request", body, service="portal")


def send_signup_notice(name: str, email: str, company: str | None, message: str | None,
                       *, sender=None) -> bool:
    s = get_settings()
    body = (
        "New OpsPilot access request:\n\n"
        f"Name:    {name}\n"
        f"Email:   {email}\n"
        f"Company: {company or '-'}\n"
        f"Message: {message or '-'}\n\n"
        f"Review in the dashboard: {s.PUBLIC_BASE_URL}/dashboard"
    )
    return (sender or send)(s.SUPPORT_EMAIL, "New OpsPilot access request", body, service="portal")
