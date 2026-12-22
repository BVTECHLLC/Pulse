"""Public project notices. No CRM writes, intake creation, messages or bid submission."""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
import os
import re
from zoneinfo import ZoneInfo

import httpx
from . import prospecting, secure_config

CT = ZoneInfo("America/Chicago")
PROVIDER = "regional_notices"
BASE = "https://opendata.usac.org"
BASIC, SERVICES = "jp7a-89nd", "39tn-hjzv"
# Public notices independently checked on 2026-12-21. Expire at the published
# deadline. A superseding cancellation in the daily feed takes precedence.
NOTICES = (
    ("270002167", "Houston", "YES Prep · YESP2027-03", "2027-01-11T10:00:00-06:00",
     "Section D includes 296 cable runs. Verify staffing, pricing and addenda in eBid. Questions have closed.",
     "https://yesprep.ionwave.net/PublicDetail.aspx?SourceType=1&bidID=342"),
    ("270008021", "Houston", "Beta Academy · 270008021", "2027-02-08T10:00:00-06:00",
     "Switching, wireless and cabling. Questions by Jan 5 at 10 a.m. CT. Use the ESC 12 bid portal only.",
     "https://publicdata.usac.org/EPC/Prd/Form470/270008021/17029681/23079323-RFP%20270008021.pdf"),
    ("270009047", "Kyle", "Valor Texas Education Foundation · 270009047", "2027-01-27T17:00:00-06:00",
     "Three network scopes. Separate quotes required. See page 3 for bid instructions. No automated responses.",
     "https://publicdata.usac.org/EPC/Prd/Form470/270009047/17021201/23088999-USAC_FCC_FORM_470_APPLICATION_270009047_CERTIFIED.pdf"),
    ("270005859", "San Antonio", "Northside ISD · 2026-144", "2027-01-14T10:30:00-06:00",
     "Structured cabling. Check certifications and references first. Questions by Jan 4 at noon CT via Bonfire.",
     "https://publicdata.usac.org/EPC/Prd/Form470/270005859/141555/23074002-RFP%202026_144%20%20Structured%20Cabling%20E_RATE.pdf"),
)

# Only project data, even if the source also publishes names of individuals.
KEYS = {
    "id": ("application_number","fcc_form_470_number","form_470_number","form_470_application_number"),
    "city": ("billed_entity_city","applicant_city","entity_city","applicant_entity_city","ben_city","city"),
    "state": ("billed_entity_state","applicant_state","entity_state","applicant_entity_state","ben_state","state"),
    "org": ("billed_entity_name","applicant_name","applicant_entity_name","entity_name","organization_name","ben_name"),
    "posted": ("certified_date_time","certified_date","certification_date_time","date_certified","certification_date",
               "certified_datetime","certified_date_and_time","form_470_certified_date_time","form_certified_date_time",
               "form_certified_date","form_470_certified_date","form_470_certification_date","posted_date","posting_date","form_470_posted_date"),
    "status": ("application_status","form_470_status","status"),
    "link": ("form_pdf","form_pdf_url","fcc_form_470_pdf","form_470_pdf","form_470_pdf_url"),
    "function": ("function","service_function","service_request_function","function_name","function_type"),
    "type": ("service_type","service_type_name","service_request_type","category_of_service"),
}
MATCH = re.compile(r"switch|wireless|wi.fi|cabling|access point|managed internal|network|firewall|router|internal connections|maintenance|backup|ups\b", re.I)


def _read(client, path, params=None):
    import json
    with client.stream("GET", BASE + path, params=params) as response:
        response.raise_for_status()
        body = bytearray()
        for part in response.iter_bytes():
            if len(body) + len(part) > 2_500_000:
                raise ValueError("Oversized dataset")
            body.extend(part)
    return json.loads(body)


def _schema(client, dataset, fields):
    cols = _read(client, "/api/views/" + dataset)["columns"]
    names = {}
    for c in cols:
        name = c.get("fieldName", "")
        if re.fullmatch("[a-z_][a-z_0-9]{0,75}", name):
            for label in (name, c.get("name","")):
                names[re.sub("[^a-z0-9]", "", label.lower())] = name
    out = {}
    for key in fields:
        for label in KEYS[key]:
            if label.replace("_","") in names:
                out[key] = names[label.replace("_","")]
                break
    return out


def _data(client, dataset, cols, condition, order):
    rows = _read(client, "/resource/" + dataset + ".json",
                 {"$select":",".join("`"+s+"`" for s in cols.values()),
                  "$where": condition, "$order": order, "$limit": 1800})
    if not isinstance(rows,list):
        raise ValueError("Unexpected records")
    return [{k:row.get(name) for k,name in cols.items()} for row in rows]


def _official(value, number):
    url = value.get("url") if isinstance(value, dict) else value
    if isinstance(url,str) and len(url)<700 and re.fullmatch(
            r"https://publicdata\.usac\.org/EPC/Prd/Form470/"+number+r"/[\w%./~()+-]+\.pdf", url, re.I
    ) and ".." not in url:
        return url
    return BASE + "/E-Rate/E-Rate-Open-Competitive-Bidding-Basic-Information-/jp7a-89nd"


def _projects(client, now):
    basic = _schema(client, BASIC, ("id","state","org","city","status","link","posted"))
    if not all(k in basic for k in ("id","city","org","state","posted")):
        raise ValueError("Missing procurement fields")
    start = (now.astimezone(CT).date()-timedelta(days=42)).isoformat()
    where = f"upper(`{basic['state']}`)='TX' AND `{basic['posted']}` >= '{start}T00:00:00'"
    entries = _data(client, BASIC, basic, where, f"`{basic['posted']}` DESC")
    local, closed = {}, set()
    cities = {name.replace("_"," "):prospecting.MARKETS[name]["name"] for name in prospecting.AUTOMATIC_MARKETS}
    for e in entries:
        num = str(e.get("id") or "")
        if not re.fullmatch("[0-9]{9}", num) or str(e.get("state")).upper() != "TX":
            continue
        if re.search("cancel|withdraw|denied|expired|closed", str(e.get("status")), re.I):
            closed.add(num)
            continue
        city = cities.get(str(e.get("city")).strip().lower())
        if not city or num in local or num in closed or len(local)>=120:
            continue
        posted = str(e.get("posted") or "")[:10]
        if not start <= posted <= now.astimezone(CT).date().isoformat():
            continue
        org = " ".join(str(e.get("org") or "").split())[:95]
        if org and not any(ch in org for ch in "@<>"):
            e.update(org=org,city=city,posted=posted)
            local[num] = e
    if not local:
        return [], sorted(closed)
    service = _schema(client, SERVICES, ("id","function","type"))
    if len(service)<2:
        raise ValueError("No request categories")
    numbers = ",".join("'"+n+"'" for n in local)
    categories = defaultdict(set)
    for r in _data(client,SERVICES,service,f"`{service['id']}` in ({numbers})",f"`{service['id']}`"):
        num = str(r.get("id") or "")
        if num not in local or num in closed:
            continue
        for field in ("function","type"):
            value = " ".join(str(r.get(field) or "").split())
            if MATCH.search(value) and len(value) <= 100 and not any(c in value for c in "@<>"):
                categories[num].add(value)
                break
    result = []
    for num,e in local.items():
        if not categories[num]:
            continue
        scope = ", ".join(sorted(categories[num])[:4])
        result.append(dict(number=num, city=e["city"], title=e["org"]+" · "+num,
                           scope=f"{scope}. Posted {e['posted']}. Check the RFP for current status, deadline and permitted responses.",
                           url=_official(e.get("link"),num), due="", source="USAC Form 470", posted=e["posted"]))
    return result, sorted(closed)


def refresh(db, now):
    """Once per Central day from the automatic scheduler's existing exclusive lease."""
    local = now.astimezone(CT)
    if (local.hour < 8 or os.getenv("PULSE_PROSPECT","").strip().lower() in {"off","0","false","no"}
            or os.getenv("PULSE_PROCUREMENT","").strip().lower() in {"off","0","false","no"}):
        return
    conn = secure_config.get_platform(db, PROVIDER)
    old = (conn.config if conn else None) or {}
    if (conn and not conn.enabled) or old.get("day","") >= local.date().isoformat():
        return
    db.commit()
    data = {"day":local.date().isoformat(), "checked_at":now.isoformat()}
    try:
        with httpx.Client(timeout=7, follow_redirects=False, trust_env=False,
                          headers={"User-Agent":"BVTech-Pulse/2.0 (+https://bvtech.org)"}) as client:
            items, closed = _projects(client, now)
        data.update(items=items,closed=closed,state="current")
    except (ValueError, TypeError, IndexError, AttributeError, KeyError, httpx.HTTPError, OSError):
        data.update(state="unavailable")
    secure_config.upsert_platform(db, PROVIDER, "Texas public procurement", "Growth", data)


def snapshot(db, now):
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    excluded = set(cfg.get("closed") or [])
    items = [dict(city=city, title=title, scope=scope, url=url, due=due, source="Verified notice")
             for n,city,title,due,scope,url in NOTICES
             if n not in excluded and now < datetime.fromisoformat(due)]
    excluded.update(row[0] for row in NOTICES)
    cutoff = (now.astimezone(CT).date()-timedelta(days=42)).isoformat()
    found = [r for r in (cfg.get("items") or []) if r.get("number") not in excluded and r.get("posted","")>=cutoff]
    priority = {prospecting.MARKETS[m]["name"]:i for i,markets in enumerate(prospecting.REGIONS.values()) for m in markets}
    found.sort(key=lambda r: priority.get(r["city"], 4))
    state = cfg.get("state","pending")
    if (state=="unavailable" and found) or (state=="current" and cfg.get("day","")<now.astimezone(CT).date().isoformat()):
        state = "partial"
    return dict(state=state,checked_at=cfg.get("checked_at"),items=items+found,feed_count=len(found))
