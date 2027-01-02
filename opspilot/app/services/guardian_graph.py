"""Folder-scoped reads plus reversible moves. No send, delete or bypass API."""
from __future__ import annotations

from datetime import datetime, timezone
from urllib.parse import quote, urlencode, urlsplit, unquote
import httpx

from .guardian_policy import address, identity, replies
from .m365 import GraphClient

FOLDERS = {"hold": "BVTech Review", "block": "BVTech Filtered"}
BASE_FIELDS = "id,from,subject,receivedDateTime,parentFolderId"
SENT_FIELDS = "id,from,subject,sentDateTime,toRecipients,ccRecipients,bccRecipients,isDraft,internetMessageHeaders"


class MailFault(Exception):
    """A message safe to show in the owner console."""


def stamp(value):
    return value.astimezone(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


def utc(value):
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if not dt.tzinfo:
        raise MailFault("Microsoft returned a timestamp without a time zone.")
    return dt.astimezone(timezone.utc)


def segment(value):
    if not isinstance(value, str) or not value or len(value) > 1024 or value in {".", ".."}:
        raise MailFault("Invalid mailbox item identifier.")
    return quote(value, safe="")


class Mail:
    def __init__(self, tenant, mailbox, key=None, secret=None):
        self.client = GraphClient(tenant, key, secret)
        self.root = self.client.s.M365_GRAPH_BASE.rstrip("/") + "/users/" + segment(address(mailbox))
        if not self.root.startswith("https://graph.microsoft.com/v1.0/users/"):
            raise MailFault("This connector requires Microsoft Graph commercial cloud.")
        self.folders = {}

    def call(self, path, body=None):
        try:
            resp = httpx.request("POST" if body is not None else "GET",
                                 self.root + path, json=body, timeout=12,
                                 follow_redirects=False, headers={
                                     "Authorization": "Bearer " + self.client._token(),
                                     "Prefer": 'IdType="ImmutableId"'})
            if resp.status_code == 429:
                raise MailFault("Microsoft throttled the mailbox. Retry later.")
            if resp.status_code in (401, 403):
                raise MailFault("Microsoft denied access. Verify scoped Graph mail permissions.")
            if resp.status_code == 404:
                raise MailFault("Mailbox or message unavailable. Refresh before retrying.")
            resp.raise_for_status()
            return resp.json()
        except MailFault:
            raise
        except Exception:
            raise MailFault("Graph request failed. Check the connection and retry.") from None

    def pages(self, path, params, maximum):
        suffix = path + "?" + urlencode(params)
        for _ in range(maximum):
            data = self.call(suffix)
            link = data.get("@odata.nextLink")
            yield data["value"], bool(link)
            if not link:
                return
            # Do not send a bearer token to a server-provided destination.
            base, nxt = urlsplit(self.root + path), urlsplit(link)
            if ((nxt.scheme, nxt.netloc, unquote(nxt.path).casefold()) !=
                    (base.scheme, base.netloc, unquote(base.path).casefold()) or not nxt.query or nxt.fragment):
                raise MailFault("Unexpected pagination link. Scan paused.")
            suffix = path + "?" + nxt.query

    def inbox(self, start, end):
        params = {"$select": BASE_FIELDS + ",bodyPreview,internetMessageHeaders",
                  "$filter": f"receivedDateTime ge {start} and receivedDateTime lt {end}",
                  "$orderby": "receivedDateTime asc", "$top": 25}
        return self.pages("/mailFolders/inbox/messages", params, 4)

    def contacts(self, mailbox, deep=False):
        found = set()
        params = {"$select": SENT_FIELDS, "$orderby": "sentDateTime desc", "$top": 50}
        for items, _ in self.pages("/mailFolders/sentitems/messages", params, 10 if deep else 1):
            found.update(replies(items, mailbox))
        return found

    def folder(self, verdict, create=False):
        if verdict == "keep":
            if verdict not in self.folders:
                self.folders[verdict] = self.call("/mailFolders/inbox?$select=id")["id"]
            return self.folders[verdict]
        if verdict in self.folders:
            return self.folders[verdict]
        name = FOLDERS[verdict]
        data = self.call("/mailFolders?" + urlencode({"$filter": f"displayName eq '{name}'",
                                                      "$select": "id,displayName", "$top": 2}))
        matches = [x for x in data["value"] if x["displayName"] == name]
        if data.get("@odata.nextLink") or len(matches) != len(data["value"]) or len(matches) > 1:
            raise MailFault("Ambiguous review folders. Check Outlook.")
        if not matches and create:
            matches = [self.call("/mailFolders", {"displayName": name})]
        if not matches:
            return None
        self.folders[verdict] = matches[0]["id"]
        return self.folders[verdict]

    def queue(self):
        rows = []
        for verdict in FOLDERS:
            folder = self.folder(verdict)
            if not folder:
                continue
            data = self.call("/mailFolders/" + segment(folder) + "/messages?" + urlencode({
                "$select": BASE_FIELDS, "$top": 50, "$orderby": "receivedDateTime desc"}))
            for m in data["value"]:
                rows.append({"id": m["id"], "sender": identity(m), "subject": (m.get("subject") or "")[:160],
                             "received": m["receivedDateTime"], "verdict": verdict, "moved": True})
        return sorted(rows, key=lambda r: r["received"], reverse=True)

    def move(self, mid, verdict):
        path = "/messages/" + segment(mid)
        message = self.call(path + "?$select=" + BASE_FIELDS)
        source = message["parentFolderId"]
        if verdict == "keep":
            if not source or source not in {self.folder(k) for k in FOLDERS}:
                raise MailFault("Release is limited to the two review folders.")
        elif source != self.folder("keep"):
            return False  # the user or another rule already moved it
        dest = self.folder(verdict, create=True)
        result = self.call(path + "/move", {"destinationId": dest})
        if not dest or result.get("parentFolderId") != dest or result.get("id") != mid:
            raise MailFault("Move result could not be confirmed. Refresh the review folders.")
        return True
