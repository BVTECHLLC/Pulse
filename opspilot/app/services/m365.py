"""Microsoft 365 (Graph) integration — read-only, app-only, multi-tenant.

The MSP registers ONE Entra app (M365_CLIENT_ID / M365_CLIENT_SECRET in env);
each customer tenant grants admin consent to read-only Graph scopes. For a given
connection we fetch an app-only token for that tenant and pull:
  * subscribedSkus  -> auto-populate licenses (feeds the billing rollup)
  * secureScore     -> store on the connection
  * riskyUsers      -> raise alerts (which automation rules can act on)

`sync_connection(db, conn, graph)` takes any object implementing the three
get_* methods, so it's fully testable with a fake Graph client (no network/creds).
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from urllib import parse, request

from sqlalchemy.orm import Session

from ..core.config import get_settings
from ..models import (
    Alert, AlertSeverity, AlertStatus, License, M365Connection,
)
from . import crypto


class GraphError(Exception):
    pass


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _gen_password(length: int = 16) -> str:
    """Generate a strong temporary password that satisfies Entra ID complexity."""
    import secrets
    import string
    symbols = "!@#$%^&*-_"
    alphabet = string.ascii_letters + string.digits + symbols
    while True:
        pw = "".join(secrets.choice(alphabet) for _ in range(length))
        if (any(c.islower() for c in pw) and any(c.isupper() for c in pw)
                and any(c.isdigit() for c in pw) and any(c in symbols for c in pw)):
            return pw


def _addr(recipient: dict) -> dict:
    ea = (recipient or {}).get("emailAddress") or {}
    return {"name": ea.get("name"), "address": ea.get("address")}


def _msg_summary(m: dict) -> dict:
    return {
        "id": m.get("id"),
        "subject": m.get("subject") or "(no subject)",
        "from": _addr(m.get("from") or {}),
        "to": [_addr(r) for r in m.get("toRecipients", [])],
        "received": m.get("receivedDateTime"),
        "is_read": m.get("isRead"),
        "has_attachments": m.get("hasAttachments"),
        "preview": m.get("bodyPreview"),
        "web_link": m.get("webLink"),
    }


def _participants(m: dict) -> set[str]:
    """Every address a message touches: sender + to + cc, lowercased. Used to
    enforce a guest's allow-list in code (defense-in-depth on top of $search)."""
    out: set[str] = set()
    f = ((m.get("from") or {}).get("emailAddress") or {}).get("address")
    if f:
        out.add(f.lower())
    for key in ("toRecipients", "ccRecipients"):
        for r in m.get(key) or []:
            a = (r.get("emailAddress") or {}).get("address")
            if a:
                out.add(a.lower())
    return out


# --------------------------------------------------------------------------- #
# Real Graph client (stdlib HTTP; no extra runtime deps)
# --------------------------------------------------------------------------- #
class GraphClient:
    def __init__(self, tenant_id: str, client_id: str | None = None,
                 client_secret: str | None = None):
        self.s = get_settings()
        # Credentials may come from the platform/connection config (entered via the
        # Settings UI, stored encrypted) or fall back to server env. Either path
        # works — but we need a usable pair before making any call.
        self.client_id = client_id or self.s.M365_CLIENT_ID
        self.client_secret = client_secret or self.s.M365_CLIENT_SECRET
        if not (self.client_id and self.client_secret):
            raise GraphError("Microsoft 365 is not configured (provide client_id/secret in Settings or set M365_CLIENT_ID / M365_CLIENT_SECRET)")
        self.tenant_id = tenant_id
        self.last_token: str | None = None
        self.last_expiry: datetime | None = None

    def _token(self) -> str:
        if self.last_token and self.last_expiry and self.last_expiry > _utcnow() + timedelta(seconds=60):
            return self.last_token
        url = f"{self.s.M365_LOGIN_BASE}/{self.tenant_id}/oauth2/v2.0/token"
        body = parse.urlencode({
            "client_id": self.client_id,
            "client_secret": self.client_secret,
            "scope": "https://graph.microsoft.com/.default",
            "grant_type": "client_credentials",
        }).encode()
        try:
            with request.urlopen(request.Request(url, data=body), timeout=30) as r:
                tok = json.loads(r.read().decode())
        except Exception as e:  # noqa: BLE001
            raise GraphError(f"token request failed: {e}")
        self.last_token = tok["access_token"]
        self.last_expiry = _utcnow() + timedelta(seconds=int(tok.get("expires_in", 3600)))
        return self.last_token

    def _get(self, path: str) -> dict:
        url = f"{self.s.M365_GRAPH_BASE}{path}"
        req = request.Request(url, headers={"Authorization": f"Bearer {self._token()}"})
        try:
            with request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode())
        except Exception as e:  # noqa: BLE001
            raise GraphError(f"graph GET {path} failed: {e}")

    def _post(self, path: str, payload: dict) -> dict | None:
        url = f"{self.s.M365_GRAPH_BASE}{path}"
        data = json.dumps(payload).encode()
        req = request.Request(url, data=data, method="POST", headers={
            "Authorization": f"Bearer {self._token()}",
            "Content-Type": "application/json",
        })
        try:
            with request.urlopen(req, timeout=30) as r:
                raw = r.read().decode()
                return json.loads(raw) if raw.strip() else None
        except Exception as e:  # noqa: BLE001
            raise GraphError(f"graph POST {path} failed: {e}")

    def _patch(self, path: str, payload: dict) -> None:
        url = f"{self.s.M365_GRAPH_BASE}{path}"
        data = json.dumps(payload).encode()
        req = request.Request(url, data=data, method="PATCH", headers={
            "Authorization": f"Bearer {self._token()}",
            "Content-Type": "application/json",
        })
        try:
            with request.urlopen(req, timeout=30) as r:
                r.read()
        except Exception as e:  # noqa: BLE001
            raise GraphError(f"graph PATCH {path} failed: {e}")

    def ping(self) -> bool:
        """Cheap liveness check — proves the app credentials still mint a token."""
        self._token()
        return True

    # --- Tenant WRITE actions (require admin-consented write scopes on the app:
    #     User.ReadWrite.All, User.ManageIdentities.All, Directory.ReadWrite.All).
    #     Every one is invoked only by staff through an audited route. ------------
    def list_users(self, limit: int = 100, search: str | None = None) -> list[dict]:
        sel = "id,displayName,userPrincipalName,accountEnabled,assignedLicenses"
        path = f"/users?$select={sel}&$top={max(1, min(limit, 999))}"
        if search:
            # startswith filter on display name or UPN
            q = search.replace("'", "")
            path = (f"/users?$select={sel}&$top=50&$filter="
                    f"startswith(displayName,'{q}') or startswith(userPrincipalName,'{q}')")
        data = self._get(path)
        out = []
        for u in data.get("value", []):
            out.append({
                "id": u.get("id"), "name": u.get("displayName"),
                "upn": u.get("userPrincipalName"), "enabled": u.get("accountEnabled"),
                "license_count": len(u.get("assignedLicenses") or []),
            })
        return out

    def set_account_enabled(self, user_id: str, enabled: bool) -> None:
        """Block (enabled=False) or unblock (True) a user's sign-in."""
        self._patch(f"/users/{user_id}", {"accountEnabled": bool(enabled)})

    def reset_password(self, user_id: str, new_password: str | None = None,
                       force_change: bool = True) -> str:
        """Set a new password and return it (shown once). Caller must handle it
        securely — it is never persisted."""
        pw = new_password or _gen_password()
        self._patch(f"/users/{user_id}", {
            "passwordProfile": {
                "password": pw,
                "forceChangePasswordNextSignIn": bool(force_change),
            }
        })
        return pw

    def revoke_sessions(self, user_id: str) -> None:
        """Invalidate all of a user's refresh tokens — forces re-sign-in
        everywhere (use after a compromise or password reset)."""
        self._post(f"/users/{user_id}/revokeSignInSessions", {})

    def change_licenses(self, user_id: str, add_sku_ids: list[str] | None = None,
                        remove_sku_ids: list[str] | None = None) -> None:
        self._post(f"/users/{user_id}/assignLicense", {
            "addLicenses": [{"skuId": s, "disabledPlans": []} for s in (add_sku_ids or [])],
            "removeLicenses": list(remove_sku_ids or []),
        })

    def get_subscribed_skus(self) -> list[dict]:
        data = self._get("/subscribedSkus")
        out = []
        for s in data.get("value", []):
            out.append({
                "sku": s.get("skuPartNumber", "unknown"),
                "enabled": (s.get("prepaidUnits") or {}).get("enabled"),
                "consumed": s.get("consumedUnits"),
            })
        return out

    def get_secure_score(self) -> dict | None:
        data = self._get("/security/secureScores?$top=1")
        vals = data.get("value", [])
        if not vals:
            return None
        return {"current": int(vals[0].get("currentScore", 0)), "max": int(vals[0].get("maxScore", 0))}

    def get_risky_signins(self) -> list[dict]:
        data = self._get("/identityProtection/riskyUsers?$top=50")
        out = []
        for u in data.get("value", []):
            out.append({"upn": u.get("userPrincipalName", "unknown"),
                        "risk_level": (u.get("riskLevel") or "low").lower()})
        return out

    # ----------------------------------------------------------------------- #
    # Mailbox (app-only Mail.Read / Mail.Send on the registered Graph app).
    # `mailbox` is a UPN / SMTP address; the app must have admin-consented
    # application Mail permissions in the target tenant.
    # ----------------------------------------------------------------------- #
    def list_mail_folders(self, mailbox: str) -> list[dict]:
        mb = parse.quote(mailbox)
        data = self._get(f"/users/{mb}/mailFolders?$top=50"
                         "&$select=id,displayName,unreadItemCount,totalItemCount")
        return [{"id": f.get("id"), "name": f.get("displayName"),
                 "unread": f.get("unreadItemCount"), "total": f.get("totalItemCount")}
                for f in data.get("value", [])]

    def list_messages(self, mailbox: str, folder: str = "inbox", top: int = 25,
                      skip: int = 0, search: str | None = None) -> list[dict]:
        mb = parse.quote(mailbox)
        fld = parse.quote(folder)
        select = "id,subject,from,toRecipients,receivedDateTime,isRead,hasAttachments,bodyPreview,webLink"
        if search:
            # $search can't be combined with $orderby/$skip per Graph rules.
            q = (f"/users/{mb}/messages?$search=%22{parse.quote(search)}%22"
                 f"&$top={int(top)}&$select={select}")
        else:
            q = (f"/users/{mb}/mailFolders/{fld}/messages?$top={int(top)}&$skip={int(skip)}"
                 f"&$orderby=receivedDateTime%20desc&$select={select}")
        data = self._get(q)
        return [_msg_summary(m) for m in data.get("value", [])]

    def get_message(self, mailbox: str, message_id: str) -> dict:
        mb = parse.quote(mailbox)
        mid = parse.quote(message_id, safe="")
        m = self._get(f"/users/{mb}/messages/{mid}"
                      "?$select=id,subject,from,toRecipients,ccRecipients,"
                      "receivedDateTime,isRead,hasAttachments,body,webLink")
        out = _msg_summary(m)
        body = m.get("body") or {}
        out["body_content"] = body.get("content")
        out["body_type"] = body.get("contentType")  # html|text
        out["cc"] = [_addr(r) for r in m.get("ccRecipients", [])]
        return out

    # ----------------------------------------------------------------------- #
    # Allow-list-scoped reads for GUEST (external helper) accounts. These NEVER
    # return a message that doesn't involve an allow-listed address, enforced in
    # two independent layers: (1) a Graph `participants:` $search that only asks
    # for matching mail, and (2) a hard in-code intersection check on every row.
    # The `allowed` set comes from the server-side GuestScope, never the request.
    # ----------------------------------------------------------------------- #
    def list_scoped_messages(self, mailbox: str, allowed: set[str], top: int = 40) -> list[dict]:
        allowed = {a.lower() for a in (allowed or set()) if a}
        if not allowed:
            return []
        mb = parse.quote(mailbox)
        select = ("id,subject,from,toRecipients,ccRecipients,receivedDateTime,"
                  "isRead,hasAttachments,bodyPreview,webLink")
        # KQL across ALL folders (so sent mail counts too). participants: matches
        # from/to/cc. Cap the OR-set so the query stays well under Graph limits.
        terms = " OR ".join(f'participants:{a}' for a in sorted(allowed)[:40])
        q = (f"/users/{mb}/messages?$search={parse.quote(terms)}"
             f"&$top={int(top)}&$select={select}")
        data = self._get(q)
        out = []
        for m in data.get("value", []):
            if _participants(m) & allowed:          # defense-in-depth: never leak
                s = _msg_summary(m)
                s["cc"] = [_addr(r) for r in m.get("ccRecipients", [])]
                out.append(s)
        out.sort(key=lambda s: s.get("received") or "", reverse=True)
        return out

    def get_message_if_allowed(self, mailbox: str, message_id: str,
                               allowed: set[str], include_body: bool = True) -> dict | None:
        """Full message, but ONLY if it involves an allow-listed address; else
        None (the route turns that into a 404, so a guest can't even confirm an
        out-of-scope message id exists)."""
        allowed = {a.lower() for a in (allowed or set()) if a}
        if not allowed:
            return None
        mb = parse.quote(mailbox)
        mid = parse.quote(message_id, safe="")
        sel = ("id,subject,from,toRecipients,ccRecipients,receivedDateTime,"
               "isRead,hasAttachments,webLink" + (",body" if include_body else ""))
        m = self._get(f"/users/{mb}/messages/{mid}?$select={sel}")
        if not (_participants(m) & allowed):
            return None
        out = _msg_summary(m)
        if include_body:
            body = m.get("body") or {}
            out["body_content"] = body.get("content")
            out["body_type"] = body.get("contentType")
        out["cc"] = [_addr(r) for r in m.get("ccRecipients", [])]
        return out

    def send_mail(self, mailbox: str, to: list[str], subject: str, body: str,
                  html: bool = False, cc: list[str] | None = None,
                  headers: dict | None = None, *,
                  plain_body: str | None = None, service: str | None = None) -> None:
        mb = parse.quote(mailbox)
        # Only explicit transactional senders opt in here. In particular, the
        # plain civic mailbox has a no-HTML, no-attachment delivery contract.
        if service and not html:
            from .email import service_html
            rendered = service_html(mailbox, body, service)
            if rendered:
                plain_body, body, html = body, rendered, True
        # When custom internet headers are required (e.g. List-Unsubscribe for
        # one-click opt-out), the normal JSON sendMail can't carry them — Graph's
        # internetMessageHeaders only accepts 'X-'-prefixed names. So we build a
        # full RFC 5322 MIME message (which owns every header) and send THAT via
        # Graph's MIME sendMail (base64 body, Content-Type: text/plain).
        # The MIME branch also carries the plain alternative and inline portrait.
        if headers or (html and plain_body is not None):
            raw_b64 = self._build_mime(mailbox, to, subject, body, html, cc, headers or {},
                                       plain_body=plain_body)
            self._post_mime(f"/users/{mb}/sendMail", raw_b64)
            return
        # Rich mailbox drafts have no caller-supplied plain alternative.
        # Keep the original Graph JSON path, embedding the same inline art.
        from .mail_signature import graph_inline, has_signature, sender_brand
        signed = sender_brand(mailbox) and has_signature(body)
        attachments = []
        if html and signed:
            body, attachments = graph_inline(body)
        msg = {
            "message": {
                "subject": subject,
                "body": {"contentType": "HTML" if html else "Text", "content": body},
                "toRecipients": [{"emailAddress": {"address": a}} for a in to if a],
                "ccRecipients": [{"emailAddress": {"address": a}} for a in (cc or []) if a],
            },
            "saveToSentItems": True,
        }
        if attachments:
            msg["message"]["attachments"] = attachments
        if signed:
            from .email import graph_signature_headers
            msg["message"]["internetMessageHeaders"] = graph_signature_headers()
        self._post(f"/users/{mb}/sendMail", msg)

    @staticmethod
    def _build_mime(mailbox: str, to: list[str], subject: str, body: str,
                    html: bool, cc: list[str] | None, headers: dict,
                    *, plain_body: str | None = None) -> str:
        """Compose an RFC 5322 message with delivery headers and return it as a
        base64 string (the format Graph's MIME sendMail expects)."""
        import base64
        from email.message import EmailMessage
        from .mail_signature import WIRE_POLICY, add_delivery_headers, add_html_alternative, sender_brand
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = mailbox
        msg["To"] = ", ".join([a for a in to if a])
        if cc:
            msg["Cc"] = ", ".join([a for a in cc if a])
        # A founder's name and address can also occur in plain campaign copy.
        # Only an actual embedded card overrides an explicit Exchange setting.
        if html and sender_brand(mailbox) and 'data-bvtech-signature="' in body:
            from .email import signed_headers
            headers = signed_headers(headers)
        add_delivery_headers(msg, headers or {})
        # Encode each text part before wrapping the entire message for Graph.
        # This avoids quoted-printable soft wraps inside STOP and signed URLs.
        if html:
            msg.set_content(plain_body if plain_body is not None else
                            "This message is best viewed in an HTML-capable email client.",
                            charset="utf-8", cte="base64")
            add_html_alternative(msg, body)
        else:
            msg.set_content(body, charset="utf-8", cte="base64")
        return base64.b64encode(msg.as_bytes(policy=WIRE_POLICY)).decode("ascii")

    def _post_mime(self, path: str, raw_b64: str) -> None:
        """POST a base64-encoded MIME message to Graph (Content-Type text/plain)."""
        url = f"{self.s.M365_GRAPH_BASE}{path}"
        req = request.Request(url, data=raw_b64.encode(), method="POST", headers={
            "Authorization": f"Bearer {self._token()}",
            "Content-Type": "text/plain",
        })
        try:
            with request.urlopen(req, timeout=30) as r:
                r.read()
        except Exception as e:  # noqa: BLE001
            raise GraphError(f"graph POST (mime) {path} failed: {e}")

    def ensure_folder(self, mailbox: str, name: str) -> str | None:
        """Return the id of the mailbox folder named `name`, creating it if absent."""
        mb = parse.quote(mailbox)
        data = self._get(f"/users/{mb}/mailFolders?$top=100&$select=id,displayName")
        for f in data.get("value", []):
            if (f.get("displayName") or "").strip().lower() == name.strip().lower():
                return f.get("id")
        created = self._post(f"/users/{mb}/mailFolders", {"displayName": name})
        return (created or {}).get("id")

    def move_message(self, mailbox: str, message_id: str, dest_folder_id: str) -> dict | None:
        """Move a message to another folder (e.g. a 'BVTech Filtered' folder)."""
        mb = parse.quote(mailbox)
        mid = parse.quote(message_id, safe="")
        return self._post(f"/users/{mb}/messages/{mid}/move", {"destinationId": dest_folder_id})

    def mark_read(self, mailbox: str, message_id: str, is_read: bool = True) -> None:
        mb = parse.quote(mailbox)
        mid = parse.quote(message_id, safe="")
        url = f"{self.s.M365_GRAPH_BASE}/users/{mb}/messages/{mid}"
        data = json.dumps({"isRead": is_read}).encode()
        req = request.Request(url, data=data, method="PATCH", headers={
            "Authorization": f"Bearer {self._token()}",
            "Content-Type": "application/json",
        })
        try:
            with request.urlopen(req, timeout=30) as r:
                r.read()
        except Exception as e:  # noqa: BLE001
            raise GraphError(f"graph PATCH message failed: {e}")


# --------------------------------------------------------------------------- #
# Sync (graph is injectable — pass a fake in tests)
# --------------------------------------------------------------------------- #
def _risk_to_severity(level: str) -> AlertSeverity | None:
    if level == "high":
        return AlertSeverity.CRITICAL
    if level == "medium":
        return AlertSeverity.WARNING
    return None


def sync_connection(db: Session, conn: M365Connection, graph) -> dict:
    """Pull SKUs/score/risky users for one connection. Upserts licenses, stores
    the score, and returns (summary, new_alerts). Commits its own work."""
    new_alerts: list[Alert] = []

    # 1) Licenses from subscribedSkus -> billing.
    skus = graph.get_subscribed_skus()
    for s in skus:
        lic = (db.query(License)
               .filter(License.client_id == conn.client_id, License.product == s["sku"],
                       License.vendor == "Microsoft 365").first())
        if not lic:
            lic = License(client_id=conn.client_id, product=s["sku"], vendor="Microsoft 365")
            db.add(lic)
        lic.seats = s.get("enabled")
        lic.seats_used = s.get("consumed")
    conn.license_count = len(skus)

    # 2) Secure score.
    score = graph.get_secure_score()
    if score:
        conn.secure_score = score["current"]
        conn.secure_score_max = score["max"]

    # 3) Risky sign-ins -> alerts (deduped per user, auto-dispatch to automation).
    risky = graph.get_risky_signins()
    conn.risky_signin_count = len(risky)
    for r in risky:
        sev = _risk_to_severity(r["risk_level"])
        if sev is None:
            continue
        kind = f"m365_risky_signin:{r['upn']}"
        existing = (db.query(Alert)
                    .filter(Alert.client_id == conn.client_id, Alert.kind == kind,
                            Alert.status != AlertStatus.RESOLVED).first())
        if existing:
            existing.last_seen = _utcnow()
            continue
        a = Alert(client_id=conn.client_id, kind=kind, severity=sev, status=AlertStatus.ACTIVE,
                  message=f"M365 risky sign-in: {r['upn']} ({r['risk_level']})",
                  first_seen=_utcnow(), last_seen=_utcnow())
        db.add(a)
        new_alerts.append(a)

    # Cache the token (encrypted) if the client exposed one.
    tok = getattr(graph, "last_token", None)
    if tok:
        conn.access_token_enc = crypto.encrypt(tok)
        conn.token_expires_at = getattr(graph, "last_expiry", None)

    conn.status = "connected"
    conn.last_sync_at = _utcnow()
    conn.last_sync_status = f"ok: {len(skus)} skus, {len(risky)} risky"
    db.commit()
    return {"skus": len(skus), "secure_score": conn.secure_score,
            "risky_signins": len(risky), "new_alerts": new_alerts}
