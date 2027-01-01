"""One complete Central day, delivered privately to the operating mailbox."""
from datetime import datetime, timedelta, timezone
import hashlib
import os
import re
from urllib.parse import quote, unquote, urlsplit

from ..core.config import get_settings
from . import activity_details as details, outbound, outreach_guard, secure_config
from .houston_partners import BOX, CT, SUBJECTS

PROVIDER = "daily_activity_receipt"
PREFIX = "BVTech daily activity | "
_RESOURCE = "/users/" + quote(BOX,safe="") + "/mailFolders/sentitems/messages"


def status(db):
    conn = secure_config.get_platform(db,PROVIDER)
    cfg = (conn.config if conn else {}) or {}
    return {k:cfg.get(k) for k in ("day","state","at","retry")}


def record(db,day,state,now):
    data = dict(day=day.isoformat(),state=state,at=now.isoformat(),retry="")
    if state == "retry":
        data["retry"] = (now+timedelta(minutes=20)).isoformat()
    secure_config.upsert_platform(db,PROVIDER,"Daily activity receipt","System",data)
    return state


def _kind(subject):
    if subject in SUBJECTS.values():
        return "Houston partner"
    if subject.startswith(("Independent trial observers","Independent public trial")):
        return "Court observers"
    if subject.startswith(("A backup recovery check for ","IT vendor inquiry","IT services inquiry",
                           "Question about your ","Vendor inquiry about ","last note, ")) or subject.endswith("IT — one quick idea"):
        return "MSP prospects"
    if subject.startswith(("Free tools for ","How to add a signature to a PDF")):
        return "Tools"
    if subject.startswith("Free cyber training for "):
        return "Academy"
    if subject.startswith(("BVTech | Houston partner directory | ",PREFIX,"Pulse Daily Report")):
        return "Internal report"
    return ""


def _next(url):
    if not url:
        return ""
    p = urlsplit(url)
    if (p.scheme != "https" or p.netloc != "graph.microsoft.com" or p.fragment or
            unquote(p.path).lower() != "/v1.0" + unquote(_RESOURCE).lower() or
            not re.search(r"(?:^|&)(?:\$|%24)skip(?:token)?=[^&]+",p.query,re.I)):
        raise ValueError("Unexpected mailbox continuation")
    return _RESOURCE + "?" + p.query


def _sent_items(graph,day):
    start,end = (d.strftime("%Y-%m-%dT%H:%M:%SZ") for d in details._bounds(day))
    path = _RESOURCE + "?$top=100&$select=id,subject,sentDateTime,toRecipients,isDraft&$filter=" + quote(
        f"sentDateTime ge {start} and sentDateTime lt {end}",safe="")
    items, seen = [], set()
    complete = False
    try:
        for _ in range(20):
            if path in seen:
                break
            seen.add(path)
            result = graph._get(path)
            if not isinstance(result["value"],list):
                break
            for msg in result["value"]:
                if msg.get("isDraft") or not details._today(msg["sentDateTime"], day):
                    continue
                sub = msg.get("subject") or ""
                kind = _kind(sub)
                # Anonymous references cover non-campaign mail without copying
                # unrelated correspondence, calendar content or customer data.
                ref = hashlib.sha256(msg["id"].encode()).hexdigest()[:10]
                line = f"  {details._clock(msg['sentDateTime'])} · {ref} · "
                if kind:
                    recipients = [details._address(r["emailAddress"]["address"],kind=="Court observers")
                                  for r in msg["toRecipients"]]
                    line += kind + " · " + ", ".join(recipients) + " · " + details._title(sub)
                else:
                    line += "Other Sent Item · details private"
                items.append((msg["sentDateTime"],line,bool(kind)))
            path = _next(result.get("@odata.nextLink"))
            if not path:
                complete = True
                break
    except Exception:
        pass
    coverage = "Complete scan" if complete else "Partial or unavailable scan. Counts are lower bounds"
    return ["Microsoft 365 Sent Items · " + coverage,
            f"{len(items)} total · {sum(x[2] for x in items)} recognized by subject, including internal reports",
            "Compare against the campaign log below. These entries can overlap. A sent copy does not confirm delivery.",
            *(line for _,line,_ in sorted(items))]


def _exists(graph,subject):
    page = graph._get(_RESOURCE + "?$top=5&$select=subject,toRecipients,isDraft&$filter=" +
                      quote("subject eq '" + subject + "'",safe=""))
    return any(not m["isDraft"] and m["subject"] == subject and
               any(r["emailAddress"]["address"].lower()==BOX for r in m["toRecipients"])
               for m in page["value"])


def tick(db,now):
    # Only the automatic heartbeat calls this under its cross-process lock.
    if (get_settings().ENV != "production" or os.getenv("PULSE_ACTIVITY_REPORT","on").lower()=="off"
            or outreach_guard._mailbox(db)!=BOX):
        return "inactive"
    local = now.astimezone(CT)
    day = local.date()-timedelta(days=1)
    prev = status(db)
    if prev["day"] == day.isoformat():
        if prev["state"] in {"accepted","already_sent","unconfirmed","preparing"}:
            return "unconfirmed" if prev["state"]=="preparing" else prev["state"]
        if (prev["retry"] or "") > now.isoformat():
            return "retry"
    if local.hour == 0 and local.minute < 15:
        return "pending"
    if local.hour >= 7:
        return "backup_window"
    subject = PREFIX+day.isoformat()
    try:
        pair = outbound._graph_and_mailbox(db)
        if not pair or pair[1].lower()!=BOX:
            return "no_transport"
        graph = pair[0]
        if _exists(graph,subject):
            return record(db,day,"already_sent",now)
        sections = details.lines(db,day)
        log = _sent_items(graph,day)
        body = "\n".join([*sections,"",*log,"",
            "Private BVTech operations report. All times use America/Chicago.",
            "Pulse records submissions and holds. Use Exchange message trace to verify recipient delivery."])
    except Exception:
        db.rollback()
        return record(db,day,"retry",now)
    # A process crash or a lost response must not cause a second automatic send.
    record(db,day,"preparing",now)
    try:
        graph.send_mail(BOX,[BOX],subject,body,html=False)
    except Exception:
        db.rollback()
        return record(db,day,"unconfirmed",now)
    return record(db,day,"accepted",datetime.now(timezone.utc))
