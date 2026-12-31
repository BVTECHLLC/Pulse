"""Five independent Central-day editions across four websites. Called under the existing publication lock.

A commit and a public page have separate receipts. Checking a slow deployment
never resubmits a post. Records contain public editorial metadata only.
"""
from copy import deepcopy
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
import json
import os
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin
from urllib.request import Request, urlopen

from . import daily_editor, daily_reserve, autumn_journal, jp_site, publication_week, secure_config

# Register the journal with the existing repository adapter. The journal
# owns its dated archive and is excluded from all ordinary blog maintenance.
jp_site.SITES.setdefault("autumn", {
    "provider": "autumn_site", "name": "Autumn’s Journal",
    "default_project": "bvtechllc-group/autumn-memorial",
    "site": autumn_journal.BASE, "style": "journal", "org": "Autumn’s Journal",
    "index_paths": (), "sweep": False, "backfill": False,
})

START = date(2026, 12, 29)
SITES = ("bvtech", "jp", "txplants", "autumn")
CHANNELS = ("bvtech", "news", "jp", "txplants", "autumn")
BVTECH = ("bvtech", "news")
PROVIDER = "daily_site_editions"
WAITS = (15, 45, 90, 180, 240)
ARCHIVE = {"bvtech": "/blog/", "jp": "/blog/", "txplants": "/blog/", "autumn": "/journal/"}


def slot(day, hour, minutes):
    """The configured hour is UTC. Attach the slot to its Texas calendar day."""
    when = datetime(day.year, day.month, day.day, hour, tzinfo=timezone.utc) + timedelta(minutes=minutes)
    return when + (day - jp_site.biz_now(when).date())


def scheduled_at(channel_name, day, cfg):
    from . import content_autopilot as engine
    point = slot(day, cfg["hour_utc"], engine.CHANNEL_MINUTE_OFFSET[channel_name])
    # Keep the default BVTech slots at 8 and 8:30 Central and journal at 9:30 year-round.
    # A custom operator-specified UTC base retains its original UTC meaning.
    if channel_name in (*BVTECH, "autumn") and cfg["hour_utc"] == 14:
        point -= jp_site.biz_now(point).dst() or timedelta(0)
    return point


def _raw(db):
    row = secure_config.get_platform(db, PROVIDER)
    return deepcopy((row.config if row else None) or {})


def _store(db, state):
    secure_config.upsert_platform(db, PROVIDER, "Daily website editions", "Publishing", deepcopy(state))


def summary(db):
    state = _raw(db)
    return {site: {key: row[key] for key in ("day", "state", "editor", "attempts", "verified_at", "issue", "noindex", "checks")
                   if key in row}
            for site in CHANNELS if (row := state.get(site))}


def _url(site, slug):
    base = jp_site.SITES["bvtech" if site == "news" else site]["site"]
    if site == "autumn":
        return base + "/journal/" + date.fromisoformat(slug).isoformat() + "/"
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,159}", slug or ""):
        raise ValueError("article slug")
    return base + (f"/{slug}/" if site == "jp" else f"/blog/{slug}")


class _Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.links, self.h1, self.heading = [], [], False
        self.noindex = False
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "a" and a.get("href"):
            self.links.append(a["href"])
        if tag == "h1":
            self.heading = True
        if tag == "meta" and (a.get("name") or "").lower() == "robots" and "noindex" in (a.get("content") or "").lower():
            self.noindex = True

    def handle_endtag(self, tag):
        if tag == "h1":
            self.heading = False

    def handle_data(self, data):
        if self.heading:
            self.h1.append(data)


def _read(url):
    with urlopen(Request(url, headers={"User-Agent": "BVTech-EditionCheck/1.0",
                                       "Cache-Control": "no-cache"}), timeout=8) as r:
        if r.status != 200 or r.geturl().rstrip("/").removesuffix(".html") != url.rstrip("/"):
            raise ValueError("unexpected redirect")
        return _Page(r.read(2_000_000).decode("utf-8"))


def visible(site, row):
    # Fetch only constant public origins and locally validated paths.
    url = _url(site, row["slug"])
    origin = jp_site.SITES["bvtech" if site == "news" else site]["site"]
    for path in (("/blog/", "/news/") if site == "news" else (ARCHIVE[site],)):
        listing = origin + path
        index = _read(listing)
        if index.noindex or not any(urljoin(listing, href).split("#")[0].rstrip("/").removesuffix(".html")
                                    == url.rstrip("/") for href in index.links):
            return False
    page = _read(url)
    def norm(s):
        return re.sub(r"\W", "", s.casefold())
    return (page.noindex == bool(row.get("noindex")) and bool(row["title"])
            and norm("".join(page.h1)) == norm(row["title"]))


def _verify(db, site, row, state, now):
    from . import content_autopilot as engine
    if row["state"] != "committed" or now < datetime.fromisoformat(row["next"]):
        return
    try:
        live = visible(site, row)
    except Exception:
        live = False
    if live:
        row.update(state="live", verified_at=now.isoformat())
    else:
        row["checks"] = row.get("checks", 0) + 1
        row["next"] = (now + timedelta(minutes=min(60, 3 * 2 ** min(row["checks"], 5)))).isoformat()
    _store(db, state)
    if not live and row["checks"] == 4:
        engine._notify_fail(db, site, "Repository accepted the article but the public archive or headline is still missing. Check the Pages deployment.")


def _journal(db, cfg, day, files, post):
    changes = autumn_journal.render(day, post, files)
    if not changes or any(not cfg.get("_versions", {}).get(p) for p in files):
        raise ValueError("missing history or version")
    actions = [{"action": "create" if path == f"journal/{day}/index.html" else "update",
                "file_path": path, "content": content} for path, content in changes.items()]
    result = jp_site._HTTP("POST", jp_site._proj_url(cfg) + "/repository/commits", cfg["token"], {
        "branch": cfg["branch"], "commit_message": f"blog: {post['title'][:80]} (via Pulse)",
        "actions": jp_site._versioned(cfg, actions)})
    if not result.get("id"):
        raise ValueError("no receipt")
    jp_site._record_daily_post(db, "autumn", day, post["title"])
    return day


def _prepare(db, site, day, turn, state, cfg, *, preview=False):
    files = {}
    history = state.get("recent", [])
    titles = [r["title"] for r in history if r["site"] == site][-90:]
    if site == "autumn":
        inputs = autumn_journal.INPUT_PATHS
        if not preview:
            inputs += ("journal/index.html", "journal/feed.xml")
        files = {path: jp_site._fetch_file(cfg, path) for path in inputs}
        if any(not files[path] for path in inputs):
            raise ValueError("incomplete journal")
        entries = json.loads(files["journal/entries.json"])
        if not entries or entries[0]["date"] >= day.isoformat():
            raise ValueError("journal already current or not initialized")
        titles = [e["title"] for e in reversed(entries[:90])]
    try:
        prepared = (state.get("prepared") or {}).get(site, {})
        if ((not turn or (site == "autumn" and prepared.get("recovered"))) and prepared.get("day") == day.isoformat() and prepared.get("state") == "ready"
                and (site != "autumn" or prepared.get("source_version"))
                and prepared.get("source_version") == cfg.get("_versions", {}).get("index.html")):
            post, source = deepcopy(prepared["draft"]), prepared["editor"]
            if site == "bvtech":
                daily_editor.business_check(post, day)
            elif site == "autumn":
                # Recheck overnight and recovered drafts under the current
                # editorial rules. A rejection clears the draft in _one.
                post = daily_editor.validate(site, post, titles, day, autumn_journal.album(files))
        else:
            post, source = daily_editor.write(site, day, turn, titles, autumn_journal.album(files) if files else None)
    except Exception:
        if preview or turn < 1 or site == "autumn":
            raise
        options = {"recent": titles} if site == "bvtech" else {}
        post = daily_reserve.select(site, day, lambda t: jp_site.post_exists(db, site, t), **options)
        if not post:
            raise ValueError("no fresh edition")
        source = "editorial"
    daily_editor.distinct(post["title"], titles)
    key = publication_week.article_key(post if site != "autumn" else {"html": " ".join(post["paragraphs"])})
    if any(item["key"] == key for item in history):
        raise ValueError("repeated copy")
    if site == "autumn" and preview:
        # Validate HTML, duplication, and feed generation before reporting ready.
        autumn_journal.render(day.isoformat(), post, files)
    if site != "autumn":
        if jp_site.post_exists(db, site, post["title"]):
            raise ValueError("existing URL")
        post.update(date=day.isoformat(), daily_create_only=True, crumb=post["title"])
        if site == "bvtech":
            post.setdefault("tags", ["Small Business IT", "Field guide"])
    return post, source, key, files


def channel(site, day, cfg):
    if site == "news" and os.environ.get("PULSE_DISABLE_KEV_TICKER", "").strip().casefold() in {"1", "yes", "true", "on"}:
        return None
    return site if cfg["channels"].get(site) else None


def _briefing(db, now, state, stamp):
    # A separate deterministic editor. Neither a language model outage nor
    # the business article's draft state can consume this slot.
    from . import daily_kev
    post = daily_kev.prepare(db, now, state)
    slug = "bvtech-news-kev-" + stamp
    if post.get("slug") != slug or post.get("date") != stamp or not post.get("html"):
        raise ValueError("incorrect KEV edition")
    post.update(daily_create_only=True)
    return post, post.get("editor", "cisa"), slug, {}


def _one(db, now, cfg, site, force, results):
    from . import content_autopilot as engine
    day = jp_site.biz_now(now).date()
    stamp = day.isoformat()
    state = _raw(db)
    row = state.get(site, {})
    if row.get("day") != stamp:
        row = {"day": stamp, "attempts": 0}
    if row.get("state") in ("committed", "live"):
        _verify(db, site, row, state, now)
        return
    ch = channel(site, day, cfg)
    if not ch:
        return
    if cfg["last"].get(ch) == stamp:
        return
    # Hold other sites at their original attempt cap. Keep BVTech eligible
    # for spaced retries through the Texas evening, including after UTC midnight.
    if not force and (now < scheduled_at(ch, day, cfg)
                      or (site not in BVTECH and row["attempts"] > len(WAITS))
                      or (row.get("next") and now < datetime.fromisoformat(row["next"]))):
        return
    idx = row["attempts"]
    state[site] = row
    wait = WAITS[min(idx, len(WAITS)-1)]
    if site in BVTECH:
        wait = min(wait, 90)
    row.update(state="drafting", attempts=idx + 1, next=(now + timedelta(minutes=wait)).isoformat())
    _store(db, state)
    stage = "repository access"
    try:
        repo_site = "bvtech_news" if ch == "news" else site
        repo = jp_site.get_config(db, repo_site)
        if not repo["configured"]:
            raise ValueError("missing connection")
        # When a previous POST timed out, reconcile against its exact file.
        # Never switch to another slug until a definitive 404 is returned.
        candidate = row.get("pending")
        if candidate:
            if not jp_site.confirm_candidate(repo, candidate, stamp):
                row.pop("pending")
                candidate = None
        if not candidate:
            existing = jp_site.site_posted_today(db, repo_site, now, strict=True)
            if existing:
                row["state"] = "already_posted"
                _store(db, state)
                engine._mark(db, ch, ok=True, now=now, skipped=True)
                results[ch] = {"ok": True, "skipped_daily_cap": True, "detail": "Existing post in daily guard"}
                return
            if ch == "news":
                stage = "CISA catalog and briefing"
                post, source, key, files = _briefing(db, now, state, stamp)
            else:
                stage = "draft or quality review"
                post, source, key, files = _prepare(db, site, day, idx, state, repo)
            slug = stamp if site == "autumn" else post["slug"] if ch == "news" else jp_site._slugify(post["title"])
            _url(site, slug)
            path = (f"journal/{stamp}/index.html" if site == "autumn" else
                    f"{slug}/index.html" if site == "jp" else f"blog/{slug}.html")
            candidate = dict(slug=slug, title=post["title"], editor=source, channel=ch, key=key, path=path)
            if site in BVTECH:
                candidate["noindex"] = bool(post.get("noindex"))
                post.update(author="BVTech LLC", edition=ch, editor=source)
            if ch == "news":
                candidate["metadata"] = deepcopy(post.get("metadata") or {})
            row["pending"] = candidate
            _store(db, state)
            stage = "commit or listing"
            if site == "autumn":
                _journal(db, repo, stamp, files, post)
            else:
                receipt = jp_site.publish(db, post, site=repo_site)
                if not receipt.get("ok") or not receipt.get("sha") or receipt.get("slug") != slug:
                    raise ValueError("no commit")
        ch = candidate["channel"]
        row.pop("pending", None)
        row.pop("issue", None)
        if site == "autumn":
            # Supersede a held overnight attempt after a valid live composition.
            state.setdefault("prepared", {}).pop("autumn", None)
        row.update(candidate, state="committed", next=(now + timedelta(minutes=3)).isoformat())
        if ch == "news":
            # Only committed (including reconciled) reports advance the baseline.
            state["kev_last"] = deepcopy(row["metadata"])
        else:
            state["recent"] = (state.get("recent", []) + [dict(site=site, title=row["title"], key=row["key"])])[-400:]
        _store(db, state)
    except Exception as exc:
        db.rollback()
        if row.get("state") == "committed":
            raise
        if site == "autumn":
            row["issue"] = ("archive_write" if stage == "commit or listing" else
                            "repository" if stage == "repository access" else _problem(exc))
            if stage == "draft or quality review":
                state.setdefault("prepared", {}).pop("autumn", None)
        elif site in BVTECH:
            row["issue"] = ("archive_write" if stage == "commit or listing" else
                            "repository" if stage == "repository access" else
                            "catalog" if ch == "news" else _problem(exc))
        row["state"] = "retry" if site in BVTECH or idx < len(WAITS) else "held"
        _store(db, state)
        detail = ("Waiting to retry " if row["state"] == "retry" else "Review required for ") + stage
        engine._mark(db, ch, ok=False, error=detail, now=now)
        if idx in (1, len(WAITS)):
            engine._notify_fail(db, ch, detail)
        results[ch] = {"ok": False, "detail": detail}
        return
    engine._mark(db, ch, ok=True, now=now)
    results[ch] = {"ok": True, "detail": _url(site, row["slug"]) + " · committed, public check pending"}
    if ch == "bvtech" and "post" in locals():
        from ..models import BlogPost
        db.add(BlogPost(title=post["title"], excerpt=post["excerpt"], html=post["html"],
                        status="posted", url=_url(site, row["slug"]), source="autopilot"))
        db.commit()


def preparation(db):
    """Report eligibility only. Never return draft text, sources or credentials."""
    rows = _raw(db).get("prepared", {})
    return {site: {k: row[k] for k in ("day", "state", "editor", "issue") if k in row}
            for site, row in rows.items() if site in SITES}


def _problem(exc):
    # Never disclose a provider response, submitted copy or service credentials.
    if isinstance(exc, HTTPError):
        return {400: "provider_request", 401: "provider_auth", 403: "provider_access",
                404: "provider_model", 413: "provider_size", 429: "provider_quota"}.get(exc.code, "provider")
    if isinstance(exc, (URLError, OSError)):
        return "network"
    if isinstance(exc, json.JSONDecodeError):
        return "json"
    if isinstance(exc, (KeyError, IndexError, TypeError)):
        return "response_shape"
    if isinstance(exc, ValueError):
        return {"Album unavailable": "album", "incomplete journal": "archive_read",
                "unverified memory": "memory_review", "reflection length": "length",
                "reflection detail": "subject", "paragraphs": "paragraphs",
                "journal style": "style", "unsupported detail": "unsupported_detail",
                "missing photo detail": "photo_detail", "Repeated journal entry": "repeated_text",
                "journal already current or not initialized": "archive_date",
                "no free provider": "missing_provider", "article": "article_review",
                "field note": "garden_review", "copy": "copy_review",
                "existing URL": "existing_path", "recent headline": "similar_title",
                "repeated copy": "repeated_text"}.get(str(exc), "format")
    return "preparation"


def prepare_next(db, now, cfg):
    """Start drafts overnight, one site per tick. Publishing still requires a fresh
    daily guard, unique article path at send time.
    This is never called by the public health endpoint.
    """
    if not cfg["enabled"]:
        return
    overnight = now.hour < min(12, cfg["hour_utc"])
    day = jp_site.biz_now(now.replace(hour=cfg["hour_utc"]) if overnight else now).date()
    # A rollout or restart in the morning can miss the overnight drafting pass.
    if not overnight and not cfg["channels"].get("autumn"):
        return
    if day < START:
        return
    state = _raw(db)
    recovery = not overnight and now >= scheduled_at("autumn", day, cfg)
    if recovery:
        # Keep the publishing backoff. Only replace a rejected draft during
        # that wait. A pending commit must be reconciled before any new copy.
        delivery = state.get("autumn", {})
        if (delivery.get("day") != day.isoformat() or delivery.get("state") != "retry"
                or delivery.get("pending") or not delivery.get("next")
                or now >= datetime.fromisoformat(delivery["next"])):
            return
    drafts = state.setdefault("prepared", {})
    for site in (SITES if overnight else ("autumn",)):
        prev = drafts.get(site, {})
        if channel(site, day, cfg) != site:
            continue
        if prev.get("day") != day.isoformat():
            prev = {}
        count = prev.get("checks", 0)
        if (prev.get("state") == "ready" or count >= 5
                or (prev.get("after") and now < datetime.fromisoformat(prev["after"]))):
            continue
        # Reserve the retry window before I/O. A restarted worker can recover.
        delay = (5, 15, 45, 120, 240)[count]
        row = {"day": day.isoformat(), "state": "checking", "checks": count + 1,
               "after": (now + timedelta(minutes=delay)).isoformat()}
        drafts[site] = row
        _store(db, state)
        try:
            repo = jp_site.get_config(db, site)
            if not repo.get("configured"):
                raise ValueError("connection")
            page = "journal/entries.json" if site == "autumn" else "blog/index.html"
            if not jp_site._fetch_file(repo, page):
                raise ValueError("archive unavailable")
            row["state"] = "awaiting_draft"
            draft, label, _, _ = _prepare(db, site, day, count, state, repo, preview=True)
            row.update(state="ready", draft=draft, editor=label, recovered=recovery,
                       source_version=repo.get("_versions", {}).get("index.html"))
        except Exception as exc:
            db.rollback()
            if row["state"] == "checking":
                row["state"] = "repository_unverified"
            else:
                row["issue"] = _problem(exc)
        _store(db, state)
        return


def run(db, now, cfg, force=False):
    results = {}
    for site in CHANNELS:
        try:
            _one(db, now, cfg, site, force, results)
        except Exception:
            db.rollback()
            results[site] = {"ok": False, "detail": "Unable to record publishing state"}
    return results
