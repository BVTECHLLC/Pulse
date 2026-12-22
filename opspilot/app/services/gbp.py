"""v0.49 Google Business Profile — publish localPosts (reputation/visibility).

OAuth refresh-token flow (Google). Posts a short update + optional call-to-action
button to a GBP location. Creds in the vault. stdlib HTTP; the token + API calls
go through ``_token`` / ``_api`` which tests override (verifiable offline).
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from urllib import error, parse
from urllib import request as urlrequest

GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GBP_API = "https://mybusiness.googleapis.com/v4"
# Account + location listing live on the newer split APIs.
GBP_ACCOUNTS_API = "https://mybusinessaccountmanagement.googleapis.com/v1"
GBP_INFO_API = "https://mybusinessbusinessinformation.googleapis.com/v1"


class GBPError(Exception):
    def __init__(self, message, *, state="unavailable", uncertain=False):
        super().__init__(message)
        self.state = state
        self.uncertain = uncertain


def _failure(exc, operation, *, posting=False):
    """Do not copy provider payloads, IDs, URLs or OAuth data into activity logs."""
    code = getattr(exc, "code", 0)
    reason = ""
    if isinstance(exc, error.HTTPError):
        try:
            data = json.loads(exc.read(8192))
            key = data.get("error")
            if key in ("invalid_client", "invalid_grant", "unauthorized_client"):
                reason = key
            elif isinstance(key, dict):
                reason = " ".join(str(x.get("reason","")) for x in key.get("details",[]) if isinstance(x, dict))
        except Exception:
            pass
    if code == 401 or reason in ("invalid_client","invalid_grant","unauthorized_client"):
        state = "needs_reauth"
    elif code == 429 or "QUOTA" in reason or "RATE_LIMIT" in reason:
        state = "rate_limited"
    elif code == 403:
        state = "permission"
    elif code == 404:
        state = "select_location"
    elif code == 400 and posting:
        state = "rejected"
    else:
        state = "unavailable"
    detail = reason if reason in ("invalid_client","invalid_grant","unauthorized_client") else state
    return GBPError(f"Google {operation} failed (HTTP {code}) {detail}", state=state,
                    uncertain=posting and (not code or code >= 500 or code in (408,409)))


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class GBPClient:
    def __init__(self, client_id: str, client_secret: str, refresh_token: str,
                 account_name: str = "", location_name: str = ""):
        # account/location are only needed to POST; listing them needs just the
        # OAuth credentials, so they're optional at construction.
        if not (client_id and client_secret and refresh_token):
            raise GBPError("Google Business Profile is not connected (missing OAuth credentials)")
        self.client_id = client_id
        self.client_secret = client_secret
        self.refresh_token = refresh_token
        # e.g. "accounts/123" and "locations/456" (or "accounts/123/locations/456")
        self.account_name = (account_name or "").strip().strip("/")
        self.location_name = (location_name or "").strip().strip("/")
        self._access = None
        self._exp = None

    def _parent(self) -> str:
        acct = self.account_name.removeprefix("accounts/")
        loc = self.location_name.removeprefix("accounts/" + acct + "/").removeprefix("locations/")
        if not re.fullmatch(r"[0-9]+", acct) or not re.fullmatch(r"[0-9]+", loc):
            raise GBPError("Select a valid Google Business location.", state="select_location")
        return f"accounts/{acct}/locations/{loc}"

    def ref(self, post):
        name = str(post.get("name") or "") if isinstance(post, dict) else ""
        if not re.fullmatch(re.escape(self._parent()) + r"/localPosts/[a-zA-Z0-9_-]+", name):
            raise GBPError("Missing provider acknowledgement", state="unconfirmed", uncertain=True)
        return name

    def get_post(self, name):
        result = self._api("GET", self.ref({"name":name}))
        if self.ref(result) != name:
            raise GBPError("Google returned a different post.", state="unconfirmed", uncertain=True)
        return result

    def recent_posts(self):
        """The listing API does not guarantee page ordering. Never write after
        a partial read. The cap bounds work for a malformed or looping cursor."""
        path = self._parent() + "/localPosts?pageSize=100"
        found, cursor, seen = [], "", set()
        for _ in range(12):
            suffix = "&" + parse.urlencode({"pageToken": cursor}) if cursor else ""
            posts = self._api("GET", path + suffix)
            if (not isinstance(posts, dict) or not isinstance(posts.get("localPosts", []), list)
                    or any(not isinstance(item, dict) for item in posts.get("localPosts", []))):
                raise GBPError("Cannot read Google posts.")
            found.extend(posts.get("localPosts", []))
            cursor = posts.get("nextPageToken")
            if not cursor:
                return found
            if not isinstance(cursor, str) or cursor in seen:
                break
            seen.add(cursor)
        raise GBPError("Google post history could not be read completely.")

    def _token(self) -> str:
        if self._access and self._exp and self._exp > _utcnow() + timedelta(seconds=60):
            return self._access
        data = parse.urlencode({"client_id": self.client_id, "client_secret": self.client_secret,
                                "refresh_token": self.refresh_token,
                                "grant_type": "refresh_token"}).encode()
        req = urlrequest.Request(GOOGLE_TOKEN_URL, data=data, method="POST",
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
        try:
            with urlrequest.urlopen(req, timeout=10) as r:
                tok = json.loads(r.read().decode())
        except Exception as e:
            raise _failure(e, "token") from None

        self._access = tok["access_token"]
        self._exp = _utcnow() + timedelta(seconds=int(tok.get("expires_in", 3600)))
        return self._access

    def _api(self, method: str, path: str, body: dict | None = None) -> dict:
        url = f"{GBP_API}/{path.lstrip('/')}"
        data = json.dumps(body).encode() if body is not None else None
        req = urlrequest.Request(url, data=data, method=method, headers={
            "Authorization": f"Bearer {self._token()}", "Content-Type": "application/json"})
        try:
            with urlrequest.urlopen(req, timeout=10) as r:
                raw = r.read().decode()
                return json.loads(raw) if raw.strip() else {}
        except Exception as e:
            raise _failure(e, "API", posting=method == "POST") from None

    def _get_url(self, url: str) -> dict:
        """GET an absolute Google API URL with the bearer token (tests override)."""
        req = urlrequest.Request(url, method="GET",
                                 headers={"Authorization": f"Bearer {self._token()}"})
        try:
            with urlrequest.urlopen(req, timeout=10) as r:
                raw = r.read().decode()
                return json.loads(raw) if raw.strip() else {}
        except Exception as e:
            raise _failure(e, "list") from None

    def ping(self) -> bool:
        """Cheap liveness check — refreshes the OAuth token."""
        self._token()
        return True

    def _pages(self, url, field):
        cursor = ""
        for _ in range(6):
            page = self._get_url(url + (("&" if "?" in url else "?") +
                parse.urlencode({"pageToken":cursor}) if cursor else ""))
            yield from page.get(field, [])
            cursor = page.get("nextPageToken")
            if not cursor:
                return
        raise GBPError("Too many profiles for an automatic selection.", state="select_location")

    def list_locations(self) -> list[dict]:
        """Every location the connected account manages, ready for a picker:
        [{account, location, title, address}]. So the user never hand-types IDs."""
        accts = self._pages(f"{GBP_ACCOUNTS_API}/accounts", "accounts")
        out = []
        for a in accts:
            acct_name = a.get("name")   # "accounts/123"
            if not acct_name:
                continue
            url = (f"{GBP_INFO_API}/{acct_name}/locations"
                   "?readMask=name,title,storefrontAddress&pageSize=100")
            locs = self._pages(url, "locations")
            for loc in locs:
                addr = loc.get("storefrontAddress") or {}
                lines = addr.get("addressLines") or []
                city = addr.get("locality") or ""
                region = addr.get("administrativeArea") or ""
                pretty = ", ".join([x for x in [", ".join(lines), city, region] if x])
                out.append({"account": acct_name, "location": loc.get("name"),
                            "title": loc.get("title") or loc.get("name"),
                            "address": pretty})
        return out

    def create_post(self, summary: str, cta_url: str | None = None,
                    cta_type: str = "LEARN_MORE", image_url: str | None = None) -> dict:
        body: dict = {"languageCode": "en-US", "summary": summary[:1500],
                      "topicType": "STANDARD"}
        if cta_url:
            body["callToAction"] = {"actionType": cta_type, "url": cta_url}
        # A photo lifts engagement (and SEO) a lot. Google fetches the image from
        # the public sourceUrl — it must be a reachable https JPG/PNG.
        if image_url:
            body["media"] = [{"mediaFormat": "PHOTO", "sourceUrl": image_url}]
        return self._api("POST", f"{self._parent()}/localPosts", body)
