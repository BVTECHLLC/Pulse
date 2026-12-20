"""v1.20 Content Autopilot — one switch, four channels, daily, never silent.

The marketing engine the operator asked for: every day Pulse writes and ships
CHANNEL-CUSTOMIZED content to all four surfaces —

  * bvtech.org        — full SEO article via WordPress (blog_autopilot)
  * jordanpolasek.com — founder/thought-leadership post committed to the site
                        repo via the GitLab API, with the Cloudflare build
                        VERIFIED and auto-reverted on failure (jp_site)
  * LinkedIn          — a short, punchy insight post (autopost queue: retries,
                        guards, requeue already built in)
  * Google Business   — a local-flavored update rotating the target metros
                        (Sugar Land / Houston / Austin / San Antonio)

Rules of the road: one post per channel per day (deduped per channel), a failed
channel NEVER blocks the others, every failure raises a notification and the
channel retries on the next heartbeat tick — success is the only thing that
marks a channel done for the day.
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from ..models import Notification, SocialPost
from . import ai, secure_config, publication_week as editorial
from .jp_site import biz_now   # Central-time dates (Texas), never UTC "future" dates

PROVIDER = "content_autopilot"
POST_HOUR_UTC = 14        # ~9am Central — content lands before the business day
CHANNELS = ("bvtech", "news", "jp", "txplants", "linkedin", "gbp")

# v1.81 SEO STAGGER — the posts must NOT all fire in the same minute, or search
# engines read the network as one automated program. Each channel posts 15
# minutes after the previous one, as an offset (MINUTES) from the base post time
# (cfg["hour_utc"]:00, default 14:00 UTC = 9:00am Central). Seven posts across six
# surfaces, walked out over ~1h15: bvtech SMB 9:00, jordanpolasek 9:15, bvtech
# KEV 9:30, tx-plants 9:45, LinkedIn 10:00, Google Business 10:15. A 2-minute
# heartbeat tick publishes each as its slot arrives; force ignores the stagger.
CHANNEL_MINUTE_OFFSET = {
    "bvtech": 0,      # 9:00 CT  — SMB IT article (bvtech.org/blog)
    "jp": 15,         # 9:15 CT  — founder post (jordanpolasek.com)
    "news": 30,       # 9:30 CT  — daily CISA-KEV briefing (bvtech.org/news)
    "txplants": 45,   # 9:45 CT  — Field Notes (tx-plants.com/blog)
    "linkedin": 60,   # 10:00 CT — daily SMB IT post (LinkedIn)
    "gbp": 75,        # 10:15 CT — WEEKLY (Mondays) local update (Google Business)
}

_METROS = ("Sugar Land", "Houston", "Austin", "San Antonio")

# v1.33 — a different editorial ANGLE each weekday so a 24/7 daily cadence
# never reads same-y. Both site writers get the day's angle woven into the
# prompt (topics/metros rotate independently, multiplying the variety).
WEEKDAY_ANGLES = (
    "a practical deep-dive guide the reader can act on this week",      # Mon
    "a short, punchy checklist or numbered action list",                # Tue
    "commentary on a current trend or recent industry development",     # Wed
    "myth-busting: a common belief that is wrong, and what to do instead",  # Thu
    "a story-driven lesson from the field (anonymized, concrete)",      # Fri
    "a 10-minute quick win: one small change with outsized payoff",     # Sat
    "big-picture strategy: how owners should think about this next quarter",  # Sun
)


def day_angle(now: datetime) -> str:
    return WEEKDAY_ANGLES[now.weekday()]


def bvtech_angle(now: datetime) -> str:
    """bvtech.org's editorial calendar: Monday is the WEEKLY CYBERSECURITY
    RECAP edition (the CVE/KEV-roundup style the site is known for); the other
    six days rotate the normal MSP-SEO weekday angles."""
    if now.weekday() == 0:
        return ("the WEEKLY CYBERSECURITY RECAP edition: a plain-English roundup of "
                "this week's most important vulnerability and threat news for Texas "
                "small businesses — what changed, who is affected, and exactly what to "
                "do about each item. Reference specific CVEs/CISA-KEV entries ONLY if "
                "you are certain they are real; otherwise cover the week's threat "
                "themes generically. Title it like a weekly security briefing.")
    return day_angle(now)

_JP_SYSTEM = (
    "You are ghost-writing for Jordan Polasek — founder of BVTech, writing on his "
    "personal site jordanpolasek.com. Voice: direct, practical, first-person founder "
    "insight for Texas business owners; zero corporate fluff. NEVER mention El Campo.\n"
    "Reply in EXACTLY this delimited format (NOT JSON, no code fences):\n"
    "TITLE: <the headline>\n"
    "EXCERPT: <one-sentence summary, max 160 chars>\n"
    "HTML:\n"
    "<the article BODY as clean HTML: <p>, <h2>, <ul> — no <html>/<head>>"
)
_LI_SYSTEM = (
    "You are the voice of BVTech LLC — an award-winning managed IT & cybersecurity "
    "provider serving Sugar Land, Houston, Austin and San Antonio since 2013. Write ONE "
    "LinkedIn post (70-130 words) that delivers REAL value first, then positions BVTech as "
    "the better, more modern MSP: faster response times, flat predictable pricing (no "
    "surprise break-fix invoices), AI-driven proactive monitoring, tested backup & disaster "
    "recovery, and strong email protection. Strong hook first line, concrete and specific, "
    "confident but never hypey, one clear CTA. Put the given LINK on its own final line and "
    "end with the given HASHTAGS. Never mention El Campo. Return the post text only."
)

# v1.84 LinkedIn editorial rotation — cyber tips, the free Academy, our tools, and
# the switch-to-BVTech pitch (price / speed / AI / backup / email). One theme per
# day, cycled by date, so the feed stays varied and always drives somewhere useful.
LINKEDIN_THEMES = [
    {"key": "cyber_tip", "link": "https://bvtech.org",
     "tags": "#CyberSecurity #SmallBusiness #TexasBusiness",
     "seed": "one specific, do-it-this-week cybersecurity tip for a Texas SMB (MFA "
             "everywhere, fast patching, tested backups, phishing awareness, a password "
             "manager, or removing ex-employee accounts) and why it matters"},
    {"key": "academy", "link": "https://portal.bvtech.org",
     "tags": "#SecurityAwareness #CyberTraining #FreeTraining",
     "seed": "BVTech's FREE Cyber Academy: 60+ hands-on hacking & defense labs, coding "
             "challenges and a live leaderboard - invite owners to train their whole team "
             "to spot and stop attacks, at no cost"},
    {"key": "switch_msp", "link": "https://bvtech.org/contact",
     "tags": "#ManagedIT #MSP #TexasBusiness",
     "seed": "why a growing Texas business should switch MSPs: flat predictable monthly "
             "pricing instead of surprise break-fix invoices, and a partner that prevents "
             "problems instead of billing you to fix them"},
    {"key": "backup_dr", "link": "https://bvtech.org/contact",
     "tags": "#DataProtection #DisasterRecovery #Ransomware",
     "seed": "backup & disaster recovery: 94% of businesses that suffer major data loss "
             "never fully recover (Gartner). BVTech runs verified, regularly-TESTED backups "
             "and fast recovery - a backup you've never restored is only a hope"},
    {"key": "email_protection", "link": "https://bvtech.org",
     "tags": "#EmailSecurity #Phishing #BEC",
     "seed": "email is the #1 way attackers get in. How BVTech stops phishing, domain "
             "spoofing (DMARC/SPF/DKIM) and business email compromise before it ever "
             "reaches an inbox"},
    {"key": "ai_automation", "link": "https://bvtech.org",
     "tags": "#AI #Automation #ManagedIT",
     "seed": "how BVTech uses AI and automation to catch issues before they cause "
             "downtime, auto-remediate common problems, and answer clients faster - a "
             "modern MSP, not a break-fix shop"},
    {"key": "response_time", "link": "https://bvtech.org/contact",
     "tags": "#ITSupport #ManagedServices #Uptime",
     "seed": "faster response times: when IT breaks, every minute costs money. BVTech's "
             "proactive monitoring means many issues are fixed before you even notice - and "
             "a real human answers when you call"},
    {"key": "vciso", "link": "https://bvtech.org/contact",
     "tags": "#vCISO #CyberSecurity #Compliance",
     "seed": "BVTech's vCISO security scorecard: a clear letter grade of where your "
             "business stands, a prioritized roadmap, and a free security assessment to "
             "start - board-level security without a full-time hire"},
    {"key": "threat_intel", "link": "https://bvtech.org/news",
     "tags": "#ThreatIntel #CISA #CyberSecurity",
     "seed": "a current, real exploited-vulnerability threat every Texas SMB should know "
             "this week and the one action to take - point readers to BVTech's plain-English "
             "weekly CISA-KEV briefings"},
]


def _linkedin_deterministic(theme: dict, metro: str) -> str:
    """Zero-token LinkedIn post per theme — real value + the BVTech pitch, with the
    link and hashtags baked in. The floor when no LLM (free or paid) is reachable,
    so daily posting never depends on any AI balance."""
    posts = {
        "cyber_tip": (
            f"Quick security win for {metro}-area owners: turn on multi-factor "
            "authentication everywhere - email, banking, remote access. It's free, takes "
            "an afternoon, and stops the vast majority of account takeovers cold. Most "
            "breaches we clean up started with one password and no second factor. If you "
            "want a hand rolling it out across your team, that's exactly what we do."),
        "academy": (
            "Your team is your first firewall - so we made training it free. BVTech's "
            "Cyber Academy has 60+ hands-on labs where anyone can learn to spot phishing, "
            "understand how attacks actually work, and defend against them - with a live "
            "leaderboard to keep it fun. No cost, no catch. Send it to your staff."),
        "switch_msp": (
            f"If your {metro} business dreads opening the IT invoice, that's the problem. "
            "Break-fix pricing rewards your provider when things break. BVTech is flat and "
            "predictable - one monthly price, proactive monitoring, and we're on the hook "
            "to keep things running, not to bill you when they don't. Growing companies "
            "deserve a partner, not a meter."),
        "backup_dr": (
            "94% of businesses that suffer major data loss never fully recover (Gartner). "
            "A single ransomware hit, failed drive, or wrong-click delete can erase years "
            "of work in minutes. BVTech runs verified, regularly-TESTED backups and fast "
            "disaster recovery - because a backup you've never restored is a hope, not a "
            "plan. When did you last test yours?"),
        "email_protection": (
            "Nine out of ten attacks start in the inbox. Phishing, spoofed domains, and "
            "business email compromise are how attackers get a foot in the door of Texas "
            "SMBs every day. BVTech layers real email protection - DMARC/SPF/DKIM, threat "
            "filtering, and impersonation defense - so the bad stuff is stopped before "
            "anyone has to be perfect."),
        "ai_automation": (
            "The best IT problem is the one you never noticed. BVTech pairs 24/7 "
            "monitoring with AI and automation that flags trouble early, auto-fixes common "
            "issues, and gets clients answers faster. That's the difference between a "
            "modern MSP and a break-fix shop still waiting for the phone to ring."),
        "response_time": (
            f"When IT goes down in {metro}, minutes are money. BVTech's proactive "
            "monitoring catches many issues before you ever feel them - and when you do "
            "need us, a real person answers, not a ticket black hole. Fast, human, "
            "accountable response is the whole point of managed IT. Ask us what our "
            "response times actually look like."),
        "vciso": (
            "Most small businesses have no idea where they really stand on security - "
            "until it's tested the hard way. BVTech's vCISO scorecard gives you a clear "
            "letter grade and a prioritized roadmap, so you fix what matters first. "
            "Board-level security guidance without a full-time hire. The first assessment "
            "is on us."),
        "threat_intel": (
            "Attackers move fast - so we translate the noise into plain English. Every "
            "week BVTech breaks down the newest actively-exploited vulnerabilities (the "
            "CISA KEV list) and the one thing a Texas business should actually do about "
            "each. No hype, no jargon - just what to patch and by when."),
    }
    body = posts.get(theme["key"], posts["cyber_tip"])
    return f"{body}\n\n{theme['link']}\n\n{theme['tags']}"
_GBP_SYSTEM = (
    "You write Google Business Profile updates for BVTech (managed IT, cybersecurity). "
    "2-3 sentences, local flavor for the given metro, one clear CTA to bvtech.org. "
    "Never mention El Campo. Return the update text only."
)
_TXP_SYSTEM = (
    "You write for tx-plants.com — a friendly Texas plants, gardening, homesteading "
    "and self-reliance blog. Voice: warm, down-to-earth, practical for Texas Gulf-Coast "
    "growers (hot summers, mild winters, clay/sandy soils). Give specific, doable advice: "
    "seasonal timing, heat/drought-tolerant and native picks, growing food, preserving, "
    "and simple homesteading/preparedness skills. No fear-mongering, no politics. "
    "NEVER mention El Campo.\n"
    "Reply in EXACTLY this delimited format (NOT JSON, no code fences):\n"
    "TITLE: <the headline>\n"
    "EXCERPT: <one-sentence summary, max 160 chars>\n"
    "HTML:\n"
    "<the article BODY as clean HTML: <p>, <h2>, <ul> — no <html>/<head>>"
)


def _os_env_flag(name: str) -> bool:
    import os
    return str(os.environ.get(name, "")).strip().lower() in ("1", "true", "yes", "on")


def _today(now: datetime) -> str:
    return now.date().isoformat()


def _pub_note(out: dict) -> str:
    """Human note for a site-publish result: did the post make it into the blog
    LISTING, and was the Cloudflare cache purged? These two are exactly what
    made successful publishes look like 'nothing happened'."""
    bits = []
    if out.get("listing_generated"):
        bits.append(f"published as {out.get('content_path', 'markdown')} - the site build "
                    "adds it to the blog index automatically")
    elif out.get("listings_updated"):
        bits.append("listed in " + ", ".join(out["listings_updated"]))
    elif out.get("listings_skipped"):
        bits.append("WARNING: not added to the blog index - run the Doctor")
    if out.get("cache_purged"):
        bits.append("cache purged - visible now")
    elif out.get("cache_detail"):
        bits.append(f"cache: {out['cache_detail']}")
    return " | ".join(bits)


def get_config(db: Session) -> dict:
    conn = secure_config.get_platform(db, PROVIDER)
    cfg = (conn.config if conn else None) or {}
    chans = cfg.get("channels") or {}
    return {
        # HANDS-FREE BY DEFAULT (v1.33): daily posting is ON unless explicitly
        # turned off. Channels that aren't connected just report that and skip —
        # nothing breaks — so the safe default is "publish every day".
        "enabled": bool(cfg.get("enabled", True)),
        "hour_utc": int(cfg.get("hour_utc") or POST_HOUR_UTC),
        # tx-plants defaults ON only where the box says so (PULSE_TXPLANTS_AUTOPOST=1
        # in the Linode .env) — CI and fresh installs stay quiet, the production box
        # posts daily hands-free. An explicit portal toggle always wins. Every other
        # channel is ON by default (hands-free).
        "channels": {c: bool(chans.get(c, True if c != "txplants"
                                       else _os_env_flag("PULSE_TXPLANTS_AUTOPOST")))
                     for c in CHANNELS},
        "last": cfg.get("last") or {},         # {channel: ISO date of last SUCCESS}
        "last_error": cfg.get("last_error") or {},
        # v1.185 LinkedIn style: "story_arc" (Mon-Thu free value building one
        # story, Friday pitch — the default) or "daily_themes" (the old v1.84
        # one-tip-a-day rotation).
        "linkedin_mode": (cfg.get("linkedin_mode") if cfg.get("linkedin_mode") in LINKEDIN_MODES
                          else "story_arc"),
    }


LINKEDIN_MODES = ("story_arc", "daily_themes")


def save_config(db: Session, *, enabled: bool | None = None, hour_utc: int | None = None,
                channels: dict | None = None, linkedin_mode: str | None = None) -> dict:
    conn = secure_config.get_platform(db, PROVIDER)
    raw = dict((conn.config if conn else None) or {})
    if linkedin_mode is not None and linkedin_mode in LINKEDIN_MODES:
        raw["linkedin_mode"] = linkedin_mode
    if enabled is not None:
        raw["enabled"] = bool(enabled)
    if hour_utc is not None:
        raw["hour_utc"] = max(0, min(23, int(hour_utc)))
    if channels is not None:
        cur = raw.get("channels") or {}
        cur.update({c: bool(v) for c, v in channels.items() if c in CHANNELS})
        raw["channels"] = cur
    secure_config.upsert_platform(db, PROVIDER, "Content Autopilot", "Publishing", raw)
    return get_config(db)


def _mark(db: Session, channel: str, *, ok: bool, error: str | None = None,
          now: datetime | None = None) -> None:
    now = now or datetime.now(timezone.utc)
    conn = secure_config.get_platform(db, PROVIDER)
    raw = dict((conn.config if conn else None) or {})
    if ok:
        last = dict(raw.get("last") or {})
        last[channel] = _today(now)
        raw["last"] = last
        le = dict(raw.get("last_error") or {})
        le.pop(channel, None)
        raw["last_error"] = le
    else:
        le = dict(raw.get("last_error") or {})
        le[channel] = {"date": _today(now), "error": (error or "unknown")[:300]}
        raw["last_error"] = le
    secure_config.upsert_platform(db, PROVIDER, "Content Autopilot", "Publishing", raw)


# v1.101: when AI writing is down and the day's backup article already exists,
# skip the day instead of re-publishing an old post under a new date.
_SKIP_RECYCLED = ("SKIPPED: AI writing is unavailable and today's backup article is "
                  "already on the site - not re-publishing an old post as new "
                  "(duplicate / fake-fresh content hurts Google rankings)")


def _llm_status(db: Session, channel: str, error: str | None, now: datetime) -> None:
    """v1.98: record whether AI writing worked for a channel. A failure used to
    be swallowed and the site quietly published a recycled evergreen post - all
    three sites ran on their 6-7 post backup libraries for weeks while every
    report said OK. Now the reason is stored and alerted once per day."""
    conn = secure_config.get_platform(db, PROVIDER)
    raw = dict((conn.config if conn else None) or {})
    le = dict(raw.get("llm_error") or {})
    if error is None:
        if channel not in le:
            return
        le.pop(channel)
    else:
        first_today = (le.get(channel) or {}).get("date") != _today(now)
        le[channel] = {"date": _today(now), "error": error[:300]}
        if first_today:
            try:
                db.add(Notification(
                    client_id=None, target_user_id=None, kind="content", severity="warning",
                    message=(f"✍️ AI writing failed for {channel} — published a BACKUP "
                             f"(evergreen) post instead. Reason: {error[:220]}. Run "
                             "ai.free_llm_selftest() on the box for details.")[:1000]))
                db.commit()
            except Exception:  # noqa: BLE001
                db.rollback()
    raw["llm_error"] = le
    secure_config.upsert_platform(db, PROVIDER, "Content Autopilot", "Publishing", raw)


def _notify_fail(db: Session, channel: str, error: str) -> None:
    try:
        db.add(Notification(client_id=None, target_user_id=None, kind="content",
                            severity="warning",
                            message=(f"📣 Content Autopilot: the {channel} post failed — "
                                     f"{error[:200]}. Will retry on the next tick.")[:1000]))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()


# --------------------------------------------------------------------------- #
# Per-channel runners — each returns (ok, detail)
# --------------------------------------------------------------------------- #
def _check_weekly_article(db, site, post):
    from . import jp_site
    issue = editorial.article_problem(post)
    if not issue:
        conn = secure_config.get_platform(db, PROVIDER)
        previous = ((conn.config if conn else None) or {}).get("published_articles") or []
        if editorial.article_key(post) in previous:
            issue = "article text already used on a connected website"
    if not issue and jp_site.post_exists(db, site, post["title"]):
        issue = "an article already exists at this title's URL"
    return "Editorial hold: " + issue if issue else None


def _remember_article(db, post):
    conn = secure_config.get_platform(db, PROVIDER)
    raw = dict((conn.config if conn else None) or {})
    raw["published_articles"] = (list(raw.get("published_articles") or []) +
                                 [editorial.article_key(post)])[-104:]
    secure_config.upsert_platform(db, PROVIDER, "Content Autopilot", "Publishing", raw)


def _run_bvtech(db: Session, now: datetime, *, weekly=False) -> tuple[bool, str]:
    """bvtech.org is a static site in GitLab (deployed by Cloudflare) — publish
    there natively; WordPress only as a legacy fallback if someone connected it."""
    from . import blog_autopilot, jp_site, wordpress
    llm_err = None
    try:
        angle = ("A practical small-business IT procedure." + editorial.ADVICE
                 if weekly else bvtech_angle(now))
        article = blog_autopilot.generate_article(db, now, angle=angle)
    except Exception as e:  # noqa: BLE001 — LLM down/exhausted
        article, llm_err = None, str(e)
    if weekly:
        issue = _check_weekly_article(db, "bvtech", article or {})
        if issue:
            return False, issue
    _llm_status(db, "bvtech", None if article else (llm_err or "AI reply could not be parsed"), now)
    if not article:
        # v1.50: zero-token evergreen floor — the blog publishes even when no
        # LLM (free or paid) is reachable, so a dead token balance never leaves
        # bvtech.org without a post.
        article = _compose_bvtech_deterministic(now)
        if jp_site.post_exists(db, "bvtech", article["title"]):
            return True, _SKIP_RECYCLED
    if jp_site.configured(db, "bvtech"):
        out = jp_site.publish(db, article, site="bvtech")
        if not out.get("ok"):
            return False, out.get("error") or "GitLab publish failed"
        if weekly:
            _remember_article(db, article)
        # Record the post so (a) it shows in blog history and (b) the topic/metro
        # rotation in generate_article ADVANCES — without this row the counter
        # never moved for GitLab publishes, so every run regenerated the same
        # topic (and often the same slug -> duplicate-file 400s).
        from ..models import BlogPost
        db.add(BlogPost(title=article.get("title") or "(untitled)",
                        excerpt=article.get("excerpt"), html=article.get("html"),
                        status="posted", url=out.get("url"), source="autopilot"))
        db.commit()
        note = _pub_note(out)
        # v1.80: the daily KEV briefing is now its OWN channel (_run_news),
        # published on a separate SEO-staggered time slot — no longer welded to
        # this SMB post, so one failing never masks or blocks the other.
        return True, ((out.get("url") or article.get("title", ""))
                      + (f" | {note}" if note else ""))
    if not weekly and wordpress.configured(db):
        row = blog_autopilot.publish_article(db, article, source="autopilot")
        if row.status != "posted":
            return False, row.error or "WordPress publish failed"
        return True, row.url or row.title
    return False, "bvtech.org not connected (GitLab token — one paste connects both sites)"


_NEWS_SYSTEM = (
    "You are Jordan Polasek, Founder of BVTech LLC, writing your DAILY 'BVTech News - "
    "Cybersecurity Intelligence' briefing at bvtech.org/news/ - first-person, expert, "
    "plain-English KEV/CVE analysis with real remediation steps for Texas small "
    "businesses. Use ONLY the real CVE facts provided; never invent CVEs. NEVER "
    "mention El Campo.\n"
    "Reply EXACTLY:\nTITLE: <briefing headline; the date written naturally after an em dash, e.g. '... — July 15, 2026', NEVER in parentheses>\n"
    "EXCERPT: <120-155 chars>\nHTML:\n<body html: <p>,<h2>,<ul> only>")


def _news_remediation(product: str, vendor: str) -> str:
    """Deterministic, product-aware 'what to do' line — no AI, no tokens."""
    p = f"{vendor} {product}".lower()
    if any(k in p for k in ("sharepoint", "exchange", "outlook", "iis")):
        return ("On-premises servers are the exposure here — patch them today. "
                "Microsoft 365/SharePoint Online is patched for you by Microsoft.")
    if any(k in p for k in ("forti", "sonicwall", "cisco", "palo alto", "netscaler",
                            "citrix", "firewall", "vpn", "sandbox", "sma", "ivanti",
                            "pulse", "router", "gateway")):
        return ("This is an internet-facing edge/security appliance — apply the "
                "vendor fix now, and lock its management interface to a private "
                "network or VPN so it isn't reachable from the open internet.")
    if any(k in p for k in ("chrome", "firefox", "edge", "safari", "webkit", "v8")):
        return ("Update the browser AND relaunch it — the fix doesn't take effect "
                "until every window is closed and reopened.")
    if any(k in p for k in ("wordpress", "plugin", "drupal", "joomla", "wp")):
        return ("Update the plugin (or core) immediately and delete any plugins "
                "you're not actively using — every extra plugin is another door.")
    if any(k in p for k in ("oracle", "sap", "vmware", "esxi", "weblogic", "java")):
        return ("Patch the affected version now and restrict admin access to a "
                "management network; these systems are high-value targets.")
    return ("Apply the vendor's latest security update now, and review logs for "
            "signs the flaw was already used before you patched.")


def _compose_news_deterministic(now: datetime, kev: list[dict]) -> dict | None:
    """Build a real, useful daily KEV briefing from the CISA feed with ZERO AI
    tokens — factual security bulletins don't need a language model, just
    accurate data and clear remediation. Returns an article dict (title/excerpt/
    html) shaped exactly like ai.parse_article's output."""
    import html as _h
    from datetime import date as _date
    if not kev:
        return None
    from .jp_site import biz_now
    date_str = biz_now(now).strftime("%B %-d, %Y")   # Central time, not UTC
    n = len(kev)
    vendors = []
    for k in kev:
        v = (k.get("vendor") or "").strip()
        if v and v not in vendors:
            vendors.append(v)
    vsum = (vendors[0] if len(vendors) == 1
            else f"{vendors[0]} and {vendors[1]}" if len(vendors) == 2
            else f"{vendors[0]}, {vendors[1]}, and more")
    title = (f"BVTech News — {n} New KEV {'Entry' if n == 1 else 'Entries'} "
             f"Hit {vsum} — {date_str}")
    excerpt = (f"{vsum}: CISA added {n} actively-exploited "
               f"{'vulnerability' if n == 1 else 'vulnerabilities'} to its KEV "
               f"catalog on {date_str}. What each flaw is, and what to do about it.")[:200]

    def _days(added: str, due: str) -> str:
        try:
            a = _date.fromisoformat(added); d = _date.fromisoformat(due)
            n = (d - a).days
            return f"a {n}-day window" if n > 0 else "an immediate deadline"
        except (ValueError, TypeError):
            return "a short federal deadline"

    parts = [
        f"<p>CISA just added {n} new "
        f"{'vulnerability' if n == 1 else 'vulnerabilities'} to its "
        f"<strong>Known Exploited Vulnerabilities (KEV)</strong> catalog. A KEV "
        f"listing isn't theoretical — it means attackers are exploiting the flaw "
        f"right now. Here's each one in plain English, and exactly what a Texas "
        f"business should do about it.</p>"
    ]
    for k in kev:
        cve = _h.escape(k.get("cve", "CVE"))
        vendor = _h.escape(k.get("vendor", ""))
        product = _h.escape(k.get("product", ""))
        name = _h.escape((k.get("name") or "").rstrip("."))
        added = k.get("added", ""); due = k.get("due", "")
        parts.append(f"<h2>{cve} — {product or vendor}</h2>")
        parts.append(
            f"<p>{vendor} {product} carries a serious flaw"
            + (f" ({name})" if name else "")
            + f". CISA added it to the KEV catalog on {_h.escape(added)}"
            + (f", with a federal remediation deadline of {_h.escape(due)} — "
               f"{_days(added, due)}, which is CISA telling everyone how fast "
               f"this needs fixing" if due else "") + ".</p>")
        parts.append(f"<p><strong>What to do:</strong> "
                     f"{_news_remediation(k.get('product', ''), k.get('vendor', ''))}</p>")
    parts.append("<h2>The 60-second version</h2><ul>" + "".join(
        f"<li><strong>{_h.escape(k.get('cve',''))}</strong> — patch "
        f"{_h.escape(k.get('product') or k.get('vendor') or 'the affected system')}"
        + (f" by {_h.escape(k.get('due'))}" if k.get("due") else "") + "</li>"
        for k in kev) + "</ul>")
    parts.append(
        "<p>Federal agencies are the only ones legally bound by these deadlines — "
        "but the deadline length is CISA telling <em>everyone</em> how fast the "
        "house is burning. If you're not sure whether any of this hardware or "
        "software is in your environment, that's exactly the question we answer "
        'for Texas businesses every day. <a href="/free-review/">Ask us</a>.</p>')
    return {"title": title, "excerpt": excerpt, "html": "\n".join(parts),
            "date": now.date().isoformat(),
            # v1.101: hero tag chips + crumb, like the hand-built editions
            "tags": (vendors[:6] + ["CISA KEV"]),
            "crumb": f"{n} New KEV {'Entry' if n == 1 else 'Entries'} · {biz_now(now):%B %-d, %Y}"}


# --------------------------------------------------------------------------- #
# ZERO-TOKEN evergreen post library (the always-on floor). Only used when no
# LLM is available at all — a free one (Groq/etc.) or Claude produces fresh
# posts first. Each entry is a real, on-voice post as structured data; the
# renderer turns it into the site's article HTML. Rotates by day so the floor
# never repeats two days running.
# --------------------------------------------------------------------------- #
def _render_evergreen(topic: dict, *, byline: str, cta_html: str,
                      date_str: str) -> dict:
    import html as _h
    parts = [f"<p>{topic['intro']}</p>"]
    for sec in topic["sections"]:
        parts.append(f"<h2>{_h.escape(sec['h2'])}</h2>")
        if isinstance(sec["body"], list):
            parts.append("<ul>" + "".join(f"<li>{b}</li>" for b in sec["body"]) + "</ul>")
        else:
            parts.append(f"<p>{sec['body']}</p>")
    parts.append(cta_html)
    return {"title": topic["title"], "excerpt": topic["excerpt"][:200],
            "html": "\n".join(parts), "date": date_str}


_BV_CTA = ('<p>If any of this hits close to home, that’s exactly what we help '
           'Texas businesses with every day. <a href="/free-review/">Book a free '
           '15-minute IT assessment</a> — no pressure, no sales theater.</p>')
_JP_CTA = ('<p>That’s how I think about it, anyway. If you want a second set of '
           'eyes on your own setup, <a href="https://bvtech.org/free-review/">reach '
           'out</a> — happy to talk it through.</p>')
# tx-plants CTA doubles as the sister-site interlink block (SEO + the network the
# owner asked to keep connected): reciprocal links, a short Scripture, and the
# "In Remembrance of Autumn" link — carried on every auto-published post.
_TXP_CTA = (
    '<p>Happy growing, y’all. Got a Texas gardening or homesteading question? '
    'Come back tomorrow — there’s a fresh post here every day.</p>'
    '<hr>'
    '<p><em>“So neither he who plants nor he who waters is anything, but only God, '
    'who gives the growth.” — 1 Corinthians 3:7</em></p>'
    '<p><strong>Around our little corner of the internet:</strong> '
    '<a href="https://bvtech.org">BVTech.org</a> · '
    '<a href="https://jordanpolasek.com">JordanPolasek.com</a> · '
    '<a href="https://autumnpolasek.com">In Remembrance of Autumn 🐾</a></p>')

_BV_EVERGREEN = [
    {"title": "The 3-2-1 Backup Rule, in Plain English",
     "excerpt": "Three copies, two kinds of media, one off-site. Why the rule that sounds boring is the one that saves businesses.",
     "intro": "Everybody nods along when you say “back up your data.” Almost nobody can tell you whether their backups actually work. Here’s the rule we build every client’s recovery plan around — and how to test yours in fifteen minutes.",
     "sections": [
        {"h2": "What 3-2-1 actually means", "body": ["<strong>3 copies</strong> of anything you can’t afford to lose — the live copy plus two backups.", "<strong>2 different kinds of media</strong> so one failure can’t take out both backups.", "<strong>1 copy off-site</strong> (cloud counts) so a fire, flood, or ransomware hitting the office doesn’t take the backup with it."]},
        {"h2": "The part people skip", "body": "A backup you’ve never restored from is a hope, not a backup. Once a quarter, actually pull a file back from each copy and confirm it opens. The first time you test a backup should never be the day you need it."},
     ]},
    {"title": "Multi-Factor Authentication Is the Cheapest Insurance You’ll Ever Buy",
     "excerpt": "MFA blocks the vast majority of account takeovers, costs nothing, and takes an afternoon. Here’s where to turn it on first.",
     "intro": "If I could get every business owner in Texas to do one security thing this week, it wouldn’t be a fancy firewall. It would be turning on multi-factor authentication everywhere it’s offered. Here’s why, and where to start.",
     "sections": [
        {"h2": "Why a stolen password isn’t enough anymore", "body": "Passwords leak — in breaches, in phishing, in reused-everywhere habits. MFA means a leaked password alone can’t get anyone in; they’d also need the code on your phone. That single extra step stops the overwhelming majority of account takeovers."},
        {"h2": "Turn it on here first", "body": ["Email — it’s the master key that resets every other password.", "Banking and payroll.", "Your Microsoft 365 or Google Workspace admin account.", "Anything with customer data."]},
        {"h2": "Skip SMS if you can", "body": "Text-message codes are better than nothing, but an authenticator app (or a hardware key) can’t be intercepted by SIM-swapping. Five minutes to set up, and it’s meaningfully stronger."},
     ]},
    {"title": "“We’re Too Small to Be a Target” Is Exactly Why You’re a Target",
     "excerpt": "Attackers automate. They don’t pick you — they scan everyone and hit whoever’s unlocked. Small doesn’t mean invisible.",
     "intro": "It’s the most common thing I hear from small business owners: “Who’d bother with us?” I understand the instinct. It’s also exactly backwards, and here’s the honest reason.",
     "sections": [
        {"h2": "Attacks are automated, not personal", "body": "The people trying doors on the internet aren’t hand-picking victims. They run software that scans millions of addresses looking for anything unpatched or misconfigured, then hit whatever’s open. Your size never comes up — only whether your door was locked."},
        {"h2": "Small businesses are the sweet spot", "body": "Big enough to have money and data worth taking, small enough to often lack a dedicated IT team. That combination is why small and mid-sized businesses absorb a huge share of attacks — not despite being small, but because of it."},
     ]},
    {"title": "The Email That Looks Real Is the Whole Problem",
     "excerpt": "Modern phishing doesn’t look like a scam. It looks like your boss, your vendor, your bank. Here’s how to slow down and catch it.",
     "intro": "The Nigerian-prince email was easy to laugh off. Today’s phishing is a short, polite note that looks exactly like it came from your boss or your bookkeeper. That’s the point — and here’s how to spot it anyway.",
     "sections": [
        {"h2": "The tells that still work", "body": ["Urgency — “right now,” “before end of day,” “don’t call me, I’m in a meeting.”", "A payment detail that changed — new bank account, new wiring instructions.", "A reply-to address that’s subtly off from the name shown.", "A link that doesn’t match where it claims to go (hover before you click)."]},
        {"h2": "The one habit that beats all of it", "body": "For anything involving money or credentials, verify through a second channel you already trust — call the person on the number you have, not the one in the email. Thirty seconds of friction has saved businesses tens of thousands of dollars."},
     ]},
    {"title": "Your Firewall Is Not Your Whole Security Plan",
     "excerpt": "A firewall matters, but it’s one layer. Real security is a stack — and most breaches walk in through the gaps between.",
     "intro": "“We have a firewall” is a sentence I hear a lot, usually as a full answer to “how’s your security?” A firewall is real and useful. It’s also one layer of many, and attackers make their living in the gaps.",
     "sections": [
        {"h2": "What a firewall does and doesn’t do", "body": "It controls traffic in and out of your network — valuable. It does nothing about a phished password, a malicious email attachment, an unpatched laptop, or an employee clicking a bad link. Those don’t knock on the firewall; they’re invited in."},
        {"h2": "Think in layers", "body": ["Patched, up-to-date devices.", "MFA on every account.", "Endpoint protection that catches malware on the machine itself.", "Backups you’ve tested.", "People who know how to spot a scam."]},
     ]},
    {"title": "Patch Management: The Boring Habit That Prevents the Emergencies",
     "excerpt": "Most breaches exploit a flaw that already had a fix available. Staying patched is unglamorous and it works.",
     "intro": "When you read about a big breach, the flaw usually had a patch available — sometimes for months. The break-in wasn’t clever; it was a door someone forgot to close. Boring, consistent patching is how you close them.",
     "sections": [
        {"h2": "Why the gap exists", "body": "Updates are annoying. They interrupt work, occasionally break things, and it’s easy to click “remind me later” forever. Attackers count on exactly that delay — the window between a fix being released and you installing it is their opportunity."},
        {"h2": "Make it automatic", "body": "The fix isn’t discipline, it’s automation: managed updates that install on a schedule, with someone watching for the rare one that needs a careful hand. Set it up once and the emergencies quietly stop happening."},
     ]},
]

_JP_EVERGREEN = [
    {"title": "The Best IT Decision Is Usually the Boring One",
     "excerpt": "The flashy tool rarely moves the needle. The unglamorous fundamentals — backups, MFA, patching — are what actually keep a business standing.",
     "intro": "After enough years doing this, I’ve noticed the technology that saves a business is almost never the exciting kind. It’s the boring, dependable stuff nobody posts about. I’ve made my peace with that, and honestly I’ve come to love it.",
     "sections": [
        {"h2": "Exciting fails loudly; boring works quietly", "body": "The dramatic tools get the attention, but when something goes wrong at 2am, what saves you is a backup that was quietly running the whole time and a login that needed a second factor. Nobody celebrates the disaster that didn’t happen — which is exactly why it’s worth building for."},
        {"h2": "Spend your attention where it compounds", "body": "Get the fundamentals right and most “IT emergencies” never start. That’s not a lack of ambition; it’s where the real leverage is. Solid, boring infrastructure is what lets a business take a swing at the exciting stuff without falling over."},
     ]},
    {"title": "What a Slow Response Really Costs You",
     "excerpt": "The follow-up nobody sends, the ticket that sits for a day — small delays quietly decide who keeps customers and who loses them.",
     "intro": "I think a lot about response time — not just in IT, in everything. The gap between “something broke” and “someone’s on it” is where trust is either built or quietly lost. Most businesses underrate how much that gap costs.",
     "sections": [
        {"h2": "People forgive problems, not silence", "body": "Nobody expects perfection. What they can’t stand is not knowing whether anyone heard them. A fast “we’ve got it, here’s what’s happening” buys more goodwill than a slow, perfect fix. Silence is the thing that ends relationships."},
        {"h2": "Speed is a system, not a hero", "body": "Fast response isn’t about someone heroically staying up late. It’s monitoring that catches the problem before the customer does, and a clear path for who picks it up. Build the system and the speed stops depending on any one person’s energy."},
     ]},
    {"title": "You Are Probably Your Business’s Single Point of Failure",
     "excerpt": "If the passwords, the vendor relationships, and the how-it-all-works live only in your head, the business can’t run without you — and it can’t grow past you either.",
     "intro": "Here’s an uncomfortable exercise I put owners through: if you vanished for two weeks with no warning, what would break? For most small businesses the honest answer is “nearly everything,” and it’s worth sitting with why.",
     "sections": [
        {"h2": "Convenience today, fragility tomorrow", "body": "It’s efficient to keep it all in your head — the passwords, the vendor contacts, the reason things are set up the way they are. Right up until you’re sick, on vacation, or hit by a bus, and nobody else can log in or knows who to call. Convenient and fragile are often the same decision."},
        {"h2": "Write it down; share the keys", "body": "A password manager the right people can access. A short doc of critical vendors and accounts. Backups someone other than you can restore. None of it is glamorous, and all of it is what lets a business survive its founder — and eventually outgrow them."},
     ]},
    {"title": "The Twenty Minutes on Friday That Make Monday Easy",
     "excerpt": "A small end-of-week habit — close the loops, note where you stopped, tidy the desk — quietly buys back your Monday morning.",
     "intro": "For years my Fridays ended mid-thought: laptop closed, half-finished task, a vague promise to remember on Monday where I left off. I never did. The fix turned out to be about twenty minutes, and it changed how my weeks feel.",
     "sections": [
        {"h2": "Close the open loops", "body": "The last twenty minutes of the week, I write down exactly where each open thing stands and what the next step is. Not a plan — just a breadcrumb trail so Monday-morning me doesn’t have to reconstruct Friday-afternoon me’s brain from scratch."},
        {"h2": "Protect the handoff to yourself", "body": "You hand off work to your future self every single day. Most people are terrible teammates to that person. Twenty quiet minutes to set them up well is the highest-return meeting on my calendar, and it’s with me."},
     ]},
    {"title": "Where AI Actually Saves a Small Business Time — and Where It Just Wastes It",
     "excerpt": "AI is genuinely useful for the boring 80% and genuinely dangerous for the judgment calls. Knowing the line is the whole skill.",
     "intro": "Everyone wants to know if they should be “using AI” in their business. It’s the wrong question. The right one is <em>where</em> — because it’s a fantastic assistant for some things and a confident liar about others.",
     "sections": [
        {"h2": "Great at the boring, repetitive 80%", "body": ["First drafts you’re going to edit anyway.", "Summarizing long threads and documents.", "Turning messy notes into a clean checklist.", "Rewriting the same message for three different audiences."]},
        {"h2": "Keep a human on the judgment calls", "body": "Anything with legal, financial, or safety weight — or anything where being confidently wrong is expensive — needs a person who owns the outcome. AI drafts; you decide. Blur that line and it’ll eventually cost you more time than it ever saved."},
     ]},
    {"title": "The Cheapest Growth Move Is Turning On What You Already Pay For",
     "excerpt": "Most businesses are sitting on features inside tools they already own. Before you buy the next thing, use the thing you’ve got.",
     "intro": "Before a client spends on a shiny new platform, I ask to see what they already pay for. Almost every time, half the answer they were about to buy is sitting unused inside a subscription they’ve had for two years.",
     "sections": [
        {"h2": "You’re probably paying for tools you never turned on", "body": "Microsoft 365, your CRM, your accounting software — they’ve quietly grown features you’re not touching. Automations, security settings, reporting, integrations. It’s money already spent, delivering nothing, waiting to be switched on."},
        {"h2": "Audit before you add", "body": "Once or twice a year, list what you pay for monthly and what each one actually does for you. The exercise usually finds two things: subscriptions to cancel, and features to finally use. Both make you money, and neither requires buying anything new."},
     ]},
]


_TXP_EVERGREEN = [
    {"title": "Watering Right in a Texas Summer (More Isn’t Better)",
     "excerpt": "Deep and infrequent beats a daily sprinkle. How to water Gulf-Coast gardens so roots go down, not sideways.",
     "intro": "Come July, the instinct is to water a little every day. That’s exactly backwards for most Texas gardens — it grows shallow, thirsty roots that fry the first day you miss. Here’s the rhythm that actually builds tough plants.",
     "sections": [
        {"h2": "Deep and infrequent wins", "body": "Water long enough to soak 6–8 inches down, then let the top inch dry before the next round. Deep roots reach cooler, wetter soil and shrug off a hot afternoon. A daily surface sprinkle trains roots to stay up top where they cook."},
        {"h2": "Time it right", "body": ["Water early morning — less evaporation, leaves dry before night (fewer fungal problems).", "Mulch 2–3 inches deep to hold moisture and keep soil temps down.", "Check with a finger, not a calendar — clay holds water longer than sand."]},
     ]},
    {"title": "Heat-Tolerant Texas Vegetables That Actually Produce in Summer",
     "excerpt": "When tomatoes quit in the heat, these keep going. The crops built for a Gulf-Coast July.",
     "intro": "Most spring veggies sulk once nights stop dropping below 75°F. Instead of fighting it, plant what loves the heat. These are the workhorses that keep the garden feeding you through a Texas summer.",
     "sections": [
        {"h2": "The reliable summer producers", "body": ["Okra — thrives when everything else wilts.", "Southern peas (black-eyed, purple hull) — fix their own nitrogen, too.", "Sweet potatoes — heat-loving and storage-friendly.", "Malabar spinach and amaranth — leafy greens that don’t bolt in the heat.", "Peppers — slow in extreme heat but bounce back in early fall."]},
        {"h2": "Set them up to win", "body": "Get them in with time to establish before the worst heat, mulch heavily, and keep water deep and steady. A little afternoon shade cloth (30–40%) during a brutal stretch can be the difference between limping and thriving."},
     ]},
    {"title": "Start a Fall Garden in the Texas Heat", "excerpt": "The secret second season: what to plant in late summer for a long, gentle Gulf-Coast fall harvest.",
     "intro": "Texas gardeners get a gift most of the country doesn’t: a real fall growing season. The trick is starting it while it still feels like summer — sowing in the heat so plants mature into the mild, productive months ahead.",
     "sections": [
        {"h2": "Count backward from first frost", "body": "Our first frost is late — often November or later on the coast. Count the days-to-maturity back from there and you’ll see late summer is planting time, not the end of the season."},
        {"h2": "What to put in now", "body": ["Tomatoes and peppers (transplants) for a fall flush.", "Bush beans and squash for quick returns.", "By early fall: broccoli, cabbage, greens, carrots, and lettuce as it cools."]},
     ]},
    {"title": "Building Real Garden Soil on Texas Clay", "excerpt": "Gumbo clay or blowing sand — the fix is the same, and it’s cheaper than you think: organic matter, over time.",
     "intro": "Texas hands you either brick-hard clay or water-shedding sand, and both feel hopeless the first year. The good news: the same simple habit turns either one into dark, crumbly, living soil. It just takes a couple seasons of feeding it.",
     "sections": [
        {"h2": "Feed the soil, not just the plant", "body": "Compost, shredded leaves, and mulch are the whole game. Clay: organic matter opens it up so water and roots move through. Sand: it acts like a sponge that finally holds water and nutrients. Same amendment, opposite problems solved."},
        {"h2": "Stop tilling, start topping", "body": "Lay 2–3 inches of compost and mulch on top and let the worms work it down. Tilling burns up organic matter and wrecks the soil life you’re trying to build. Patience beats a rototiller here every time."},
     ]},
    {"title": "Easy Ways to Preserve a Garden Glut", "excerpt": "When the okra and peppers won’t quit, don’t let them rot. Simple, no-fancy-gear ways to put up the harvest.",
     "intro": "There’s a week every summer where the garden hands you more than you can eat in a month. Preserving it doesn’t require a pressure canner or a weekend. Here are the low-effort ways we keep the surplus from going to waste.",
     "sections": [
        {"h2": "Freeze first — it’s the easy button", "body": ["Peppers: chop and freeze raw on a tray, then bag — no blanching needed.", "Okra: slice, freeze on a tray, bag for future gumbo or roasting.", "Tomatoes: core and freeze whole; the skins slip right off when thawed for sauce."]},
        {"h2": "Quick pickles and drying", "body": "A simple refrigerator pickle (vinegar, water, salt, garlic) keeps peppers and cukes crisp for weeks with zero canning. A cheap dehydrator or a low oven turns herbs and peppers into a pantry that lasts all winter."},
     ]},
    {"title": "Five Beginner Homestead Skills Worth Learning First", "excerpt": "Self-reliance isn’t all-or-nothing. The handful of small skills that pay off fastest — no acreage required.",
     "intro": "You don’t need forty acres and a barn to be more self-reliant. Homesteading is really just a stack of small, learnable skills — and a few of them pay off immediately, even in a suburban backyard. Start here.",
     "sections": [
        {"h2": "The high-return starters", "body": ["Grow one thing you actually eat (herbs, peppers, greens) and keep it alive a whole season.", "Compost your kitchen scraps — free soil and less trash.", "Store water and know how you’d filter it in a pinch.", "Keep a two-week pantry of shelf-stable food you rotate through.", "Learn to save seeds from one easy crop (beans, okra) and close the loop."]},
        {"h2": "Skills compound", "body": "Each one makes the next easier — compost feeds the garden, the garden feeds the pantry, saved seeds start next year for free. Pick one this month, get it working, then stack the next. Steady beats heroic."},
     ]},
    {"title": "A Simple Two-Week Pantry (and Why It’s Just Common Sense)", "excerpt": "Storms and outages happen on the Gulf Coast. A modest, rotating food-and-water buffer is peace of mind, not paranoia.",
     "intro": "Living on the Texas coast means hurricane season, the odd hard freeze, and the occasional power outage. Keeping a couple weeks of food and water on hand isn’t doomsday prepping — it’s the same common sense that keeps a spare tire in the trunk.",
     "sections": [
        {"h2": "What two weeks looks like", "body": ["1 gallon of water per person per day (14 gallons each) plus a way to filter more.", "Shelf-stable calories you actually eat: rice, beans, canned meat/veg, peanut butter, oats.", "A manual can opener, a camp stove, and a little fuel.", "Meds, batteries, and a battery/crank radio."]},
        {"h2": "Rotate, don’t stockpile-and-forget", "body": "Buy what your family already eats, use the oldest first, and replace as you go. A pantry you cook from stays fresh and never becomes a closet of expired mystery cans. Preparedness that blends into normal life is the kind that’s actually there when you need it."},
     ]},
]


def _compose_txplants_deterministic(now: datetime) -> dict:
    """Zero-token evergreen tx-plants post (rotates daily) — the floor that
    publishes a real plants/homesteading article with no LLM available."""
    topic = _TXP_EVERGREEN[now.toordinal() % len(_TXP_EVERGREEN)]
    return _render_evergreen(topic, byline="TX-Plants", cta_html=_TXP_CTA,
                             date_str=now.date().isoformat())


def _compose_bvtech_deterministic(now: datetime) -> dict:
    """Zero-token evergreen bvtech blog post (rotates daily). The floor that
    publishes when no LLM is available."""
    topic = _BV_EVERGREEN[now.toordinal() % len(_BV_EVERGREEN)]
    return _render_evergreen(topic, byline="BVTech LLC", cta_html=_BV_CTA,
                             date_str=now.date().isoformat())


def _compose_jp_deterministic(now: datetime) -> dict:
    """Zero-token evergreen founder post for jordanpolasek.com (rotates daily)."""
    topic = _JP_EVERGREEN[now.toordinal() % len(_JP_EVERGREEN)]
    art = _render_evergreen(topic, byline="Jordan Polasek", cta_html=_JP_CTA,
                            date_str=now.date().isoformat())
    return art


def _run_news(db: Session, now: datetime) -> tuple[bool, str]:
    """Daily bvtech.org/news/ CISA-KEV briefing — its OWN channel (v1.80), on a
    separate SEO-staggered time slot from the SMB article so bvtech.org gets TWO
    distinct daily posts and one failing never blocks the other.

    Composed DETERMINISTICALLY from the live CISA KEV feed — ZERO AI tokens.
    Factual security bulletins don't need a language model; AI is opt-in only
    (PULSE_NEWS_AI=1), with the deterministic edition as the fallback, so /news/
    publishes daily even when every AI balance is exhausted."""
    import os as _os
    if _os.environ.get("PULSE_DISABLE_KEV_TICKER"):
        return False, "news disabled (PULSE_DISABLE_KEV_TICKER)"
    from . import jp_site
    if not jp_site.configured(db, "bvtech_news"):
        return False, "bvtech.org not connected (GitLab token — one paste connects both sites)"
    try:
        kev = jp_site._KEV_FETCH(6)
    except Exception as e:  # noqa: BLE001
        return False, f"KEV feed fetch failed: {str(e)[:120]}"
    if not kev:
        return False, "no KEV data available today"
    npost = None
    if _os.environ.get("PULSE_NEWS_AI") and ai.enabled():
        items = "; ".join(f"{k['cve']} ({k['vendor']} {k['product']}: {k['name']}, "
                          f"added {k['added']}, federal due {k['due']})" for k in kev)
        try:
            raw = ai.complete(_NEWS_SYSTEM,
                              f"Today: {biz_now(now):%B %d, %Y}. Real CISA KEV entries to cover "
                              f"(exact facts): {items}", smart=True, max_tokens=4000)
            npost = ai.parse_article(raw)
        except Exception:  # noqa: BLE001 — AI down/exhausted -> deterministic
            npost = None
    if not npost:
        npost = _compose_news_deterministic(now, kev)   # zero-token default
    if not npost:
        return False, "news article unparseable"
    out = jp_site.publish(db, npost, site="bvtech_news")
    if not out.get("ok"):
        return False, out.get("error") or "news publish failed"
    return True, out.get("url") or npost.get("title", "news edition")


def _run_jp(db: Session, now: datetime, *, weekly=False) -> tuple[bool, str]:
    from . import jp_site
    if not jp_site.configured(db):
        return False, "jordanpolasek.com not connected (GitLab project + token)"
    metro = _METROS[now.toordinal() % len(_METROS)]
    prompt = (f"Write today's post. Angle it for business owners around {metro}. "
              f"Pick ONE specific, practical topic (IT strategy, security, hiring, "
              f"vendor costs, growth systems). Today's editorial style: {day_angle(now)}. "
              f"Date: {biz_now(now):%B %d, %Y}.")
    # Quote-proof delimited format (JSON kept breaking on unescaped quotes in
    # the HTML) + JSON fallback + ONE corrective retry. v1.50: the whole LLM
    # path is wrapped — if it's down/exhausted/unparseable, fall to the
    # zero-token evergreen floor so JP publishes daily regardless.
    if weekly:
        prompt += editorial.ADVICE
    post, llm_err = None, None
    try:
        raw = ai.complete(_JP_SYSTEM, prompt, smart=True, max_tokens=4000)
        post = ai.parse_article(raw)
        if not post:
            raw = ai.complete(_JP_SYSTEM, prompt + "\nIMPORTANT: use EXACTLY the "
                              "TITLE:/EXCERPT:/HTML: format - nothing before TITLE:, "
                              "no JSON, no code fences.",
                              smart=True, max_tokens=4000)
            post = ai.parse_article(raw)
    except Exception as e:  # noqa: BLE001
        post, llm_err = None, str(e)
    if weekly:
        issue = _check_weekly_article(db, "jp", post or {})
        if issue:
            return False, issue
    _llm_status(db, "jp", None if post else (llm_err or "AI reply could not be parsed"), now)
    if not post:
        post = _compose_jp_deterministic(now)
        if jp_site.post_exists(db, "jp", post["title"]):
            return True, _SKIP_RECYCLED
    out = jp_site.publish(db, post)
    if not out.get("ok"):
        return False, out.get("error") or "publish failed"
    if weekly:
        _remember_article(db, post)
    note = _pub_note(out)
    return True, (out.get("url") or post["title"]) + (f" | {note}" if note else "")


_TXP_TOPICS = ("watering & drought-tolerance", "heat-loving vegetables", "starting a fall garden",
               "building soil on Texas clay/sand", "native & pollinator plants", "container & small-space growing",
               "preserving the harvest", "composting", "seed saving", "beginner homesteading skills",
               "reading & choosing land (what a property tells you)", "planning a small acreage or half-acre homestead",
               "rainwater & water storage", "backyard herbs", "chickens & small livestock basics",
               "perennial food plants & orchard starts", "wild & foraged Texas plants (safety first)",
               "storm & hurricane-season preparedness", "natural pest control")


def _run_txplants(db: Session, now: datetime) -> tuple[bool, str]:
    """Daily tx-plants.com post — plants, growing, homesteading, self-reliance.
    OPT-IN: no-ops cleanly until the site's blog repo is connected (Content
    Autopilot → tx-plants). LLM path uses the FREE model (Groq) first, then the
    zero-token evergreen floor, so it ships daily regardless of any AI balance."""
    from . import jp_site
    if not jp_site.configured(db, "txplants"):
        return False, ("tx-plants.com not connected - add its GitLab blog repo in "
                       "Content Autopilot (set site=txplants project) to start daily posts")
    topic = _TXP_TOPICS[now.toordinal() % len(_TXP_TOPICS)]
    prompt = (f"Write today's tx-plants.com post about: {topic}. Make it specific and "
              f"actionable for Texas Gulf-Coast growers. Today's editorial style: "
              f"{day_angle(now)}. Date: {biz_now(now):%B %d, %Y}.")
    post, llm_err = None, None
    try:
        raw = ai.complete(_TXP_SYSTEM, prompt, smart=False, max_tokens=3500)
        post = ai.parse_article(raw)
        if not post:
            raw = ai.complete(_TXP_SYSTEM, prompt + "\nIMPORTANT: use EXACTLY the "
                              "TITLE:/EXCERPT:/HTML: format - nothing before TITLE:, "
                              "no JSON, no code fences.", smart=False, max_tokens=3500)
            post = ai.parse_article(raw)
    except Exception as e:  # noqa: BLE001
        post, llm_err = None, str(e)
    _llm_status(db, "txplants", None if post else (llm_err or "AI reply could not be parsed"), now)
    if post:
        # Always append the sister-site/Scripture/remembrance block to LLM posts too.
        post["html"] = (post.get("html") or "") + "\n" + _TXP_CTA
    else:
        post = _compose_txplants_deterministic(now)
        if jp_site.post_exists(db, "txplants", post["title"]):
            return True, _SKIP_RECYCLED
    # A complete Texas Roots template already carries the shared links and
    # Scripture. Tell the renderer exactly which generated suffix may be omitted.
    out = jp_site.publish(db, {**post, "generated_footer": _TXP_CTA}, site="txplants")
    if not out.get("ok"):
        return False, out.get("error") or "publish failed"
    note = _pub_note(out)
    return True, (out.get("url") or post["title"]) + (f" | {note}" if note else "")


def _enqueue_social(db: Session, body: str, channel: str, link: str = "",
                    now: datetime | None = None) -> SocialPost:
    # v1.40 FLOOD GUARD: ONE queued draft per channel — a newer draft REPLACES
    # the queued one instead of stacking. Smashing 'Post to all now' while a
    # channel is paused can never build a backlog that floods it on reconnect.
    # (v1.185: `now` stamps the draft with the day it was written for; the
    # story arc's stale-draft check compares that date.)
    when = now or datetime.now(timezone.utc)
    queued = [r for r in db.query(SocialPost).filter(SocialPost.status == "queued").all()
              if channel in (r.channels or [])]
    keep = queued[0] if queued else None
    for r in queued[1:]:
        r.status = "skipped"
        r.result = "superseded by a newer draft (1-post-per-day flood guard)"
    if keep is not None:
        keep.body = body[:2800]
        keep.link = link or "https://bvtech.org"
        keep.scheduled_for = when
        keep.result = "draft refreshed (flood guard keeps one queued post per channel)"
        db.commit()
        return keep
    post = SocialPost(body=body[:2800], link=link or "https://bvtech.org",
                      channels=[channel], status="queued",
                      scheduled_for=when)
    db.add(post)
    db.commit()
    return post


def collapse_queue(db: Session, *, preserve_linkedin=False) -> int:
    """Backlog self-heal (runs every heartbeat tick): keep only the NEWEST
    queued post per channel, mark older duplicates skipped. Returns how many
    were collapsed. This drains any flood that accumulated before v1.40."""
    rows = (db.query(SocialPost).filter(SocialPost.status == "queued")
            .order_by(SocialPost.created_at.desc()).all())
    seen: set[str] = set()
    collapsed = 0
    for r in rows:                                   # newest first
        chans = tuple(r.channels or ["linkedin"])
        if preserve_linkedin and "linkedin" in chans:
            continue  # Keep existing operator drafts intact for review.
        if all(c in seen for c in chans):
            r.status = "skipped"
            r.result = "superseded by a newer draft (1-post-per-day flood guard)"
            collapsed += 1
        seen.update(chans)
    if collapsed:
        db.commit()
    return collapsed


def _social_deterministic(metro: str, kind: str, now: datetime) -> str:
    """Zero-token social post — the floor when no LLM (free or paid) is reachable.
    Short, on-voice, metro-aware, rotates by day. Never mentions El Campo."""
    tips = [
        ("Turn on multi-factor authentication everywhere — email, banking, remote "
         "access. It's free, takes an afternoon, and stops the vast majority of "
         "account takeovers."),
        ("Test your backups by actually restoring one. A backup you've never "
         "restored is a hope, not a plan."),
        ("That 'IT can wait' repair quote is cheaper than the outage it prevents. "
         "Small problems are the affordable ones."),
        ("Patch the known stuff fast. Most breaches ride in on vulnerabilities that "
         "had a fix available for weeks."),
        ("Write down who to call before something breaks. The worst time to find a "
         "provider is mid-outage."),
        ("Password managers beat sticky notes and reused passwords — for every "
         "person on your team, on every login."),
        ("Old accounts for people who left are open doors. Review who still has "
         "access this month."),
    ]
    tip = tips[now.toordinal() % len(tips)]
    if kind == "gbp":
        return (f"Serving {metro} and the surrounding Texas communities. Quick tip "
                f"from the BVTech team: {tip} Need a hand? Call (210) 538-3669 or "
                f"visit bvtech.org.")
    return (f"{tip}\n\nWe see it constantly with {metro}-area businesses. BVTech has "
            f"handled IT and cybersecurity for Texas small businesses since 2013 — "
            f"happy to point you in the right direction. bvtech.org")


def _run_linkedin(db: Session, now: datetime, *, weekly=False) -> tuple[bool, str]:
    conn = secure_config.get_platform(db, "pub_linkedin")
    cfg = (conn.config if conn else None) or {}
    from ..models import OAuthToken
    has_oauth = (db.query(OAuthToken).filter(OAuthToken.provider == "linkedin").count() > 0)
    if not (secure_config.get_secret(cfg, "access_token") or has_oauth):
        return False, "LinkedIn not connected (Settings → One-click Connect)"
    if weekly:
        from . import autopost
        today = biz_now(now).date()
        last = autopost._last_posted_channel(db, "linkedin")
        if last and editorial.monday(biz_now(last).date()) >= editorial.monday(today):
            return False, "Editorial hold: LinkedIn already delivered this week"
        sp = editorial.lesson(today)
        if not sp:
            return False, "Editorial hold: no approved standalone lesson for this week"
        queued = db.query(SocialPost).filter(SocialPost.status == "queued").all()
        if any("linkedin" in (p.channels or []) and p.body == sp["text"] and p.link == sp["link"]
               for p in queued):
            return True, "weekly lesson already queued"
        # Keep the approved series intact. A repeated lesson needs a new edit.
        if db.query(SocialPost).filter(SocialPost.status == "posted",
                                       SocialPost.body == sp["text"]).first():
            return False, "Editorial hold: lesson previously published, fresh copy needed"
        # Never overwrite, auto-send or remove unrelated owner drafts.
        db.add(SocialPost(body=sp["text"], link=sp["link"], channels=["linkedin"],
                          status="queued", scheduled_for=now))
        db.commit()
        return True, "queued weekly lesson: " + sp["title"]
    # v1.185 WEEKLY STORY ARC (default): Mon-Thu give away real value that builds
    # one story, Friday is the pitch. Weekends/holidays post nothing, and any
    # still-queued LinkedIn draft is held until the next posting day so a
    # Friday pitch can't slip out on a Saturday.
    if get_config(db).get("linkedin_mode") == "story_arc":
        from . import story_arc
        today = biz_now(now).date()
        if today < story_arc.PLAN_START:
            # The plan opens with Part 1 on its first Monday. Until then LinkedIn
            # rests (no off-plan daily tips) and any queued draft waits for that slot.
            _hold_linkedin_queue(db, story_arc.PLAN_START)
            return True, (f"story arc starts {story_arc.PLAN_START:%a %b %d}: LinkedIn rests "
                          "until Part 1")
        sp = story_arc.todays_post(today)
        if sp is None:
            _hold_linkedin_queue(db, story_arc.next_posting_day(today))
            return True, "story arc: no LinkedIn post today (weekend/holiday)"
        _enqueue_social(db, sp["text"].strip(), "linkedin", link=sp["link"], now=now)
        detail = (f"queued story-arc '{sp['title']}' part {sp['part']}/{sp['total']} "
                  f"({sp['role']}: {sp['link']})")
        warn = _linkedin_expiry_warning(db, now)
        return True, (warn or detail)
    metro = _METROS[(now.toordinal() + 1) % len(_METROS)]
    # v1.84: rotate through the editorial themes (cyber tips, the free Academy, our
    # tools, and the switch-to-BVTech pitch) so the feed is varied and always links
    # somewhere useful — never the same generic tip every day.
    theme = LINKEDIN_THEMES[now.toordinal() % len(LINKEDIN_THEMES)]
    prompt = (f"Theme: {theme['seed']}. Angle it for {metro}-area business owners. "
              f"LINK (put on its own final line): {theme['link']}. "
              f"HASHTAGS (end with these): {theme['tags']}. Date context: {now:%B %d}.")
    try:
        text = (ai.complete(_LI_SYSTEM, prompt, max_tokens=400) or "").strip()
        if not text:
            raise ai.AIError("empty")
        if theme["link"] not in text:               # guarantee the CTA link is present
            text = f"{text}\n\n{theme['link']}"
    except ai.AIError:
        text = _linkedin_deterministic(theme, metro)   # themed zero-token floor
    _enqueue_social(db, text.strip(), "linkedin")
    warn = _linkedin_expiry_warning(db, now)
    return True, (warn or f"queued to LinkedIn ({theme['key']}: {theme['link']})")


def _linkedin_expiry_warning(db: Session, now: datetime) -> str | None:
    """v1.171 NEVER-SILENT: "queued" is not "posted". If the member connection is
    expired (LinkedIn: 60 days, no refresh token) say so loudly once a day, and
    warn a week ahead — this channel read OK daily while nothing had posted since
    Aug 1. Returns the run detail to report when the post can NOT go out, else
    None. (v1.185: judged on the best token held — Connect OR pasted.)"""
    try:
        from . import autopost as _ap
        st = _ap.linkedin_connection_status(db, now)
        msg = None
        if st["connected"] and st["expired"]:
            msg = ("🔗 LinkedIn is NOT posting — its connection expired "
                   f"{(st['expires_at'] or '')[:10]}. Today's post is queued and goes out "
                   "the moment you click “Connect LinkedIn” (Settings → Connection Center). "
                   "LinkedIn requires this every 60 days.")
        elif st["connected"] and st["days_left"] is not None and st["days_left"] <= 7:
            msg = (f"🔗 LinkedIn's connection expires in {max(st['days_left'], 0)} day(s). "
                   "Click “Connect LinkedIn” (Settings → Connection Center) to renew for "
                   "another 60 days — posting stops when it lapses.")
        if msg:
            db.add(Notification(client_id=None, target_user_id=None, kind="content",
                                severity="warning", message=msg[:1000]))
            db.commit()
            if st["expired"]:
                return ("queued — but NOT delivered: LinkedIn connection expired; "
                        "click Connect LinkedIn")
    except Exception:  # noqa: BLE001 — the warning must never break the run
        db.rollback()
    return None


def story_arc_owns_linkedin(db: Session) -> bool:
    """v1.185: True while the weekly story arc drives LinkedIn (the default mode)."""
    return get_config(db).get("linkedin_mode") == "story_arc"


def public_receipts(db: Session, cfg: dict) -> dict:
    """Publish timestamps only. Never equate an enqueue with successful delivery."""
    from . import autopost
    receipts = dict(cfg["last"])
    for key, service in (("linkedin", "linkedin"), ("gbp", "google_business")):
        receipts.pop(key, None)
        sent = autopost._last_posted_channel(db, service)
        if sent:
            receipts[key] = biz_now(sent).date().isoformat()
    return receipts


def stale_story_draft(db: Session, post: SocialPost, now: datetime) -> bool:
    """v1.185: a story-arc LinkedIn draft only posts on the day it was written for.
    One left over from an earlier day (the channel was paused, say) is yesterday's
    part, so it waits for today's run to rewrite it instead of posting out of order."""
    if "linkedin" not in (post.channels or ["linkedin"]) or post.scheduled_for is None:
        return False
    sf = post.scheduled_for if post.scheduled_for.tzinfo else \
        post.scheduled_for.replace(tzinfo=timezone.utc)
    if biz_now(sf).date() >= biz_now(now).date():
        return False
    # A weekly lesson can retry after a transient delivery failure this week.
    if editorial.in_effect(biz_now(now).date()):
        current = editorial.lesson(biz_now(now).date())
        if (current and post.body == current["text"]
                and editorial.monday(biz_now(sf).date()) == editorial.monday(biz_now(now).date())):
            return not editorial.eligible("linkedin", biz_now(now).date(), {})
    return story_arc_owns_linkedin(db)


def _hold_linkedin_queue(db: Session, until_day) -> int:
    """v1.185: on a story-arc rest day (weekend/holiday), push any still-queued
    LinkedIn draft to the next posting day's slot, so e.g. a Friday pitch that
    couldn't go out (channel paused) never posts on a Saturday. The next posting
    day's run then refreshes that draft with the right part of the story.

    The hold ends 30 minutes AFTER LinkedIn's own drip slot: delivery runs on
    every heartbeat tick (and the auto-poster delivers before the drip), so a
    hold that ended at the top of the hour would let the old text out before
    the day's run rewrites it."""
    from datetime import time as _time, timedelta as _td
    cfg = get_config(db)
    slot = (datetime.combine(until_day, _time(hour=cfg["hour_utc"]), tzinfo=timezone.utc)
            + _td(minutes=CHANNEL_MINUTE_OFFSET.get("linkedin", 0) + 30))
    rows = [r for r in db.query(SocialPost).filter(SocialPost.status == "queued").all()
            if "linkedin" in (r.channels or [])]
    for r in rows:
        r.scheduled_for = slot
    if rows:
        db.commit()
    return len(rows)


def _run_gbp(db: Session, now: datetime) -> tuple[bool, str]:
    conn = secure_config.get_platform(db, "gbp")
    cfg = (conn.config if conn else None) or {}
    if not (cfg.get("account_name") and cfg.get("location_name")):
        return False, "Google Business Profile not connected (Settings → GBP)"
    metro = _METROS[(now.toordinal() + 2) % len(_METROS)]
    try:
        text = ai.complete(_GBP_SYSTEM,
                           f"Write today's update for the {metro} area. Date: {now:%B %d}.",
                           max_tokens=300)
    except ai.AIError:
        text = _social_deterministic(metro, "gbp", now)        # zero-token floor
    _enqueue_social(db, text.strip(), "google_business")
    return True, "queued to Google Business (autopost engine delivers + retries)"


_RUNNERS = {"bvtech": _run_bvtech, "news": _run_news, "jp": _run_jp,
            "txplants": _run_txplants, "linkedin": _run_linkedin, "gbp": _run_gbp}
# website channels -> jp_site site key (the 1-post-per-site-per-day guard)
_SITE_OF = {"bvtech": "bvtech", "news": "bvtech_news", "jp": "jp", "txplants": "txplants"}


# --------------------------------------------------------------------------- #
# v1.27 Publish a SPECIFIC, hand-written post — the "I wrote this exact thing,
# ship it" path. The daily autopilot generates content; this pushes content you
# supply through the very same publishers (GitLab commit + Cloudflare verify for
# the sites, the autopost queue for LinkedIn/GBP) so nothing bypasses the guards.
# --------------------------------------------------------------------------- #
def publish_custom(db: Session, channel: str, *, title: str | None = None,
                   html: str | None = None, body: str | None = None,
                   excerpt: str | None = None, slug: str | None = None,
                   keywords: str | None = None, kind: str | None = None,
                   link: str = "", override: bool = False) -> dict:
    """Publish one operator-authored post to one channel. Returns
    {ok, channel, detail, url?/queued_id?}. Never raises for a 'not connected'
    channel — it reports it, exactly like the daily runner."""
    if channel not in ("bvtech", "jp", "linkedin", "gbp"):
        return {"ok": False, "channel": channel, "detail": f"unknown channel '{channel}'"}

    # v1.40 FLOOD GUARD: custom posts respect the 1-post-per-day cap too —
    # repeated Publish clicks can't stack same-day posts and tank SEO. An
    # explicit override exists for the rare deliberate second post.
    now = datetime.now(timezone.utc)
    cfg = get_config(db)
    if not override and cfg["last"].get(channel) == _today(now):
        return {"ok": False, "channel": channel, "capped": True,
                "detail": "already posted to this channel today - the 1-post-per-day "
                          "guard protects your SEO. It resets at midnight UTC (7pm "
                          "Central); tick 'post anyway' only if you truly want a second "
                          "same-day post."}

    if channel in ("bvtech", "jp"):
        from . import jp_site
        if not (html or body):
            return {"ok": False, "channel": channel, "detail": "no content (html or body required)"}
        if not title:
            return {"ok": False, "channel": channel, "detail": "a title is required for a site post"}
        if not jp_site.configured(db, channel):
            site = "bvtech.org" if channel == "bvtech" else "jordanpolasek.com"
            return {"ok": False, "channel": channel,
                    "detail": f"{site} not connected (paste a GitLab token — one connects both sites)"}
        post = {"title": title, "html": html or "", "body": body or "",
                "description": excerpt or "", "slug": slug or "",
                "keywords": keywords or "", "kind": kind or "blog"}
        post = {k: v for k, v in post.items() if v}
        if override:
            post["allow_second_today"] = True    # deliberate operator override only
        out = jp_site.publish(db, post, site=channel)
        if not out.get("ok"):
            return {"ok": False, "channel": channel, "detail": out.get("error") or "publish failed"}
        _mark(db, channel, ok=True, now=now)   # counts toward the 1/day cap
        note = _pub_note(out)
        return {"ok": True, "channel": channel,
                "detail": "committed" + (f" | {note}" if note else ""),
                "url": out.get("url"), "slug": out.get("slug")}

    # LinkedIn / Google Business — queue through the autopost engine (retries,
    # guards, dedupe, requeue all already built in). The heartbeat/next tick
    # delivers it; the brand guard rejects off-brand content at publish time.
    text = (body or html or "").strip()
    if not text:
        return {"ok": False, "channel": channel, "detail": "no post text"}
    social_channel = "linkedin" if channel == "linkedin" else "google_business"
    row = _enqueue_social(db, text, social_channel, link=link)   # flood-guarded queue
    _mark(db, channel, ok=True, now=now)                   # counts toward the 1/day cap
    return {"ok": True, "channel": channel, "queued_id": row.id,
            "detail": f"queued to {social_channel} (autopost engine delivers + retries; "
                      "one queued draft per channel - a newer draft replaces it)"}


# --------------------------------------------------------------------------- #
# The daily tick + on-demand runs
# --------------------------------------------------------------------------- #
def run_daily(db: Session, now: datetime | None = None, *, force: bool = False) -> dict:
    """Heartbeat entrypoint (and the 'Post to all now' button with force=True).
    One customized post per enabled channel per day; failures notify + retry."""
    now = now or datetime.now(timezone.utc)
    cfg = get_config(db)
    if not force:
        if not cfg["enabled"]:
            return {"ran": False, "reason": "disabled", "results": {}}
        if now.hour < cfg["hour_utc"]:
            return {"ran": False, "reason": "too_early", "results": {}}
    # v1.51: DO NOT hard-abort the whole day just because paid Claude is off.
    # Every channel runner has a free-LLM path (Groq/OpenRouter/…) and, beneath
    # that, a zero-token deterministic composer — so the daily posts must ship
    # regardless of any API balance. The old `if not ai.enabled(): return ai_off`
    # short-circuit sat OUTSIDE the force check and silently killed EVERY channel
    # the moment the Claude key lapsed or ran out of credit (the exact outage
    # this removes). AI availability is now decided per-channel, inside each
    # runner, where a failure degrades gracefully instead of blanking the day.
    results: dict[str, dict] = {}
    from datetime import timedelta as _timedelta
    today = biz_now(now).date()
    weekly = editorial.in_effect(today)
    # Keep one publication slot on bvtech.org. Alternate practical articles
    # with source-based security briefings when both channels are enabled.
    # Open with practical advice after the previous weekend's two KEV editions.
    preferred = "bvtech" if editorial.story_arc.week_index(today) % 2 == 0 else "news"
    if preferred == "news" and (cfg["last_error"].get("news") or {}).get("date", "") >= editorial.monday(today).isoformat():
        preferred = "bvtech"
    base_dt = now.replace(hour=cfg["hour_utc"], minute=0, second=0, microsecond=0)
    for ch in CHANNELS:
        if not cfg["channels"].get(ch, True):
            continue
        # v1.81 SEO STAGGER: hold each channel until its own 15-minute slot so no
        # two posts fire in the same minute. A later heartbeat tick (every 2 min)
        # publishes it once its slot arrives. Force ignores the stagger entirely.
        slot = base_dt + _timedelta(minutes=CHANNEL_MINUTE_OFFSET.get(ch, 0))
        if not force and now < slot:
            continue
        if weekly and ch in editorial.WEEKLY:
            if not editorial.eligible(ch, today, cfg["last"], force=force):
                if force:
                    results[ch] = {"ok": True, "skipped_weekly_cap": True,
                                   "detail": "already scheduled or published this week"}
                continue
            if ch in ("news", "bvtech") and ch != preferred and cfg["channels"].get(preferred):
                continue
            # A rejected draft must not spend tokens or notify every two minutes.
            if (not force and (cfg["last_error"].get(ch) or {}).get("date") == _today(now)):
                continue
        # v1.81: Google Business is WEEKLY - Mondays only (Google penalizes
        # spammy daily local-post cadence). LinkedIn now posts a DAILY SMB IT tip.
        # A deliberate force-run can still post GBP any day (capped 1/day).
        if ch == "gbp" and not force and now.weekday() != 0:
            continue
        if cfg["last"].get(ch) == _today(now):
            # v1.40 FLOOD GUARD: one post per channel per day, ALWAYS — even on
            # 'Post to all now'. Smashing the button can never stack extra posts
            # (19-a-day floods murder SEO). Force still runs channels that
            # haven't shipped today (e.g. retrying a failed one right now).
            if force:
                results[ch] = {"ok": True, "skipped_daily_cap": True,
                               "detail": "already posted today - the 1-post-per-day guard "
                                         "protects your SEO; the next post ships tomorrow"}
            continue
        # v1.171 ONE POST PER SITE PER DAY: bvtech + news share bvtech.org. If the
        # domain already got today's post (from ANY bot), skip BEFORE composing —
        # no AI tokens spent, no failure, no retry storm, no notification spam.
        site_key = _SITE_OF.get(ch)
        if site_key:
            try:
                from . import jp_site as _js
                g = (_js.site_posted_today(db, site_key, now)
                     if _js.configured(db, site_key) else None)
            except Exception:  # noqa: BLE001
                db.rollback()
                g = None
            if g:
                _mark(db, ch, ok=True, now=now)
                results[ch] = {"ok": True, "skipped_daily_cap": True,
                               "detail": f"skipped - {_js.SITES[site_key]['site']} already has "
                                         f"today's post ({(g.get('title') or g.get('slug') or '')[:70]}); "
                                         "1 post per site per day"}
                continue
        try:
            if weekly and ch == "news":
                from . import weekly_cyber
                report = weekly_cyber.ensure_weekly_feature(db, now, scheduled=True)
                ok = bool(report.get("ok"))
                detail = ("https://bvtech.org" + report["url"].removesuffix(".html") if report.get("url")
                          else report.get("error") or "weekly feature already current")
            elif weekly and ch in ("bvtech", "jp", "linkedin"):
                ok, detail = _RUNNERS[ch](db, now, weekly=True)
            else:
                ok, detail = _RUNNERS[ch](db, now)
        except Exception as e:  # noqa: BLE001
            ok, detail = False, str(e)[:300]
            db.rollback()
        if not ok and str(detail).startswith("DAILY CAP"):
            ok = True                      # capped is a deliberate skip, not a failure
        if weekly and ch in editorial.WEEKLY and ok:
            cfg["last"][ch] = _today(now)
        _mark(db, ch, ok=ok, error=None if ok else detail, now=now)
        if not ok:
            _notify_fail(db, ch, detail)
        results[ch] = {"ok": ok, "detail": detail}
    # v1.146: DELIVER the LinkedIn/Google posts we just queued. Delivery used to
    # depend on the SEPARATE auto-poster toggle (off by default), so a connected
    # LinkedIn generated + queued a post every day that never actually went out.
    # Now the always-on daily drip flushes its own queue on the per-channel
    # cadence (LinkedIn daily, Google weekly) — connecting a channel is enough.
    # Best-effort; the per-channel cadence stops any double-post.
    delivered_n = 0
    try:
        from . import autopost as _ap
        delivered_n = len(_ap.deliver_all_due(db, now))
    except Exception:  # noqa: BLE001
        db.rollback()
    # v1.44: refresh bvtech.org's LIVE CISA-KEV homepage ticker with today's
    # real exploited-vulnerability entries — once per day (stamped inside).
    # Kept OUT of `results` (its own key) so channel semantics stay untouched.
    import os as _os
    kev = None
    if cfg["channels"].get("bvtech", True) and not _os.environ.get("PULSE_DISABLE_KEV_TICKER"):
        try:
            from . import jp_site
            kev = jp_site.update_kev_ticker(db, now)
        except Exception:  # noqa: BLE001
            db.rollback()
        # v1.173: keep the homepage "This Week in Cybersecurity" feature on the
        # CURRENT week's biggest exploited vuln (idempotent per ISO week, so this
        # does real work only once a week). No more "October in December".
        try:
            from . import weekly_cyber
            if not weekly:
                weekly_cyber.ensure_weekly_feature(db, now)
        except Exception:  # noqa: BLE001
            db.rollback()
    # v1.33 daily receipt: on the scheduled (non-force) run, drop ONE summary
    # notification with the day's shipped URLs — hands-free means the operator
    # never has to check; the proof comes to them. Failures already notify
    # individually; this is the "it worked" side of never-silent.
    if not force and any(r["ok"] for r in results.values()):
        try:
            lines = "; ".join(f"{ch} OK - {r['detail'][:120]}" if r["ok"] else f"{ch} FAILED"
                              for ch, r in results.items())
            db.add(Notification(client_id=None, target_user_id=None, kind="content",
                                severity="info",
                                message=(("Publishing activity: " if weekly else
                                          "📣 Today's content shipped: ") + lines)[:1000]))
            db.commit()
        except Exception:  # noqa: BLE001
            db.rollback()

    # v1.85: daily PROOF digest to the shop inbox — fired after the last morning
    # stagger slot so it captures the whole run (posts + social + outbound +
    # retries/fixes). Once/day, best-effort — never breaks the tick.
    if not force and now.hour >= cfg["hour_utc"] + 2:
        try:
            email_daily_digest(db, now)
        except Exception:  # noqa: BLE001
            db.rollback()

    return {"ran": True, "results": results, "kev_ticker": kev, "delivered": delivered_n}


def email_daily_digest(db: Session, now: datetime) -> dict:
    """v1.85: once a day, email a full ops report to the shop inbox — what
    published on every site + social, the outbound-email numbers, and the last
    24h of retries/fixes from the activity log. Proof, delivered. Best-effort:
    never raises (the caller wraps it), stamped so it sends exactly once/day."""
    from datetime import timedelta
    from ..core.config import get_settings
    from ..models import Notification, SocialPost
    from . import outbound as _ob
    today = _today(now)
    conn = secure_config.get_platform(db, "content_autopilot")
    raw = dict((conn.config if conn else None) or {})
    if raw.get("digest_on") == today:
        return {"ran": False, "reason": "already_today"}

    cfg = get_config(db)
    last, lerr = cfg["last"], cfg["last_error"]
    site_names = {"bvtech": "bvtech.org (SMB post)", "news": "bvtech.org/news (KEV)",
                  "jp": "jordanpolasek.com", "txplants": "tx-plants.com",
                  "linkedin": "LinkedIn", "gbp": "Google Business"}

    # v1.175: LinkedIn + Google Business report on ACTUAL delivery (autopost's
    # per-channel clock), not the enqueue stamp — so the receipt can't say
    # "[OK] LinkedIn" while a dead token means nothing has actually posted.
    from . import autopost as _ap

    def _delivered_today(ap_key: str) -> bool:
        dt = _ap._last_posted_channel(db, ap_key)
        return bool(dt and biz_now(dt).date() == biz_now(now).date())

    def _line(ch: str) -> str:
        if ch in ("linkedin", "gbp"):
            ap_key = "linkedin" if ch == "linkedin" else "google_business"
            if _delivered_today(ap_key):
                return f"  [OK]   {site_names[ch]}"
            if ch == "linkedin":
                st = _ap.linkedin_connection_status(db, now)
                if st.get("connected") and st.get("expired"):
                    return ("  [!!]   LinkedIn — queued but NOT delivered: connection expired, "
                            "click Connect LinkedIn (Settings -> One-click Connect)")
            ra = _ap.get_reauth(db, ap_key)
            if ra:
                return f"  [!!]   {site_names[ch]} — paused: {str(ra.get('reason',''))[:90]}"
            return f"  [--]   {site_names[ch]} — no confirmed delivery today"
        if last.get(ch) == today:
            return f"  [OK]   {site_names[ch]}"
        e = lerr.get(ch)
        if e and e.get("date") == today:
            return f"  [FAIL] {site_names[ch]} — {str(e.get('error',''))[:120]} (retries automatically)"
        return f"  [--]   {site_names[ch]} — no new publication today"

    lines = [_line(c) for c in ("bvtech", "news", "jp", "txplants", "linkedin", "gbp")]

    # Outbound email numbers.
    try:
        ob = _ob.get_config(db)
        mode = _ob._env_mode()
        sent_today = int((ob.get("last") or {}).get(today, 0))
        pool = _ob._untouched_pool(db)
        ob_block = (f"  Mode: {mode.upper()}   Sent today: {sent_today}   "
                    f"Emailable prospects waiting: {pool}")
    except Exception:  # noqa: BLE001
        ob_block = "  (outbound engine not configured)"

    # Last 24h of the activity log (posts, lead-tank, retries, fixes).
    since = now - timedelta(hours=24)
    notes = (db.query(Notification)
             .filter(Notification.kind == "content", Notification.created_at >= since)
             .order_by(Notification.created_at.desc()).limit(20).all())
    activity = [f"  • {(n.message or '').strip()[:160]}" for n in notes] or ["  (quiet)"]

    # Social delivery detail (last 24h).
    socials = (db.query(SocialPost)
               .filter(SocialPost.created_at >= since)
               .order_by(SocialPost.id.desc()).limit(6).all())
    soc = [f"  {(s.channels or ['?'])[0]}: {s.status} — {str(s.result or '')[:80]}"
           for s in socials] or ["  (none queued in 24h)"]

    body = (
        f"BVTech Pulse — Daily Ops Report — {biz_now(now):%A, %B %-d, %Y}\n"
        "======================================================\n\n"
        "WEBSITES + SOCIAL (today's posts, 15 min apart):\n"
        + "\n".join(lines) + "\n\n"
        "OUTBOUND EMAIL CAMPAIGN:\n" + ob_block + "\n\n"
        "SOCIAL DELIVERY (last 24h):\n" + "\n".join(soc) + "\n\n"
        "ACTIVITY LOG — posts · lead-tank · retries · fixes (last 24h):\n"
        + "\n".join(activity) + "\n\n"
        "— Pulse runs this for you every morning. Reply here if anything looks off.\n"
    )
    inbox = get_settings().SUPPORT_EMAIL
    send_fn, transport = _ob.resolve_send_fn(db)
    if not send_fn:
        return {"ran": False, "reason": "no_transport", "detail": transport}
    try:
        send_fn(inbox, f"Pulse Daily Report — {biz_now(now):%b %-d}", body)
    except Exception as e:  # noqa: BLE001
        return {"ran": False, "reason": "send_failed", "error": str(e)[:200]}
    raw["digest_on"] = today
    secure_config.upsert_platform(db, "content_autopilot", "Content Autopilot",
                                  "Publishing", raw)
    return {"ran": True, "sent_to": inbox, "transport": transport}


def status(db: Session) -> dict:
    """The one-click card's data: per channel — connected? enabled? last result."""
    cfg = get_config(db)
    from . import jp_site, wordpress
    from ..models import OAuthToken
    li_conn = secure_config.get_platform(db, "pub_linkedin")
    li_cfg = (li_conn.config if li_conn else None) or {}
    gbp_conn = secure_config.get_platform(db, "gbp")
    gbp_cfg = (gbp_conn.config if gbp_conn else None) or {}
    _bv = jp_site.configured(db, "bvtech") or wordpress.configured(db)
    connected = {
        "bvtech": _bv,
        # The KEV news edition shares bvtech.org's repo/token, so it's connected
        # exactly when bvtech.org is.
        "news": jp_site.configured(db, "bvtech_news") or _bv,
        "jp": jp_site.configured(db, "jp"),
        "txplants": jp_site.configured(db, "txplants"),
        "linkedin": bool(secure_config.get_secret(li_cfg, "access_token")
                         or db.query(OAuthToken).filter(OAuthToken.provider == "linkedin").count()),
        "gbp": bool(gbp_cfg.get("account_name") and gbp_cfg.get("location_name")),
    }
    hints = {
        "bvtech": "Marketing → Content Autopilot: one GitLab token connects both sites",
        "news": "Shares bvtech.org's repo — connects with the same GitLab token",
        "jp": "Marketing → Content Autopilot: one GitLab token connects both sites",
        "txplants": "Marketing → Content Autopilot: connect the tx-plants.com blog repo (site=txplants)",
        "linkedin": "Settings → One-click Connect → LinkedIn (Connect →)",
        "gbp": "Settings → Google Business Profile: connect + pick your location",
    }
    # v1.175 TRUTHFUL per-channel delivery status. LinkedIn + Google Business do
    # NOT publish inline — they QUEUE to the autopost engine, which delivers on its
    # own cadence. Each runner returns True on ENQUEUE, which (pre-1.175) stamped
    # cfg["last"] and made the cockpit read "live / last post today" even while a
    # dead 60-day LinkedIn token meant nothing had actually posted for weeks. For
    # these two channels, report what ACTUALLY delivered (autopost's per-channel
    # clock) and whether the channel can post RIGHT NOW — so a lapsed connection
    # reads "connect" + a clear reason, never a green lie.
    from . import autopost as _ap
    _now = datetime.now(timezone.utc)

    def _queue_truth(channel: str, ap_key: str, token_present: bool):
        """(can_post_now, real_last_delivery_iso_or_None, error_dict_or_None)."""
        last_dt = _ap._last_posted_channel(db, ap_key)
        last_iso = last_dt.isoformat() if last_dt else None
        err = None
        can_post = bool(token_present)
        if channel == "linkedin":
            has_manual = bool(secure_config.get_secret(li_cfg, "access_token"))
            st = _ap.linkedin_connection_status(db, _now)
            if has_manual:
                can_post = True            # a pasted token: trust it until a real 401 pauses it
            elif st.get("connected"):
                can_post = not st.get("expired")
                if st.get("expired"):
                    err = {"date": _today(_now),
                           "error": ("LinkedIn connection expired — click Connect LinkedIn "
                                     "(Settings -> One-click Connect). Your queued posts send "
                                     "the moment you reconnect; LinkedIn requires this every "
                                     "60 days.")}
            else:
                can_post = False
        reauth = _ap.get_reauth(db, ap_key)
        if reauth:                          # a real delivery auth-error paused the channel
            can_post = False
            err = {"date": str(reauth.get("at", ""))[:10],
                   "error": str(reauth.get("reason", "needs re-connect"))[:300]}
        return can_post, last_iso, err

    names = {"bvtech": "bvtech.org blog", "news": "bvtech.org/news (KEV)",
             "jp": "jordanpolasek.com", "txplants": "tx-plants.com blog",
             "linkedin": "LinkedIn", "gbp": "Google Business"}
    channels_out = []
    for c in CHANNELS:
        conn_c, last_c, err_c = connected[c], cfg["last"].get(c), cfg["last_error"].get(c)
        if c == "linkedin":
            can, last_iso, err = _queue_truth("linkedin", "linkedin", bool(conn_c))
            conn_c, last_c, err_c = bool(conn_c and can), last_iso, (err or err_c)
        elif c == "gbp":
            can, last_iso, err = _queue_truth("gbp", "google_business", bool(conn_c))
            conn_c, last_c, err_c = bool(conn_c and can), last_iso, (err or err_c)
        channels_out.append({"key": c, "name": names[c],
                             "cadence": ("off" if not cfg["enabled"] or not cfg["channels"].get(c) else
                                         "weekly shared" if c in ("news", "bvtech") else
                                         "daily" if c == "txplants" else "weekly"),
                             "enabled": cfg["channels"].get(c, True),
                             "connected": conn_c, "last_success": last_c,
                             "last_error": err_c, "setup_hint": hints[c]})
    return {"enabled": cfg["enabled"], "hour_utc": cfg["hour_utc"],
            "ai_connected": ai.enabled(), "channels": channels_out}
