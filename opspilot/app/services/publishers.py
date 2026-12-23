"""v0.41 Content publishers — LinkedIn + website auto-publishing config.

LinkedIn posting is a direct HTTPS call Pulse can make itself (UGC share API),
so "post now" works from the portal. Website auto-publishing (bvtech.org /
jordanpolasek.com) is performed by the box-side daily cron; here we own the
*settings* — schedule, persona, enabled flag, and any repo token (encrypted) —
so the whole reputation-management surface lives in one place.

Credentials are read from the encrypted platform connection config; nothing is
hardcoded or logged.
"""
from __future__ import annotations

import io
import json
import re
from urllib import error, parse, request

LINKEDIN_API = "https://api.linkedin.com/v2/ugcPosts"
_REGISTER_IMAGE = "https://api.linkedin.com/v2/assets?action=registerUpload"
_UPLOAD_HTTP = "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"
_MAX_LEN = 2900  # LinkedIn hard limit 3000; leave headroom for the URL


def _uncertain_status(status: int | None) -> bool:
    return status is not None and (status in (408, 409, 422) or status >= 500)


class PublishError(Exception):
    """A publish failed. `status` carries the HTTP code when the platform
    answered (401 = token dead, 403 = permission), so callers can tell an
    expired login from a scope/permission problem. An uncertain write must
    be reconciled before another attempt, including a duplicate rejection."""
    def __init__(self, message: str, status: int | None = None, *, uncertain: bool = False):
        super().__init__(message)
        self.status = status
        self.uncertain = uncertain or _uncertain_status(status)


def _linkedin_receipt(response) -> str:
    """Accept only a created share or UGC post. A lost receipt can mask a live post."""
    if response.status == 201:
        ref = response.headers.get("x-restli-id")
        if not ref:
            # Some gateways omit the Rest.li header. Only trust a top-level
            # post ID from a bounded creation response, never text in an error.
            raw = response.read(8193)
            if raw and len(raw) <= 8192:
                try:
                    body = json.loads(raw)
                except (ValueError, RecursionError):
                    body = None
                if isinstance(body, dict):
                    ref = body.get("id")
        if isinstance(ref, str):
            urn = parse.unquote(ref.strip())
            if re.fullmatch(r"urn:li:(?:share|ugcPost):[1-9][0-9]{0,19}", urn):
                return urn
    raise PublishError("LinkedIn missing provider acknowledgement. Check the feed before retrying.",
                       status=response.status, uncertain=True)


def _li_error_detail(raw: str) -> str:
    """LinkedIn's own one-line reason from an error body (JSON 'message' when
    present), trimmed — so the operator sees WHY, not just a status code."""
    try:
        msg = (json.loads(raw or "{}") or {}).get("message")
        if msg:
            return str(msg)[:220]
    except Exception:  # noqa: BLE001
        pass
    return (raw or "").strip()[:220]


def _normalize_urn(urn: str) -> str:
    urn = urn.strip()
    return urn if urn.startswith("urn:li:") else f"urn:li:person:{urn}"


class _NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # Do not forward an upload or its bearer token.


def _image_type(data: bytes) -> str:
    """Validate local card bytes. This publisher never downloads user-supplied URLs."""
    try:
        from PIL import Image
        if isinstance(data, bytes) and 0 < len(data) <= 5 * 1024 * 1024:
            with Image.open(io.BytesIO(data), formats=("PNG", "JPEG")) as img:
                if img.width * img.height < 36_152_320 and not getattr(img, "is_animated", False):
                    img.load()
                    return Image.MIME[img.format]
    except Exception:
        pass
    raise PublishError("LinkedIn needs a valid PNG or JPEG card. No post was sent.")


def _linkedin_image(token: str, owner: str, data: bytes) -> str:
    """Register and synchronously upload one image before attempting a public share."""
    media_type = _image_type(data)
    registration = {"registerUploadRequest": {
        "owner": owner, "recipes": ["urn:li:digitalmediaRecipe:feedshare-image"],
        "serviceRelationships": [{"relationshipType": "OWNER",
                                  "identifier": "urn:li:userGeneratedContent"}],
        "supportedUploadMechanism": ["SYNCHRONOUS_UPLOAD"],
    }}
    auth = {"Authorization": f"Bearer {token}"}
    register = request.Request(_REGISTER_IMAGE, data=json.dumps(registration).encode(), method="POST",
                               headers={**auth, "Content-Type": "application/json",
                                        "X-Restli-Protocol-Version": "2.0.0"})
    opener = request.build_opener(_NoRedirect())
    stage = "registration"
    try:
        with opener.open(register, timeout=20) as response:
            raw = response.read(32769)
            if response.status not in (200, 201) or len(raw) > 32768:
                raise ValueError
            value = json.loads(raw)["value"]
        asset = value["asset"]
        upload = value["uploadMechanism"][_UPLOAD_HTTP]
        url = upload["uploadUrl"]
        parts = parse.urlsplit(url)
        if not (re.fullmatch(r"urn:li:digitalmediaAsset:[A-Za-z0-9_-]+", asset)
                and parts.scheme == "https" and parts.netloc in ("api.linkedin.com", "www.linkedin.com")
                and parts.path.startswith(("/mediaUpload/", "/dms-uploads/"))
                and not parts.fragment and not re.search(r"[\s\\]", url)
                and parse.parse_qs(parts.query, keep_blank_values=True).get("sync", ["1"]) == ["1"]):
            raise ValueError
        stage = "upload"
        headers = {**auth, "Content-Type": media_type}
        if upload.get("headers", {}).get("media-type-family") == "STILLIMAGE":
            headers["media-type-family"] = "STILLIMAGE"
        put = request.Request(url, data=data, method="PUT", headers=headers)
        with opener.open(put, timeout=30) as response:
            if response.status not in (200, 201):
                raise ValueError
        return asset
    except error.HTTPError as exc:
        exc.close()
        # Upload errors precede the public write. Keep token failover and permission
        # handling, but never classify a transient upload as a lost post receipt.
        status = exc.code if not _uncertain_status(exc.code) else None
        raise PublishError(f"LinkedIn image {stage} HTTP {exc.code}. No post was sent.",
                           status=status) from None
    except Exception:
        # The signed upload URL and provider response may contain credentials.
        raise PublishError(f"LinkedIn image {stage} failed. No post was sent.") from None


def post_linkedin(token: str, person_urn: str, text: str, url: str = "", *,
                  image_bytes: bytes | None = None, description: str = "") -> str:
    """Publish a text, article or native image share. Return the verified post ID."""
    if not (token and person_urn):
        raise PublishError("LinkedIn is not configured (need access token + person URN).")
    if not (text or "").strip():
        raise PublishError("Refusing to publish an empty LinkedIn post.")
    author = _normalize_urn(person_urn)
    if description and image_bytes is None:
        raise PublishError("LinkedIn image is missing. No post was sent.")
    if image_bytes is not None:
        if not (isinstance(description, str) and description.strip()
                and re.fullmatch(r"urn:li:(person|member|organization):[A-Za-z0-9_-]+", author)
                and re.fullmatch(r"https://[A-Za-z0-9.-]+(?:[/?#][^\s\\]*)?", url or "")
                and not re.search(r"https?://", text, re.I)
                and len(text) + len(url) + 2 <= _MAX_LEN):
            raise PublishError("LinkedIn image posts need a valid author, description and one HTTPS link.")
    # Truncate the TEXT first, then append the URL — a long body must never
    # mangle the visible link.
    if url:
        text = text[:max(0, _MAX_LEN - len(url) - 2)]
        body = f"{text}\n\n{url}"
    else:
        body = text[:_MAX_LEN]
    share: dict = {
        "shareCommentary": {"text": body},
        "shareMediaCategory": "ARTICLE" if url else "NONE",
    }
    if image_bytes is not None:
        asset = _linkedin_image(token, author, image_bytes)
        share["shareMediaCategory"] = "IMAGE"
        share["media"] = [{"status": "READY", "media": asset,
                           "description": {"text": description.strip()}}]
    elif url:
        share["media"] = [{"status": "READY", "originalUrl": url}]
    payload = {
        "author": author,
        "lifecycleState": "PUBLISHED",
        "specificContent": {"com.linkedin.ugc.ShareContent": share},
        "visibility": {"com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"},
    }
    req = request.Request(LINKEDIN_API, data=json.dumps(payload).encode(), method="POST",
                          headers={"Content-Type": "application/json",
                                   "X-Restli-Protocol-Version": "2.0.0"})
    req.add_unredirected_header("Authorization", f"Bearer {token}")
    try:
        with request.urlopen(req, timeout=30) as r:
            return _linkedin_receipt(r)
    except PublishError:
        raise
    except error.HTTPError as e:
        try:
            detail = _li_error_detail(e.read(8192).decode(errors="replace"))
        except Exception:
            detail = ""
        finally:
            e.close()
        if e.code == 401:
            raise PublishError("LinkedIn auth failed (HTTP 401) — the token is likely expired "
                               f"or revoked. LinkedIn says: {detail or 'no detail'}", status=401)
        if e.code == 403:
            # v1.185: a 403 is a PERMISSION refusal (missing scope / product, or
            # posting as a page you can't post for) — NOT an expired login. It used
            # to be reported as "token expired", so the operator reconnected over
            # and over and it never helped.
            raise PublishError("LinkedIn refused permission (HTTP 403) — this is a permission "
                               f"problem, not an expired login. LinkedIn says: {detail or 'no detail'}",
                               status=403)
        if _uncertain_status(e.code):
            raise PublishError(f"LinkedIn HTTP {e.code}. Check the feed before retrying.",
                               status=e.code) from None
        raise PublishError(f"LinkedIn HTTP {e.code}: {detail}", status=e.code)
    except Exception:  # A timeout or broken connection may follow a successful write.
        raise PublishError("LinkedIn request failed. Check the feed before retrying.",
                           uncertain=True) from None
