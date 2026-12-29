"""One dated, defensive KEV edition. Facts come exclusively from CISA.
The publisher persists 'kev_last' only upon confirmation of the Git commit.
"""
from __future__ import annotations

from datetime import date, timedelta
from html import escape
import json
import re
from urllib.error import URLError
from urllib.request import Request, urlopen

from . import jp_site

CATALOG = "https://www.cisa.gov/known-exploited-vulnerabilities-catalog"
MIRROR = "https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json"
DRILLS = (
    ("Check the spare", "Ask which spare device would replace a failed one. Compare its installed version with the primary unit. Add the spare to the maintenance ticket if nobody has checked it."),
    ("Get a version from your provider", "If a vendor runs the service, send the product name and catalog link. Ask for a dated statement covering your tenant and the next time they will report back."),
    ("Verify one closed ticket", "Choose a recent update. Compare the running version recorded after restart with the vendor’s fixed versions. Attach that evidence to the ticket before closing it."),
    ("Check a remote device", "Pick one laptop that rarely comes into the office. Ask IT when it last reported a software inventory and who will contact the user if it missed an update."),
    ("Plan a safe maintenance window", "Ask the owner of a critical application to name a quiet hour, a rollback owner and a normal business task to test after maintenance. Record all three on the work order."),
    ("Check what is still in service", "Choose one device listed as retired. Confirm its replacement is in service and ask for the retirement record. A missing record is a reason to check, not proof of exposure."),
    ("Leave a handoff for Monday", "Pick one unresolved product match and write down its owner, the next decision and a date for that decision. Ask a colleague to find the note without your help."),
)


def _mirror():
    req = Request(MIRROR, headers={"User-Agent": "BVTech-Insights/1.0"})
    with urlopen(req, timeout=10) as response:
        feed = json.loads(response.read(12_000_000))
    if not isinstance(feed, dict) or feed.get("count") != len(feed.get("vulnerabilities") or []):
        raise ValueError("incomplete KEV mirror")
    return feed["vulnerabilities"]


def _catalog(raw, day):
    if not isinstance(raw, list):
        raise ValueError("invalid KEV catalog")
    items = {}
    for row in raw:
        if not isinstance(row, dict):
            continue
        ident = row.get("cveID")
        if not isinstance(ident, str) or not re.fullmatch(r"CVE-[0-9]{4}-[0-9]{4,19}", ident):
            continue
        try:
            added = date.fromisoformat(row["dateAdded"])
            due = date.fromisoformat(row["dueDate"])
        except (KeyError, TypeError, ValueError):
            continue
        if added > day or due < added:
            continue
        names = [row.get(k) for k in ("vendorProject", "product")]
        if not all(isinstance(n, str) and n.strip() for n in names):
            continue
        vendor, product = (" ".join(n.split())[:100] for n in names)
        label = product if product.casefold().startswith(vendor.casefold()) else f"{vendor} {product}"
        items[ident] = dict(id=ident, product=label, added=added.isoformat(), due=due.isoformat())
    if not items:
        raise ValueError("empty KEV catalog")
    return sorted(items.values(), key=lambda r: (r["added"], r["id"]), reverse=True)


def _row(item):
    ident = item["id"]
    return (f'<li><h3>{escape(item["product"])}</h3>'
            f'<a href="{CATALOG}?search_api_fulltext={ident}">{ident}</a>'
            f' · <a href="https://nvd.nist.gov/vuln/detail/{ident}">NVD references</a>'
            f'<p>Added <time datetime="{item["added"]}">{item["added"]}</time> · '
            f'Federal due date <time datetime="{item["due"]}">{item["due"]}</time></p></li>')


def prepare(db, now, state):
    clock = jp_site.biz_now(now)
    day = clock.date()
    stamp = day.isoformat()
    label = day.strftime("%b %-d, %Y")
    last = state.get("kev_last") or {}
    items = None
    for source, read in (("CISA", jp_site._KEV_FEED), ("CISA’s GitHub mirror", _mirror)):
        try:
            rows = _catalog(read(), day)
            if rows[0]["added"] < last.get("latest", ""):
                raise ValueError("older KEV snapshot")
            items = rows
            break
        except (OSError, URLError, ValueError, KeyError, TypeError, AttributeError):
            continue
    exercise, detail = DRILLS[day.weekday()]
    metadata = dict(last)
    fresh = []
    if items is None:
        # Allow the scheduler to retry transient failures first. Preserve the
        # previous confirmed baseline so tomorrow can still pick up late IDs.
        if state.get("news", {}).get("attempts", 0) < 3:
            raise ValueError("KEV sources unavailable")
        title = f"KEV source check pending · {label}"
        excerpt = "We could not verify a current catalog snapshot. Check CISA directly before making a patch decision."
        lead = f'<p class="callout">{excerpt} This update makes no claim about new entries.</p>'
        if last.get("snapshot_date"):
            lead += f'<p>Last verified catalog check in this series was {escape(last["snapshot_date"])}.</p>'
        listing = ""
    else:
        # Each check sees additions after yesterday's morning cutoff as well.
        # On first use establish a baseline, without claiming the whole feed is new.
        cutoff = (day - timedelta(days=45)).isoformat()
        first = (day - timedelta(days=1)).isoformat()
        seen = set(last.get("ids") or ())
        recent = [r for r in items if r["added"] >= cutoff]
        fresh = [r for r in recent if r["id"] not in seen and (last.get("snapshot_date") or r["added"] >= first)]
        metadata = {"snapshot_date": stamp, "ids": [r["id"] for r in recent], "latest": items[0]["added"]}
        if fresh:
            count = len(fresh)
            product = fresh[0]["product"][:64]
            more = f" and {count - 1} more" if count > 1 else ""
            title = f"KEV review · {product}{more} · {label}"
            subject = f'{count} catalog {"entry" if count == 1 else "entries"}'
            excerpt = f"Review {subject} starting with {product} ({fresh[0]['id']}). Confirm affected versions with the vendor."
            heading = "Entries to review"
            shown = fresh
            lead = f'<p>{escape(excerpt)}</p><p>Dates below show when CISA listed each entry. An addition can appear after our previous check.</p>'
        else:
            title = f"KEV watch · {exercise} · {label}"
            excerpt = f"No additional entries identified in this check. {detail.split('.')[0]}."
            heading = "Previously listed · for follow-up"
            shown = items[:3]
            lead = ('<p>We found no additional entries in this check of the recent catalog. '
                    'Previously listed issues may still need attention. This is a snapshot, not an all-clear.</p>')
        lead += (f'<p class="kev-stamp">{source} · {clock.strftime("%-I:%M %p %Z")} · {label} · '
                 f'Latest addition dated {items[0]["added"]}</p>')
        listing = (f'<h2>{heading}</h2><ul class="kev-list">' + "".join(_row(r) for r in shown)
                   + '</ul><p>Federal due dates are reference points for covered agencies. Use your own exposure, '
                   'vendor guidance and obligations to set priorities.</p>')
    body = (lead + listing + f'<h2>{exercise}</h2><p>{detail}</p>'
            '<h2>What to put in the ticket</h2><p>Record the product, installed version, responsible person and next check. '
            'If the vendor confirms your version is affected, follow its remediation instructions and verify the result. '
            'For a hosted service, request confirmation from the provider.</p>'
            f'<p>Source · <a href="{CATALOG}">CISA Known Exploited Vulnerabilities catalog</a>. '
            'BVTech assembles this daily check automatically. A listing alone cannot establish whether your systems are affected.</p>')
    return dict(title=title, slug="bvtech-news-kev-" + stamp, date=stamp, html=body,
                tags=["CISA KEV", "Daily briefing"], author="BVTech Insights", crumb="Daily KEV",
                excerpt=excerpt, editor="cisa", daily_create_only=True,
                metadata=metadata, noindex=not fresh)
