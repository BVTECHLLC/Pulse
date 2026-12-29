"""Auto-generated "This Week in Cybersecurity" special report (v1.173).

The homepage feature used to be a single hand-written report (PHP2Shell, pinned
2026-10-23) that never rotated — so in December the homepage still showed an
October story. This module makes the feature regenerate EVERY ISO WEEK from the
live CISA KEV feed:

  * pick the week's most significant actively-exploited vulnerability,
  * write a plain-English special report in Jordan Polasek's voice — Groq free
    LLM for a sharper lead paragraph, with a ZERO-AI deterministic body that is
    always complete and factually grounded in the real feed (so it NEVER fails
    or hallucinates a CVE),
  * publish it to bvtech.org through the normal post template, and
  * re-pin the homepage "This Week in Cybersecurity" feature to it.

Runs on the heartbeat (`ensure_weekly_feature`); self-healing and idempotent per
week. A freshness guard in jp_site.featured_pin() is the safety net: if this ever
falls behind, the homepage falls back to the latest live daily KEV briefing
rather than showing a stale month-old feature.
"""
from __future__ import annotations

import html as _html
import re
from datetime import date, datetime, timezone

from sqlalchemy.orm import Session

from . import feature_articles, jp_site, secure_config

# How old the pinned feature may get before it is considered stale (days). The
# weekly regen keeps it well under this; the guard in featured_pin() uses it too.
PIN_MAX_AGE_DAYS = 10
FEATURE_PROVIDER = "bvtech_featured"

# Vendors / products whose flaws reach the most businesses — used to pick the
# week's "biggest deal" for a general small-business audience.
_PROMINENT = {
    "microsoft", "windows", "office", "exchange", "sharepoint", "outlook",
    "apple", "ios", "macos", "google", "chrome", "android", "mozilla", "firefox",
    "cisco", "fortinet", "fortios", "ivanti", "palo alto", "sonicwall", "vmware",
    "citrix", "adobe", "oracle", "juniper", "hewlett packard", "hpe", "f5",
    "atlassian", "zoho", "progress", "veeam", "apache", "nginx", "linux",
    "openssl", "php", "wordpress", "drupal", "joomla", "typo3", "magento",
}
_WEB_CMS = {"wordpress", "drupal", "joomla", "typo3", "magento"}
_RCE_HINT = re.compile(
    r"remote code execution|arbitrary code|command injection|unauthenticated|"
    r"remote attacker|deserializ|sql injection|authentication bypass|file upload",
    re.I)


def _iso_week(d: date) -> tuple[int, int]:
    y, w, _ = d.isocalendar()
    return y, w


def _biz_today(now: datetime | None = None) -> date:
    try:
        return jp_site.biz_now(now).date()
    except Exception:  # noqa: BLE001
        return (now or datetime.now(timezone.utc)).date()


def _raw_recent(now: datetime | None = None, window_days: int = 10) -> list[dict]:
    """Recent raw KEV entries (all feed fields), newest first. Falls back to the
    catalog's newest entries if nothing landed inside the window."""
    today = _biz_today(now)
    vulns = jp_site._KEV_FEED()
    vulns = sorted((v for v in vulns if v.get("dateAdded")),
                   key=lambda v: v["dateAdded"], reverse=True)
    cutoff = (today.toordinal() - window_days)
    recent = [v for v in vulns
              if _ordinal(v.get("dateAdded")) and _ordinal(v["dateAdded"]) >= cutoff]
    return recent or vulns[:8]


def _ordinal(iso: str | None) -> int | None:
    try:
        y, m, d = (iso or "").split("-")
        return date(int(y), int(m), int(d)).toordinal()
    except Exception:  # noqa: BLE001
        return None


def _score(v: dict, today: date) -> float:
    s = 0.0
    vp = f"{v.get('vendorProject', '')} {v.get('product', '')}".lower()
    if (v.get("knownRansomwareCampaignUse") or "").strip().lower() == "known":
        s += 100
    if any(p in vp for p in _PROMINENT):
        s += 50
    if any(p in vp for p in _WEB_CMS):          # SMBs run websites
        s += 25
    if _RCE_HINT.search(v.get("shortDescription") or ""):
        s += 20
    age = today.toordinal() - (_ordinal(v.get("dateAdded")) or today.toordinal())
    s += max(0, 14 - age)                        # fresher = higher
    return s


def _pick_top(recent: list[dict], today: date) -> dict:
    return max(recent, key=lambda v: _score(v, today))


def _name(v: dict) -> str:
    """Readable 'Vendor Product' with the common CISA redundancy removed
    (vendor 'TYPO3' + product 'TYPO3 CMS' -> 'TYPO3 CMS')."""
    vendor = (v.get("vendorProject") or "").strip()
    product = (v.get("product") or "").strip()
    if not product:
        return vendor or "a widely-used product"
    if not vendor or product.lower().startswith(vendor.lower()):
        return product
    return f"{vendor} {product}"


# --------------------------------------------------------------------------- #
# Jordan-voice prose
# --------------------------------------------------------------------------- #
_VOICE = (
    "You are Jordan Polasek, founder of BVTech — a Texas managed-IT and "
    "cybersecurity company (San Antonio, Houston, Austin, El Campo), local since "
    "2013. Write in plain English for a small-business owner who is NOT technical: "
    "warm, direct, concrete, a little dry-humored, never fear-mongering, never "
    "jargon-for-its-own-sake. Short sentences. 'We' = BVTech. No markdown, no "
    "headings, no links — just 2 short paragraphs of clean prose.")


def _groq_lead(top: dict, n: int) -> str:
    """A sharper plain-English lead for the top story (2 short paragraphs), in
    Jordan's voice. Returns '' if the LLM is unavailable or the answer looks off
    — the deterministic lead is used instead. Grounded in the real feed facts."""
    from . import ai
    vendor = (top.get("vendorProject") or "").strip()
    product = (top.get("product") or "").strip()
    cve = top.get("cveID") or ""
    desc = (top.get("shortDescription") or "").strip()
    action = (top.get("requiredAction") or "").strip()
    facts = (f"Lead vulnerability this week: {cve} in {_name(top)}. "
             f"CISA added it to the Known Exploited Vulnerabilities catalog, which "
             f"means it is being actively exploited in the real world right now. "
             f"Official short description: {desc or 'n/a'}. "
             f"CISA's required action: {action or 'apply vendor updates'}. "
             f"CISA also added {n - 1} other exploited flaw(s) this week. "
             "Write the opening of a weekly briefing: what happened, who should "
             "care, and the calm-but-serious reason a Texas small business should "
             "take five minutes on it. Do not invent version numbers, dates or "
             "CVE IDs beyond what is given.")
    try:
        out = (ai._free_llm_complete(_VOICE, facts, model="", max_tokens=360) or "").strip()
    except Exception:  # noqa: BLE001
        return ""
    # validation: real prose, right subject, no hallucinated markup/links/headers
    if (len(out) < 160 or "http" in out or "#" in out[:3] or "<" in out
            or ("```" in out)):
        return ""
    low = out.lower()
    if not (cve.lower() in low or (vendor and vendor.lower() in low)
            or (product and product.split()[0].lower() in low)):
        return ""
    paras = [p.strip() for p in out.split("\n") if p.strip()][:2]
    return "".join(f"<p>{_html.escape(p)}</p>\n" for p in paras)


def _deterministic_lead(top: dict, n: int, today: date) -> str:
    name = _html.escape(_name(top))
    product = _html.escape((top.get("product") or "it").strip())
    cve = _html.escape(top.get("cveID") or "")
    ransom = (top.get("knownRansomwareCampaignUse") or "").strip().lower() == "known"
    ransom_line = (" It's already being used in ransomware attacks, which is about "
                   "as serious as these get." if ransom else "")
    extra = (f" CISA flagged {n - 1} other actively-exploited flaw"
             f"{'s' if n - 1 != 1 else ''} the same week — the full list is below."
             if n > 1 else "")
    return (
        f"<p>Here's the one that matters this week: <strong>{cve}</strong>, a flaw "
        f"in <strong>{name}</strong>. CISA added it to its "
        f"<strong>Known Exploited Vulnerabilities</strong> list — which is the "
        f"government's way of saying this isn't theoretical, attackers are using "
        f"it on real businesses right now.{ransom_line}</p>\n"
        f"<p>If you run {product} anywhere — or you pay a vendor who does — this is "
        f"a five-minute conversation worth having this week. Patch it, confirm it's "
        f"patched, and move on with your day.{extra} None of this is meant to scare "
        f"you; it's the boring, on-time maintenance that quietly keeps you off the "
        f"news.</p>\n")


def _kev_list_html(kev: list[dict]) -> str:
    rows = []
    for v in kev:
        cve = _html.escape(v.get("cve") or v.get("cveID") or "")
        name = _html.escape(_name({"vendorProject": v.get("vendor") or v.get("vendorProject"),
                                   "product": v.get("product")}))
        added = _html.escape(v.get("added") or v.get("dateAdded") or "")
        due = _html.escape(v.get("due") or v.get("dueDate") or "")
        rows.append(
            f"<li><strong>{cve}</strong> — {name}"
            f'<span class="when">Added {added}'
            + (f" · federal patch deadline {due}" if due else "")
            + "</span></li>")
    return ('<ul class="px-tl">\n' + "\n".join(rows) + "\n</ul>")


def _faq(top: dict) -> list[tuple[str, str]]:
    product = (top.get("product") or "the affected product").strip()
    return [
        ("What is the CISA KEV list, and why does it matter?",
         "It's CISA's catalog of vulnerabilities that are being exploited in the "
         "real world — not just theoretically risky, but actively used in attacks. "
         "If something your business runs shows up on it, patching jumps to the top "
         "of the to-do list."),
        (f"We don't run {product}. Are we fine?",
         "Probably on this specific item — but 'this week's list' changes every "
         "week, and most small businesses don't actually know everything their "
         "vendors run. That's the real gap we close for clients: knowing what you "
         "have before someone else finds it."),
        ("How do we keep up with this without a full-time IT person?",
         "That's literally the job of a managed IT provider. We watch these feeds, "
         "patch what matters, and tell you in plain English when something needs "
         "your attention. You run your business; we run the boring-but-critical "
         "maintenance."),
    ]


def _cta() -> str:
    return ('<div class="pp-cta"><h3>Not sure what your business actually runs?</h3>'
            '<p>Most owners don\'t — and that\'s the gap attackers count on. We\'ll '
            'map what you have, check it against lists like this one, and tell you '
            'in plain English what (if anything) needs attention. Local, since 2013.</p>'
            '<a class="pp-btn" href="/book/">Book a free 15-minute security check →</a>'
            '</div>')


def weekly_post(db: Session | None, now: datetime | None = None) -> dict | None:
    """Assemble the weekly report post dict (same shape as feature_articles)."""
    today = _biz_today(now)
    # Include only the last seven dates. Never recycle the feed's oldest fallback.
    recent = [v for v in _raw_recent(now)
              if re.fullmatch(r"CVE-\d{4}-\d{4,}", str(v.get("cveID")))
              and 0 <= today.toordinal() - (_ordinal(v.get("dateAdded")) or 0) < 7]
    if not recent:
        return None
    top = _pick_top(recent, today)
    n = len(recent)
    y, w = _iso_week(today)
    lead_name = _name(top) or "Active Exploits"
    title = (f"This Week in Cybersecurity: {lead_name} Under Active Attack"
             if n == 1 else
             f"This Week in Cybersecurity: {lead_name} + {n - 1} More Under Active Attack")
    title = title[:115]
    slug = f"this-week-in-cybersecurity-{y}-w{w:02d}"
    # pretty KEV shape for the list
    kev_simple = [{"cve": v.get("cveID"), "vendor": v.get("vendorProject"),
                   "product": v.get("product"), "added": v.get("dateAdded"),
                   "due": v.get("dueDate")} for v in recent]
    lead = _deterministic_lead(top, n, today)
    ransom_n = sum(1 for v in recent
                   if (v.get("knownRansomwareCampaignUse") or "").lower() == "known")
    stats = (
        '<div class="px-stats">\n'
        f'<div class="px-stat"><b>{n}</b><span>flaws CISA confirmed under active '
        f'exploitation this week</span></div>\n'
        f'<div class="px-stat"><b>{ransom_n}</b><span>tied to known ransomware '
        f'campaigns</span></div>\n'
        f'<div class="px-stat"><b>{_html.escape(top.get("cveID") or "")}</b>'
        f'<span>the one to handle first</span></div>\n'
        f'<div class="px-stat"><b>Now</b><span>federal agencies must patch these on '
        f'a deadline — a good bar for everyone</span></div>\n</div>\n')
    body = (
        feature_articles._CSS + "\n"
        + stats
        + '<p>These entries joined the <a href="https://www.cisa.gov/known-exploited-vulnerabilities-catalog">'
        'CISA Known Exploited Vulnerabilities catalog</a> in the seven days ending '
        f"{_html.escape(jp_site._long_date(today))}. The dates below record when CISA "
        "added each entry, not when exploitation began.</p>\n"
        + "<h2>The one that matters most this week</h2>\n"
        + lead
        + "<h2>Everything CISA flagged this week</h2>\n"
        + "<p>These are all being exploited right now. If your business — or a "
        "vendor you rely on — runs any of them, patch is the move:</p>\n"
        + _kev_list_html(kev_simple)
        + "<h2>What a Texas business should actually do</h2>\n"
        '<ul class="px-check">\n'
        "<li>Ask your IT provider (or yourself): do we run any of the products "
        "above, directly or through a vendor? If you're not sure, that's the real "
        "finding.</li>\n"
        "<li>Turn on automatic updates everywhere you can — operating systems, "
        "browsers, website platforms, network gear.</li>\n"
        "<li>Make sure multi-factor authentication is on for email, banking and "
        "remote access. It's the cheapest, highest-impact thing you can do.</li>\n"
        "<li>Keep one working, tested backup you could actually restore from — "
        "offline or in a separate account.</li>\n</ul>\n"
        + _cta())
    excerpt = (f"CISA confirmed {n} vulnerabilit{'y' if n == 1 else 'ies'} under active "
               f"attack this week — led by {lead_name}. What each one is, who's at "
               f"risk, and the four things a Texas small business should do about it.")
    tags = []
    for v in recent[:5]:
        vn = (v.get("vendorProject") or "").strip()
        if vn and vn not in tags:
            tags.append(vn)
    tags = (tags[:4] + ["CISA KEV", "This Week in Cyber"])[:6]
    return {
        "title": title, "slug": slug, "date": today.isoformat(), "html": body,
        "kev_ids": sorted({v["cveID"] for v in recent}),
        "description": excerpt, "excerpt": excerpt,
        "keywords": ("CISA KEV, known exploited vulnerabilities, "
                     + ", ".join(t for t in tags) + ", small business cybersecurity, "
                     "Texas managed IT"),
        "author": "Jordan Polasek", "tags": tags,
        "crumb": "This Week in Cybersecurity", "faq": _faq(top),
        "cta_html": _cta(), "feature": True,
    }


def _pin_from_post(post: dict) -> dict:
    today = date.fromisoformat(post["date"])
    return {
        "url": f"/blog/{post['slug']}.html",
        "title": post["title"],
        "excerpt": post["excerpt"],
        "badge": "THIS WEEK IN CYBERSECURITY",
        "date": post["date"],
        "read": "5 min read",
        "tags": post["tags"],
        "cta": "Read this week's breakdown →",
        "until": (date.fromordinal(today.toordinal() + 21)).isoformat(),
        "iso_week": "%d-%02d" % _iso_week(today),
        "kev_ids": post.get("kev_ids", []),
    }


def _legacy_ids(cfg, previous_url):
    """Read the actual last editions during migration from daily news and pins."""
    archive = jp_site._fetch_file(cfg, "news/index.html")
    if not archive:
        return None
    urls = re.findall(r'/blog/bvtech-news-[a-z0-9-]+(?:\.html)?', archive)
    paths = list(dict.fromkeys(urls))[:3]
    if re.fullmatch(r"/blog/this-week-in-cybersecurity-[a-z0-9-]+\.html", previous_url or ""):
        paths.append(previous_url)
    seen = set()
    for url in paths:
        page = jp_site._fetch_file(cfg, url.lstrip("/").removesuffix(".html") + ".html")
        if not page:
            return None
        seen.update(re.findall(r"\bCVE-\d{4}-\d{4,}\b", page.upper()))
    return seen or None


def ensure_weekly_feature(db: Session, now: datetime | None = None, *, scheduled=False) -> dict:
    """Heartbeat hook. If the pinned feature isn't from the current ISO week,
    generate this week's report, publish it, and re-pin the homepage feature.
    Idempotent per week; safe to call every tick."""
    try:
        today = _biz_today(now)
        want = "%d-%02d" % _iso_week(today)
        conn = secure_config.get_platform(db, FEATURE_PROVIDER)
        cur = dict((conn.config if conn else None) or {})
        if cur.get("iso_week") == want and cur.get("url"):
            return {"ok": True, "status": "current", "week": want}
        previous = set(cur.get("kev_ids") or [])
        if scheduled:
            import os
            if os.environ.get("PULSE_DISABLE_KEV_TICKER"):
                return {"ok": False, "error": "news disabled"}
            cfg = jp_site.get_config(db, "bvtech_news")
            if not cfg.get("configured"):
                return {"ok": False, "error": "news site not connected"}
            if not previous:
                previous = _legacy_ids(cfg, cur.get("url"))
                if previous is None:
                    return {"ok": False, "error": "Editorial hold: prior news unavailable for comparison"}
        post = weekly_post(db, now)
        if not post:
            return {"ok": False, "error": "no KEV data to build a report"}
        if set(post["kev_ids"]).issubset(previous):
            return {"ok": False, "error": "Editorial hold: briefing repeats the same CISA records"}
        res = jp_site.publish(db, post, "bvtech_news")
        if not res.get("ok"):
            return {"ok": False, "error": f"publish failed: {res.get('error')}"}
        pin = _pin_from_post(post)
        secure_config.upsert_platform(db, FEATURE_PROVIDER, "This Week in Cybersecurity",
                                      "Publishing", pin)
        try:
            from . import cloudflare
            cloudflare.purge_urls(db, "bvtech", [jp_site.SITES["bvtech"]["site"] + "/"])
        except Exception:  # noqa: BLE001
            pass
        try:
            from ..models import Notification
            db.add(Notification(client_id=None, target_user_id=None, kind="content",
                                severity="info",
                                message=("\U0001f5de️ This Week in Cybersecurity refreshed: "
                                         + post["title"])[:1000]))
            db.commit()
        except Exception:  # noqa: BLE001
            db.rollback()
        return {"ok": True, "status": "refreshed", "week": want, "url": pin["url"]}
    except Exception as e:  # noqa: BLE001
        try:
            db.rollback()
        except Exception:  # noqa: BLE001
            pass
        return {"ok": False, "error": str(e)[:300]}
