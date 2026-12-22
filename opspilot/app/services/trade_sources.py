"""Independent, read-only checks of regional trade partner programs.

Verify published routes for qualification, not demand for any particular
project. No forms, downloads, private bid rooms, contact records or mail.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import os
import re
import time
from zoneinfo import ZoneInfo

from . import prospecting, secure_config

PROVIDER = "regional_trade_programs"
CT = ZoneInfo("America/Chicago")
WEEK = timedelta(days=7)
BATCH = 3

# Reviewed 2026-12-21. Different origins in the first pass serve all three
# metros. These are entry points for human research, never email destinations.
# (market, organization, canonical page, identity fragment, process)
SOURCES = (
    ("houston", "Capital Site Construction", "https://capital-site.com/subcontractors",
     "capital site", "Review the Houston commercial trade application and insurance requirements."),
    ("austin", "Fryar Contracting", "https://fryarcontracting.co/work-with-us",
     "fryar", "Check licensing and insurance requirements for trade onboarding."),
    ("san_antonio", "Concept Builders", "https://conceptbuilders.com/subcontractors",
     "concept builders", "Check the prequalification form and bidder list instructions."),
    ("houston", "Highlands Construction", "https://highlandsconstruction.com/subcontractors",
     "highlands", "Use the subcontractor introduction route, separate from owner bid requests."),
    ("houston", "Forney Construction", "https://forneyconstruction.com/connect/",
     "forney", "Check the trade contractor bid list requirements."),
    ("austin", "Wurzel Builders", "https://wurzelbuilders.com/subcontractors/",
     "wurzel", "Review scope, service area and safety questions before prequalification."),
    ("houston", "Construction LTD", "https://cltd.net/contact/subcontractor/",
     "construction ltd", "Review the inquiry form and statement of qualifications."),
    ("houston", "J.A. Greene", "https://jagreene.com/subcontractors/",
     "greene", "Review the partner intake and company description requirements."),
    ("san_antonio", "Estacado", "https://estacado.construction/subcontractors",
     "estacado", "Check the subcontractor form for trade and service area requirements."),
    ("houston", "GSD Construction", "https://buildgsd.com/subcontractor-application",
     "gsd construction", "Check the commercial construction vendor application."),
    ("austin", "Structura", "https://structurainc.com/subcontractors/",
     "structura", "Review the qualification document and upload process."),
    ("san_antonio", "Robinson General Contractors", "https://www.robinsongc.com/subcontractors/",
     "robinson", "Check the subcontractor form and certificate of insurance instructions."),
    ("houston", "General Commercial Solutions", "https://gcshtx.com/subcontractors/",
     "general commercial solutions", "Check the partner documentation and signature requirements."),
    ("austin", "Gage Commercial Construction", "https://gagecc.com/subcontractorandvendors/vendors/",
     "gage commercial", "Check required vendor registration documents and credit terms."),
    ("houston", "Stonewall Constructors", "https://stonewallconstructors.com/",
     "stonewall", "Check the contractor application and current bidding process."),
    ("houston", "O’Donnell/Snider", "https://www.odonnellsnider.com/subcontractor-qualifications/",
     "snider", "Check insurance criteria before preparing qualification documents."),
    ("austin", "BEC Austin", "https://becaustin.com/estimating/",
     "bec austin", "Check the estimating team’s supplier prequalification process."),
    ("san_antonio", "Omega GC", "https://omega-gc.com/subcontractors/",
     "omega", "Review Procore prequalification and project restrictions."),
)
_TRADES = re.compile(r"\b(?:trade (?:partners?|contractors?)|sub-?contractors?|vendors?|suppliers?)\b")
_PROCESS = re.compile(
    r"\b(?:application|apply|registration|pre-?qualif\w*|qualification|"
    r"(?:complete|fill out|download) (?:the |our )?form|bid list|inquiry form|"
    r"quick introduction|company description|send us an email|partner with us)\b")
_CLOSED = re.compile(
    r"\b(?:closed|no longer|not (?:currently )?(?:taking|accepting|seeking)|"
    r"not open|suspended|unavailable|access denied|do not (?:apply|contact|submit)|"
    r"no solicitation|no (?:new |additional )?(?:vendors|subcontractors)|domain for sale)\b")
_SCOPES = (("Structured cabling", r"\b(?:structured|network|data) cabling\b"),
           ("Low voltage", r"\blow[ -]voltage\b"),
           ("Network installation", r"\b(?:wi[ -]?fi|network) installation\b"))


def _utc(now):
    now = now or datetime.now(timezone.utc)
    return (now if now.tzinfo else now.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def _off():
    return any(os.getenv(key, "").strip().lower() in {"off", "false", "0", "no"}
               for key in ("PULSE_PROSPECT", "PULSE_TRADE_SOURCES"))


def _paused(db, conn):
    discovery = secure_config.get_platform(db, prospecting._PROVIDER)
    return any(item is not None and not item.enabled for item in (discovery, conn))


def _older(stamp, now):
    try:
        return now - datetime.fromisoformat(stamp) >= WEEK
    except (TypeError, ValueError):
        return True


def _inspect(entry, fetch):
    _, _, url, identity, _ = entry
    try:
        body = fetch(url, timeout=7, max_bytes=750_000)
        if not body:
            return "unavailable", ""
        parser = prospecting._CompanyPage(prospecting._domain_of(url))
        parser.feed(body)
        parser.close()
        visible = " ".join(" ".join(parser.text).casefold().split())
        if (identity not in visible or _CLOSED.search(visible) or not _TRADES.search(visible)
                or not _PROCESS.search(visible)):
            return "unconfirmed", ""
        scope = next((name for name, pattern in _SCOPES if re.search(pattern, visible)), "")
        return "verified", scope
    except Exception:
        return "unavailable", ""


def snapshot(db, now=None):
    """No I/O outside the database. Render only curated links and known values."""
    now = _utc(now)
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    disabled = _off() or _paused(db, conn)
    rows = []
    for region, name, url, _, process in SOURCES:
        row = (cfg.get("results") or {}).get(url, {})
        status, stamp = row.get("status"), row.get("checked_at")
        if status not in {"verified", "unconfirmed", "unavailable"}:
            status, stamp = "pending", None
        elif _older(stamp, now):
            status = "expired"
        scope = row.get("scope") if status == "verified" else ""
        rows.append(dict(name=name, region=region, url=url, process=process, status=status,
                         checked_at=stamp, scope=scope if scope in dict(_SCOPES) else ""))
    counts = Counter(r["status"] for r in rows)
    checked = counts["verified"] + counts["unconfirmed"] + counts["unavailable"]
    state = ("disabled" if disabled else "pending" if not checked else
             "unavailable" if counts["unavailable"] == checked else
             "current" if counts["verified"] == len(rows) else "partial")
    return dict(status=state, checked_at=cfg.get("checked_at"), checked=checked,
                available=counts["verified"], failed=counts["unavailable"], total=len(rows),
                pending=counts["pending"], expired=counts["expired"],
                unconfirmed=counts["unconfirmed"], sources=rows)


def run(db, now=None, *, fetch=None):
    """Claim one batch per local discovery window, regardless of the directory state."""
    now = _utc(now)
    local = now.astimezone(CT)
    if _off() or local.hour < 8:
        return {"ran": False, "reason": "disabled_or_before_window"}
    slot = prospecting._window_plan(local)[0]
    window = f"{local.date().isoformat()}/{slot:02d}"
    prospecting._serialize(db)
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    if _paused(db, conn) or cfg.get("window", "") >= window:
        db.commit()
        return {"ran": False, "reason": "already_checked_or_disabled"}
    results = dict(cfg.get("results") or {})
    batch = [source for source in SOURCES
             if _older(results.get(source[2], {}).get("checked_at"), now)][:BATCH]
    if not batch:
        db.commit()
        return {"ran": False, "reason": "weekly_checks_current"}
    label = "Regional trade programs"
    secure_config.upsert_platform(db, PROVIDER, label, "Growth", {"window": window})
    db.commit()
    # Each thread owns its robots state and accesses a different approved
    # origin. No DB session or mail credentials are passed to the workers.
    deadline = time.monotonic() + 8
    def inspect(source):
        pages = fetch or prospecting.PublicPages(deadline=deadline, canonical=True)
        return _inspect(source, pages)
    with ThreadPoolExecutor(max_workers=BATCH, thread_name_prefix="trade-checks") as pool:
        fresh = list(pool.map(inspect, batch))
    prospecting._serialize(db)
    conn = secure_config.get_platform(db, PROVIDER)
    if _off() or not conn or _paused(db, conn) or conn.config.get("window") != window:
        db.rollback()
        return {"ran": True, "reason": "superseded"}
    stamp = now.isoformat()
    for source, (status, scope) in zip(batch, fresh):
        results[source[2]] = dict(status=status, scope=scope, checked_at=stamp)
    secure_config.upsert_platform(db, PROVIDER, label, "Growth",
                                  {"results": results, "checked_at": stamp})
    db.commit()
    counts = Counter(status for status, _ in fresh)
    return dict(ran=True, checked=len(batch), available=counts["verified"],
                failed=counts["unavailable"], unconfirmed=counts["unconfirmed"])
