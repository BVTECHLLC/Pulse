"""Static, dated editions of Autumn's journal for the memorial on Cloudflare Pages.

Extract only the public album image fields. No private messages or submitted memories.
"""
from datetime import date, datetime, timezone
from email.utils import format_datetime
from html import escape
from html.parser import HTMLParser
import json
import re
from xml.etree import ElementTree as ET
from zoneinfo import ZoneInfo

BASE = "https://autumnpolasek.com"
JOURNAL = BASE + "/journal/"
INPUT_PATHS = ("journal/entries.json", "sitemap.xml")
START = date(2026, 12, 28)
BLOG = {"@type": "Blog", "@id": JOURNAL + "#blog", "name": "Autumn’s Journal", "url": JOURNAL}
SEED = "journal/2026-12-28/index.html"
INPUT_PATHS += ("index.html", SEED)


class _Album(HTMLParser):
    """Use only local images from published album figures. Never process visitor copy."""
    def __init__(self):
        super().__init__()
        self.rows = []
        self.anchor = ""

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "figure":
            self.anchor = fields.get("id") or ""
        if tag == "img" and re.fullmatch(r"photo-[a-z0-9-]+|puppy-days|first-ride", self.anchor):
            m = re.fullmatch(r"/assets/img/([a-z0-9-]+)[.]jpg", fields.get("src", ""))
            if m and fields.get("alt"):
                self.rows.append((m[1], _text(fields["alt"], 400), self.anchor,
                                  int(fields["width"]), int(fields["height"])))

    def handle_endtag(self, tag):
        if tag == "figure":
            self.anchor = ""


def album(files):
    parser = _Album()
    parser.feed(files["index.html"])
    rows = parser.rows
    if len(rows) < 3 or len(set(row[0] for row in rows)) != len(rows):
        raise ValueError("Album unavailable")
    return rows


def identity(files):
    raw = files[SEED].partition('<script type="application/ld+json">')[2].partition('</script>')[0]
    graph = json.loads(raw)
    return graph["publisher"], graph["about"]


FOCUS = (
    "Begin with the smallest telling detail in the first photo and follow it into the second.",
    "How would someone recognize Autumn's company if they could only see the edges of these pictures?",
    "Pick one everyday object. Why might its place in this album matter years later?",
    "Where the description gives a direction, follow it. Otherwise, notice an object near Autumn.",
    "Notice what a child might point to first. Let a question about one small detail hang in the air.",
    "Notice what can and cannot be heard in a still picture. Leave the silence intact.",
    "Describe how Autumn occupies space. Let one physical detail carry the feeling.",
    "Start with the background, then come back to Autumn. What might a neatly cropped portrait lose?",
    "Think about how the photographs were framed and what a family might choose to keep.",
    "Look at the posture in each picture and end on one specific gesture, without interpreting her thoughts.",
    "Write for someone saving a photo of a beloved dog. End on a line short enough to fit on the back of a print.",
)


def _parse_day(day):
    parsed = date.fromisoformat(day)
    if day != parsed.isoformat() or parsed < START:
        raise ValueError("Invalid journal date")
    return parsed


def _pair(day, photos):
    # With an odd album size these offsets visit all 300 unordered pairs
    # before repeating. Change the writing focus on the next pass.
    offset = (_parse_day(day) - START).days
    batch, first = divmod(offset, len(photos))
    second = (first + 1 + batch % (len(photos) // 2)) % len(photos)
    return photos[first], photos[second]


def brief(day, photos):
    """Provide a prompt with public evidence, never submissions from visitors."""
    return {
        "subject": "Autumn, the dog in this public photo album",
        "photos": [{"description": re.sub(r"\bJordan(?: Polasek)?\b", "a person", p[1])}
                   for p in _pair(day, photos)],
        "focus": FOCUS[(_parse_day(day) - START).days % len(FOCUS)],
        "voice": ("A third-person, present-tense reading of two family photographs. "
                  "Use only visible details in these descriptions. Do not assume the photos were "
                  "taken together or invent thoughts, dialogue, habits, dates, weather, locations, "
                  "events, memories, advice about grief or personal testimony. Do not sign for Jordan."),
    }


def _label(day):
    parsed = _parse_day(day)
    return f"{parsed:%B} {parsed.day}, {parsed.year}"


def _text(value, limit):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise ValueError("Invalid journal text")
    if re.search(r"[<>\x00-\x08\x0b-\x1f]|https?://|www\.|\*\*|\]\(", value, re.I):
        raise ValueError("Journal requires plain text")
    return " ".join(value.split())


def _picture(photo, eager=True):
    name, alt, anchor, w, h = photo
    path = "/assets/img/" + name
    priority = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return f"""<figure>
<a href="/#{anchor}"><picture><source type="image/webp" srcset="{path}-w680-v1.webp">
<img src="{path}.jpg" alt="{escape(alt)}" width="{w}" height="{h}" {priority}></picture></a>
<figcaption>{escape(alt)}</figcaption>
</figure>"""


def _page(path, title, description, graph, image, body):
    url = BASE + path
    title, description = escape(title), escape(description)
    ld = json.dumps({"@context": "https://schema.org", **graph}, ensure_ascii=False).replace("<", "\\u003c")
    kind = "article" if graph["@type"] == "BlogPosting" else "website"
    return f"""<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{description}">
<link rel="canonical" href="{url}">
<link rel="alternate" type="application/rss+xml" title="Autumn’s Journal" href="/journal/feed.xml">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#F8F2E7">
<meta property="og:type" content="{kind}">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta property="og:image" content="{BASE}/assets/img/{image[0]}.jpg">
<meta property="og:image:alt" content="{escape(image[1])}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="preload" href="/assets/fonts/CrimsonPro-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/journal/album.css">
<script type="application/ld+json">{ld}</script>
</head>
<body>
<a class="skip" href="#main">Skip to journal</a>
<header><a class="brand" href="/">{escape(graph["about"]["name"])}</a>
<nav aria-label="Memorial"><a href="/#gallery">Album</a><a href="/#letter">Jordan’s letter</a><a href="/film/">Film</a></nav></header>
<main id="main">
{body}
</main>
<footer>
<p>In memory of {escape(graph["about"]["name"])}</p>
<nav aria-label="More from the memorial"><a href="/">Her story</a><a href="/#share">Share a memory</a><a href="/journal/feed.xml">RSS feed</a></nav>
</footer>
</body>
</html>
"""


def _post(meta, paragraphs, previous, photos, person, subject):
    day = meta["date"]
    first, second = _pair(day, photos)
    url = JOURNAL + day + "/"
    graph = {
        "@type": "BlogPosting", "@id": url + "#entry", "mainEntityOfPage": url, "url": url,
        "headline": meta["title"], "description": meta["summary"], "inLanguage": "en-US",
        "datePublished": meta["published"], "about": subject, "isPartOf": BLOG, "publisher": person,
        "image": [BASE + "/assets/img/" + p[0] + ".jpg" for p in (first, second)],
        "isBasedOn": BASE + "/#gallery",
    }
    older = (f'<a href="/journal/{previous["date"]}/">← {escape(previous["title"])}</a>'
             if previous else '<a href="/#story">Read Autumn’s story</a>')
    copy = "\n".join(f"<p>{escape(p)}</p>" for p in paragraphs)
    body = f"""<article>
<div class="mast"><a class="kicker" href="/journal/">Autumn’s Journal</a>
<h1>{escape(meta['title'])}</h1>
<time datetime="{day}">{_label(day)}</time></div>
<div class="pair">{_picture(first)}{_picture(second)}</div>
<div class="prose">
{copy}
</div>
<aside>From <a href="https://jordanpolasek.com/">{escape(person["name"])}</a>’s memorial for Autumn, his Goldendoodle.
This AI-assisted reflection draws on the <a href="/#gallery">family album</a>.
Read <a href="/#letter">Jordan’s own letter to Autumn</a>.</aside>
<nav class="turn" aria-label="Journal">{older}<a href="/journal/">All entries</a></nav>
</article>"""
    return _page(f"/journal/{day}/", meta["title"] + " | Autumn’s Journal", meta["summary"], graph, first, body)


def _archive(entries, photos, person, subject):
    lead = entries[0]
    day = lead["date"]
    photo = _pair(day, photos)[0]
    summary = f"A daily photo journal about Autumn, {person['name']}’s Goldendoodle, told through pairs of pictures from her family album."
    graph = {**BLOG, "description": summary, "inLanguage": "en-US", "about": subject, "publisher": person,
             "isPartOf": {"@id": BASE + "/#website"},
             "blogPost": [{"@type": "BlogPosting", "headline": item["title"], "url": JOURNAL + item["date"] + "/"}
                          for item in entries[:10]]}
    archive = []
    for item in entries[1:]:
        when = item["date"]
        archive.append(f'<li><a href="/journal/{when}/"><time datetime="{when}">{_label(when)}</time>'
                       f'<span>{escape(item["title"])}</span></a></li>')
    earlier = '<section><h2>Earlier entries</h2><ol>' + '\n'.join(archive) + '</ol></section>' if archive else ""
    body = f"""<div class="mast">
<p class="kicker">The family album</p>
<h1>Autumn’s Journal</h1>
<p class="dek">Each day, two photographs of Autumn, the Goldendoodle who rode along with
<a href="https://jordanpolasek.com/">{escape(person["name"])}</a> from morning errands to the Texas coast.</p></div>
<article class="lead">
{_picture(photo)}
<div><time datetime="{day}">{_label(day)}</time>
<h2><a href="/journal/{day}/">{escape(lead['title'])}</a></h2>
<p>{escape(lead["summary"])}</p>
<a class="read" href="/journal/{day}/">Read the entry →</a></div>
</article>
{earlier}
<aside><h2>About the journal</h2>
<p>Jordan created this memorial for Autumn. The photographs come from her <a href="/#gallery">family album</a>.
Each entry pairs two pictures with an AI-assisted reflection. Each date marks publication. The photographs may be years apart.</p>
<p>For Jordan’s own words, read <a href="/#letter">his letter to Autumn</a> or visit <a href="/#past-notes">his collection of short notes and Scripture</a>.</p></aside>"""
    return _page("/journal/", f"Autumn’s Journal | {person['name']}’s family album", summary, graph, photo, body)


def _feed(entries):
    items = []
    for item in entries[:30]:
        url = JOURNAL + item["date"] + "/"
        published = format_datetime(datetime.fromisoformat(item["published"]).astimezone(timezone.utc), usegmt=True)
        items.append(f"""<item><title>{escape(item["title"])}</title><link>{url}</link>
<guid isPermaLink="true">{url}</guid><pubDate>{published}</pubDate>
<description>{escape(item["summary"])}</description></item>""")
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Autumn’s Journal</title><link>{JOURNAL}</link><language>en-US</language>
<description>Daily reflections from the family album in memory of Autumn.</description>
<atom:link href="{JOURNAL}feed.xml" rel="self" type="application/rss+xml"/>
{chr(10).join(items)}
</channel></rss>
"""


def _sitemap(xml, day):
    # Preserve all existing video and image metadata. Refuse a mismatched day.
    tree = ET.fromstring(xml)
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    if tree.tag != ns + "urlset" or xml.count("</urlset>") != 1:
        raise ValueError("Unexpected memorial sitemap")
    links = [node.text for node in tree.iter(ns + "loc")]
    if BASE + "/" not in links or JOURNAL + day + "/" in links:
        raise ValueError("Memorial sitemap out of sync")
    def row(path):
        return f"<url><loc>{path}</loc><lastmod>{day}</lastmod></url>"
    if JOURNAL in links:
        pattern = r"<url>\s*<loc>" + re.escape(JOURNAL) + r"</loc>\s*<lastmod>[^<]+</lastmod>\s*</url>"
        xml, n = re.subn(pattern, row(JOURNAL), xml)
        if n != 1:
            raise ValueError("Cannot safely update journal sitemap entry")
    else:
        xml = xml.replace("</urlset>", "  " + row(JOURNAL) + "\n</urlset>")
    return xml.replace("</urlset>", "  " + row(JOURNAL + day + "/") + "\n</urlset>")


def render(day: str, entry: dict, files: dict[str, str]) -> dict[str, str]:
    """Return a single atomic set of GitLab file changes. Never edit a past entry."""
    _parse_day(day)
    entries = json.loads(files[INPUT_PATHS[0]])
    if not isinstance(entries, list) or (not entries and day != START.isoformat()):
        raise ValueError("Missing journal history")
    dates = [item["date"] for item in entries]
    if dates != sorted(set(dates), reverse=True):
        raise ValueError("Journal archive out of order")
    for dt in dates:
        _parse_day(dt)
    if day in dates:
        return {}
    if dates and day < dates[0]:
        raise ValueError("Out-of-order journal day")
    title = _text(entry["title"], 140)
    raw = entry["paragraphs"]
    if not isinstance(raw, list) or not 2 <= len(raw) <= 5:
        raise ValueError("Expected two to five paragraphs")
    paragraphs = [_text(p, 1600) for p in raw]
    if not 65 <= len(" ".join(paragraphs).split()) <= 400:
        raise ValueError("Invalid journal length")
    summary = paragraphs[0]
    if len(summary) > 165:
        stops = [m.end() for m in re.finditer(r"[.!?](?=\s)", summary) if 48 <= m.end() <= 165]
        summary = summary[:stops[-1]] if stops else summary[:162].rsplit(" ", 1)[0].rstrip(".,!?…") + "…"
    if any(item["title"].casefold() == title.casefold() or item.get("summary") == summary for item in entries[:90]):
        raise ValueError("Repeated journal entry")
    local = datetime.now(ZoneInfo("America/Chicago"))
    published = datetime.combine(_parse_day(day), local.timetz()).isoformat(timespec="seconds")
    meta = {"date": day, "title": title, "summary": summary, "published": published}
    photos = album(files)
    person, subject = identity(files)
    post = _post(meta, paragraphs, entries[0] if entries else None, photos, person, subject)
    entries.insert(0, meta)
    # Only the feed needs full summaries. Keep the lifetime archive small.
    if len(entries) > 30:
        entries[30] = {k: entries[30][k] for k in ("date", "title")}
    return {f"journal/{day}/index.html": post, "journal/index.html": _archive(entries, photos, person, subject),
            "journal/feed.xml": _feed(entries), INPUT_PATHS[0]: json.dumps(entries, ensure_ascii=False) + "\n",
            INPUT_PATHS[1]: _sitemap(files[INPUT_PATHS[1]], day)}
