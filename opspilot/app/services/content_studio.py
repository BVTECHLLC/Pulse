"""v0.34 Content Studio — generate publish-ready, on-brand pages for BVTech.org.

This turns a title + body into a complete blog/security-advisory HTML page that
matches bvtech.org exactly. Two modes:

  * TEMPLATE-CLONE (preferred, pixel-perfect): given the HTML of an existing
    bvtech.org blog post as a skeleton, we swap in the new <title>, meta
    description, canonical/OG URLs, schema.org JSON-LD, <h1>, the dateline, and
    the article body — keeping the site's real header, footer, fonts, and CSS.
    Use this on the Linode box / in the website repo where a real post exists.

  * STANDALONE (no skeleton needed): a self-contained on-brand page using the
    BVTech design tokens, so previews work anywhere (e.g. inside the portal)
    before the website repo is wired up.

The text the post is *about* is written by Claude (daily, headless); this module
is the deterministic wrapper that makes the output safe to drop into /blog/.
No tenant data is ever embedded — these are public threat/advisory articles.
"""
from __future__ import annotations

import html
import re
from datetime import date as _date

SITE = "https://bvtech.org"
AUTHOR = "Jordan Polasek"
AUTHOR_URL = "https://jordanpolasek.com"
OG_IMAGE = f"{SITE}/assets/img/og-image.jpg"
PLANTS_SITE = "https://tx-plants.com"
_ARTICLE_IMAGES = {
    PLANTS_SITE: f"{PLANTS_SITE}/assets/img/tunnel-entrance.jpg",
    AUTHOR_URL: f"{AUTHOR_URL}/assets/img/jordan-network.jpg",
}


# --------------------------------------------------------------------------- #
# Text helpers
# --------------------------------------------------------------------------- #
def slugify(title: str) -> str:
    s = (title or "").lower()
    s = re.sub(r"[‘’“”]", "", s)   # smart quotes
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return re.sub(r"-{2,}", "-", s)[:90] or "post"


def _inline(text: str) -> str:
    """Escape, then re-enable a tiny, safe markdown subset: **bold**, *italic*,
    [text](url), and `code`. URLs are restricted to http(s)/mailto."""
    t = html.escape(text, quote=False)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", t)

    def _link(m):
        label, url = m.group(1), m.group(2)
        if not re.match(r"^(https?://|mailto:|/)", url):
            return label
        return f'<a href="{html.escape(url, quote=True)}">{label}</a>'

    return re.sub(r"\[([^\]]+)\]\(([^)]+)\)", _link, t)


def markdown_lite(body: str) -> str:
    """Convert a lightweight markdown body to the site's article HTML:
    `## h2`, `### h3`, `- ` bullet lists, `> ` callouts, and paragraphs."""
    out: list[str] = []
    lines = (body or "").replace("\r\n", "\n").split("\n")
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        if not line.strip():
            i += 1
            continue
        if line.startswith("### "):
            out.append(f"<h3>{_inline(line[4:].strip())}</h3>")
        elif line.startswith("## "):
            out.append(f"<h2>{_inline(line[3:].strip())}</h2>")
        elif line.startswith("# "):
            out.append(f"<h2>{_inline(line[2:].strip())}</h2>")  # h1 is the title
        elif line.startswith(("- ", "* ")):
            items = []
            while i < len(lines) and lines[i].strip().startswith(("- ", "* ")):
                items.append(f"<li>{_inline(lines[i].strip()[2:])}</li>")
                i += 1
            out.append("<ul>" + "".join(items) + "</ul>")
            continue
        elif line.startswith(">"):
            # v1.47.7: consecutive quote lines become ONE blockquote, and the
            # markdown INSIDE the quote renders too. The old branch emitted the
            # raw text per line, so "> ## Heading" leaked literal ## into pages
            # and a bare ">" spacer line became a stray <p>&gt;</p>.
            qlines = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                qlines.append(lines[i].strip().lstrip(">").strip())
                i += 1
            inner: list[str] = []
            j = 0
            while j < len(qlines):
                ql = qlines[j]
                if not ql:
                    j += 1
                    continue
                if ql.startswith(("# ", "## ", "### ")):
                    inner.append(f"<strong>{_inline(ql.lstrip('#').strip())}</strong>")
                elif ql.startswith(("- ", "* ")):
                    items = []
                    while j < len(qlines) and qlines[j].startswith(("- ", "* ")):
                        items.append(f"<li>{_inline(qlines[j][2:].strip())}</li>")
                        j += 1
                    inner.append("<ul>" + "".join(items) + "</ul>")
                    continue
                else:
                    inner.append(f"<p>{_inline(ql)}</p>")
                j += 1
            out.append("<blockquote>" + "".join(inner) + "</blockquote>")
            continue
        else:
            out.append(f"<p>{_inline(line.strip())}</p>")
        i += 1
    return "\n".join(out)


def _excerpt(body: str, limit: int = 155) -> str:
    text = re.sub(r"[#>*`\-]", "", (body or "")).strip()
    text = re.sub(r"\s+", " ", text)
    return (text[:limit].rsplit(" ", 1)[0] + "…") if len(text) > limit else text


def _excerpt_from_html(html_body: str, limit: int = 155) -> str:
    """Derive a plain-text excerpt from HTML — even a full rendered page.

    v1.79: strip non-content regions BEFORE removing tags. The v8 tx-plants /
    bvtech article templates embed a `<style>` block (the ".art-hero{…}" hero)
    and a `<head><title>` inside the rendered page; the old "replace every tag
    with a space" left the TEXT inside <style>/<script>/<head>/<title> behind,
    so excerpts leaked raw CSS ("… .art-hero{background:var(--ink)…}"). Drop
    those regions first, then prefer the first real <p>/<h*> body text."""
    src = html_body or ""
    # Remove head + non-content blocks whose text must never surface in a blurb.
    src = re.sub(r"(?is)<head\b.*?</head>", " ", src)
    src = re.sub(r"(?is)<(style|script|template|noscript)\b.*?</\1>", " ", src)
    # Prefer the first substantial paragraph/heading of the actual body.
    body_m = re.search(r"(?is)<body\b[^>]*>(.*?)</body>", src)
    body = body_m.group(1) if body_m else src
    for m in re.finditer(r"(?is)<(p|h[1-6]|li)\b[^>]*>(.*?)</\1>", body):
        chunk = re.sub(r"<[^>]+>", " ", m.group(2))
        chunk = re.sub(r"\s+", " ", html.unescape(chunk)).strip()
        # Skip empty shells and CSS-looking junk (a stray inline style/selector).
        if len(chunk) >= 40 and "{" not in chunk and "}" not in chunk:
            return (chunk[:limit].rsplit(" ", 1)[0] + "…") if len(chunk) > limit else chunk
    # Fallback: strip everything, drop any residual CSS-rule text, then truncate.
    text = re.sub(r"<[^>]+>", " ", body)
    text = re.sub(r"\{[^{}]*\}", " ", html.unescape(text))   # kill CSS-rule bodies
    text = re.sub(r"\s+", " ", text).strip()
    return (text[:limit].rsplit(" ", 1)[0] + "…") if len(text) > limit else text


# --------------------------------------------------------------------------- #
# Post model (plain dict in, validated here)
# --------------------------------------------------------------------------- #
def normalize_post(post: dict) -> dict:
    title = (post.get("title") or "").strip()
    if not title:
        raise ValueError("title is required")
    body = post.get("body") or ""
    # A post may arrive as lightweight markdown (`body`) OR as already-rendered
    # HTML (`html`) — the AI writers and the "publish this exact post" path both
    # return HTML. Honor it directly; only fall back to markdown conversion.
    html_body = (post.get("html") or "").strip()
    slug = post.get("slug") or slugify(title)
    pub = post.get("date") or _date.today().isoformat()
    desc = (post.get("description") or post.get("excerpt")
            or (_excerpt(body) if body else _excerpt_from_html(html_body))).strip()
    # Site/brand are overridable per post so the SAME renderer publishes correctly
    # to bvtech.org OR jordanpolasek.com (defaults keep BVTech behavior intact).
    site = (post.get("site") or SITE).rstrip("/")
    org = post.get("org") or "BVTech LLC"
    author_url = post.get("author_url") or AUTHOR_URL
    og_image = post.get("og_image") or _ARTICLE_IMAGES.get(site, f"{site}/assets/img/og-image.jpg")
    # Public URLs are independent of the .html files in the repository.
    if site == PLANTS_SITE:
        url = f"{site}/blog/{slug}"
        org = "Texas Roots"
    elif site == AUTHOR_URL or post.get("path_style") == "slug-folder":
        url = f"{site}/{slug}/"
        if site == AUTHOR_URL:
            org = AUTHOR
    else:
        url = f"{site}/blog/{slug}.html"
    return {
        "title": title,
        "slug": slug,
        "date": pub,
        "description": desc,
        "keywords": (post.get("keywords") or "").strip(),
        "author": post.get("author") or AUTHOR,
        "kind": post.get("kind") or "blog",   # blog | advisory
        "body_html": html_body or markdown_lite(body),
        "site": site,
        "org": org,
        "author_url": author_url,
        "og_image": og_image,
        "url": url,
        "modified": post.get("modified"),
        "faq": post.get("faq") or [],
        "section": post.get("articleSection") or post.get("section"),
    }


def _schema_blocks(p: dict) -> str:
    import json
    site = p.get("site", SITE)
    org = p.get("org", "BVTech LLC")
    breadcrumb = {"@context": "https://schema.org", "@type": "BreadcrumbList",
                  "itemListElement": [
                      {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{site}/"},
                      {"@type": "ListItem", "position": 2, "name": "Blog", "item": f"{site}/blog/"},
                      {"@type": "ListItem", "position": 3, "name": p["title"]}]}
    article = {"@context": "https://schema.org", "@type": "BlogPosting",
               "headline": p["title"],
               "author": {"@type": "Person", "name": p["author"], "url": p.get("author_url", AUTHOR_URL),
                          "@id": f"{site}/#founder"},
               "publisher": {"@type": "Organization", "name": org, "url": site,
                             "@id": f"{site}/#org",
                             "logo": {"@type": "ImageObject", "url": f"{site}/assets/img/logo.png"}},
               "url": p["url"], "mainEntityOfPage": p["url"],
               "datePublished": p["date"], "dateModified": p.get("modified") or p["date"],
               "image": p.get("og_image", OG_IMAGE), "inLanguage": "en",
               "description": p["description"]}
    if site == SITE and p["author"] == org:
        article["author"] = {"@type": "Organization", "@id": f"{site}/#org", "name": org, "url": site + "/"}
    if site in _ARTICLE_IMAGES:
        person = {"@type": "Person", "name": AUTHOR, "@id": AUTHOR_URL + "/#person",
                  "url": AUTHOR_URL + "/"}
        article["author"] = person if p["author"] == AUTHOR else {
            "@type": "Person", "name": p["author"]}
        if site == PLANTS_SITE:
            article["@id"] = p["url"] + "#article"
            article["isPartOf"] = {"@id": site + "/blog/#blog"}
            article["publisher"] = {
                "@type": "Organization", "name": org, "url": site + "/",
                "@id": site + "/#organization",
                "logo": {"@type": "ImageObject", "url": site + "/assets/favicon/icon-512.png"},
            }
        else:
            article["@id"] = p["url"] + "#post"
            article["publisher"] = person
        if p.get("section"):
            article["articleSection"] = p["section"]
    if p["keywords"]:
        article["keywords"] = p["keywords"]
    def script(data: dict) -> str:
        payload = json.dumps(data).replace("<", "\\u003c")
        return f'<script type="application/ld+json">{payload}</script>'

    out = script(breadcrumb) + "\n" + script(article)
    if p.get("faq"):                     # v1.101: FAQPage for answer engines (AEO)
        faq = {"@context": "https://schema.org", "@type": "FAQPage",
               "mainEntity": [{"@type": "Question", "name": q,
                               "acceptedAnswer": {"@type": "Answer", "text": a}}
                              for q, a in p["faq"]]}
        out += "\n" + script(faq)
    return out


# --------------------------------------------------------------------------- #
# Mode 1 — template clone (pixel-perfect parity with the live site)
# --------------------------------------------------------------------------- #
# Content wrappers we try, in order, when transplanting the body. Starting with
# bvtech.org's `.article-body` keeps that site byte-identical; later classes
# (e.g. jordanpolasek.com's `.content`) let the SAME cloner work on other sites
# WITHOUT nuking a sibling <h1>/byline that lives outside the content wrapper.
_CONTENT_CLASSES = ("article-body", "content", "post-content", "entry-content",
                    "single-content", "article-content", "post-body")


def element_inner_span(h: str, cls: str | None = None, marker: str | None = None
                       ) -> tuple[int, int] | None:
    """(start, end) of the INNER html of an element, found with a real parser so
    nested tags are balanced. v1.99: the old regex matched a wrapper "up to the
    first </div>", so any nested box inside an old post's body (a callout, a
    figure) stopped the cut early and the rest of the OLD article stayed on the
    new page; `\bcontent\b` also matched classes like "hero-content".
      cls    - the first element whose class TOKENS include `cls` exactly,
               skipping anything inside <header>/<nav>;
      marker - else the element that DIRECTLY contains the text `marker`'s tag
               (used to recover the body Pulse inserted into a damaged page)."""
    from html.parser import HTMLParser
    lines = h.split("\n")
    offs = [0]
    for ln in lines:
        offs.append(offs[-1] + len(ln) + 1)
    void = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
            "meta", "source", "track", "wbr"}
    mpos = h.find(marker) if marker else -1

    class _P(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=False)
            self.stack: list[list] = []          # [tag, inner_start, wanted]
            self.found: tuple[int, int] | None = None
            self.best_marker: tuple[int, int] | None = None

        def _off(self):
            ln, col = self.getpos()
            return offs[ln - 1] + col

        def handle_starttag(self, tag, attrs):
            if self.found or tag in void:
                return
            start = self._off()
            end_of_tag = h.find(">", start) + 1
            toks = (dict(attrs).get("class") or "").split()
            in_chrome = any(t[0] in ("header", "nav") for t in self.stack)
            wanted = bool(cls) and cls in toks and not in_chrome
            self.stack.append([tag, end_of_tag, wanted])

        def handle_endtag(self, tag):
            if self.found:
                return
            for i in range(len(self.stack) - 1, -1, -1):
                if self.stack[i][0] == tag:
                    t, inner_start, wanted = self.stack[i]
                    inner_end = self._off()
                    del self.stack[i:]
                    if wanted:
                        self.found = (inner_start, inner_end)
                    elif mpos >= 0 and inner_start <= mpos < inner_end:
                        # the smallest element containing the marker tag = the
                        # wrapper Pulse inserted the body into
                        if self.best_marker is None or (inner_end - inner_start) < \
                                (self.best_marker[1] - self.best_marker[0]):
                            self.best_marker = (inner_start, inner_end)
                    return

    pr = _P()
    try:
        pr.feed(h)
        pr.close()
    except Exception:  # noqa: BLE001
        return None
    return pr.found if cls else pr.best_marker


def _article_head(h: str, p: dict) -> str:
    """Replace only article metadata in a cloned JP or Texas Roots page.

    Both sites have templates with missing, repeated or reordered attributes.
    Do not copy the previous post's URL, publication date, headline or preview.
    """
    head, end, rest = h.partition("</head>")
    if not end:
        return h
    head = re.sub(r"<title\b[^>]*>.*?</title>", "", head, flags=re.S | re.I)
    head = re.sub(r'''<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>''', "", head, flags=re.I)
    head = re.sub(r'''<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:description|author|'''
                  r'''og:(?:site_name|type|url|title|description|image(?::[^"']+)?)|'''
                  r'''twitter:(?:card|url|title|description|image(?::[^"']+)?)|article:[^"']+)["'][^>]*>''',
                  "", head, flags=re.I)
    head = re.sub(r'''<script\b[^>]*\btype\s*=\s*["']application/ld\+json["'][^>]*>.*?</script>''',
                  "", head, flags=re.S | re.I)
    meta = {
        "author": p["author"], "description": p["description"], "og:type": "article",
        "og:site_name": p["org"], "og:title": p["title"], "og:description": p["description"],
        "og:url": p["url"], "og:image": p["og_image"], "article:published_time": p["date"],
        "article:modified_time": p["modified"] or p["date"],
        "twitter:card": "summary_large_image", "twitter:title": p["title"],
        "twitter:description": p["description"], "twitter:image": p["og_image"],
    }
    tags = [f'<title>{html.escape(p["title"])} | {html.escape(p["org"])}</title>',
            f'<link rel="canonical" href="{html.escape(p["url"])}">']
    for key, value in meta.items():
        attr = "property" if key.startswith(("og:", "article:")) else "name"
        tags.append(f'<meta {attr}="{key}" content="{html.escape(value)}">')
    tags.append(_schema_blocks(p))
    return head.rstrip() + "\n" + "\n".join(tags) + "\n" + end + rest


def _retitle_head(h: str, p: dict) -> str:
    """Point a page's <head> at post `p`: title, description, canonical, OG
    tags, and fresh schema.org JSON-LD (all old ld+json blocks dropped)."""
    if p["site"] in _ARTICLE_IMAGES:
        return _article_head(h, p)
    # <title>
    h = re.sub(r"<title>.*?</title>",
               f"<title>{html.escape(p['title'])} | {p['author']} | {html.escape(p['org'])}</title>",
               h, count=1, flags=re.S)
    # meta description
    h = re.sub(r'(<meta\s+name="description"\s+content=")(.*?)(")',
               lambda m: m.group(1) + html.escape(p["description"], quote=True) + m.group(3),
               h, count=1, flags=re.S)
    # canonical + og:url + the post URL anywhere it appears as a /blog/*.html
    h = re.sub(r'(<link\s+rel="canonical"\s+href=")(.*?)(")',
               lambda m: m.group(1) + p["url"] + m.group(3), h, count=1, flags=re.S)
    h = re.sub(r'(<meta\s+property="og:url"\s+content=")(.*?)(")',
               lambda m: m.group(1) + p["url"] + m.group(3), h, count=1, flags=re.S)
    h = re.sub(r'(<meta\s+property="og:title"\s+content=")(.*?)(")',
               lambda m: m.group(1) + html.escape(p["title"], quote=True) + m.group(3),
               h, count=1, flags=re.S)
    h = re.sub(r'(<meta\s+property="og:description"\s+content=")(.*?)(")',
               lambda m: m.group(1) + html.escape(p["description"], quote=True) + m.group(3),
               h, count=1, flags=re.S)
    # schema.org JSON-LD: drop ALL existing ld+json blocks, inject fresh ones in <head>
    h = re.sub(r'<script type="application/ld\+json">.*?</script>', "", h, flags=re.S)
    h = h.replace("</head>", _schema_blocks(p) + "\n</head>", 1)
    return h


def _swap_main(h: str, inner: str) -> str:
    """Replace a page's main content area, keeping head/header/nav/footer."""
    m = re.search(r"<main\b[^>]*>", h, re.I)
    end = h.lower().rfind("</main>")
    if m and end > m.end():
        return h[:m.end()] + inner + h[end:]
    hdr = re.search(r"</header>", h, re.I)
    ftr = h.lower().rfind("<footer")
    if hdr and ftr > hdr.end():
        return h[:hdr.end()] + "<main>" + inner + "</main>" + h[ftr:]
    b = re.search(r"<body\b[^>]*>", h, re.I)
    bend = h.lower().rfind("</body>")
    if b and bend > b.end():
        return h[:b.end()] + "<main>" + inner + "</main>" + h[bend:]
    return h + inner


_CHROME_CSS = """<style>
.pp-body p{color:var(--text,#d6d6e6);line-height:1.85;margin:0 0 22px}
.pp-body h2{font-size:1.6rem;margin:48px 0 16px;color:var(--white,#fff);line-height:1.3}
.pp-body h3{font-size:1.2rem;margin:32px 0 12px;color:var(--white,#fff);line-height:1.35}
.pp-body ul,.pp-body ol{color:var(--text,#d6d6e6);line-height:1.8;margin:0 0 24px;padding-left:1.4em}
.pp-body li{margin:0 0 8px}
.pp-body a{color:#EB6F24;text-decoration:underline;text-underline-offset:3px}
.pp-body strong{color:var(--white,#fff)}
.pp-body img,.pp-body svg{max-width:100%;height:auto}
.pp-body table{width:100%;border-collapse:collapse;margin:0 0 28px;font-size:.92rem;display:block;overflow-x:auto}
.pp-body th{color:var(--white,#fff);text-align:left;font-weight:700;background:rgba(68,64,219,.12)}
.pp-body th,.pp-body td{border:1px solid rgba(255,255,255,.12);padding:10px 12px;color:var(--text,#d6d6e6)}
.pp-body blockquote,.pp-body .callout{background:rgba(235,111,36,.08);border:1px solid rgba(235,111,36,.25);border-left:4px solid #EB6F24;border-radius:8px;padding:18px 22px;margin:0 0 32px}
.pp-body blockquote p:last-child,.pp-body .callout p:last-child{margin-bottom:0}
.pp-body code{background:rgba(255,255,255,.07);padding:2px 6px;border-radius:4px;font-size:.9em}
.pp-body>:last-child{margin-bottom:0}
.pp-body:empty{display:none}
.pp-tag{font-size:.72rem;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);padding:3px 10px;border-radius:4px;color:rgba(255,255,255,.7)}
.pp-cta{margin:48px 0 0;padding:26px 28px;border-radius:12px;background:linear-gradient(135deg,rgba(235,111,36,.10),rgba(68,64,219,.08));border:1px solid rgba(235,111,36,.3)}
.pp-cta h3{margin:0 0 8px;color:var(--white,#fff);font-size:1.2rem}
.pp-cta p{margin:0 0 16px;color:var(--text,#d6d6e6);line-height:1.7}
.pp-cta a.pp-btn{display:inline-block;padding:11px 20px;border-radius:8px;background:#EB6F24;color:#0E0D2C;font-weight:800;text-decoration:none;margin:0 10px 8px 0}
.pp-cta a.pp-btn2{background:transparent;color:var(--white,#fff);border:1px solid rgba(255,255,255,.3)}
.pp-author{display:flex;gap:16px;align-items:center;margin:32px 0 0;padding:20px 0 0;border-top:1px solid rgba(255,255,255,.1);color:var(--muted,#a3a3bd);font-size:.9rem;line-height:1.6}
.pp-author strong{color:var(--white,#fff)}
.pp-avatar{flex:0 0 52px;height:52px;border-radius:50%;background:linear-gradient(135deg,#EB6F24,#4440DB);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800}
</style>"""

_CTA_HTML = ('<div class="pp-cta"><h3>Want a second set of eyes on your setup?</h3>'
             '<p>BVTech has kept Texas businesses secure and running since 2013. Book a free '
             'assessment or try one of our free security tools.</p>'
             '<a class="pp-btn" href="/free-review/">Book a Free Assessment</a>'
             '<a class="pp-btn pp-btn2" href="/tools/">Free Security Tools</a></div>')


def reading_minutes(body_html: str) -> int:
    words = len(re.sub(r"<[^>]+>", " ", body_html or "").split())
    return max(2, round(words / 220))


_DAILY_CSS = """<style>
.bv-edition{--ink:#eef6ff;--edge:#71f0e4;--mist:#b3c6e3;--sky:#081125;background:var(--sky);color:var(--ink);overflow-wrap:anywhere}
.bv-edition[data-edition="bvtech"]{--edge:#9ccaff}
.bv-edition .ctr{max-width:806px}
.bv-edition .page-hero{text-align:left;isolation:isolate;padding:clamp(148px,14vw,190px) 0 44px;border-bottom:1px solid #86bdff30;background:radial-gradient(ellipse at 95% 90%,#18768b49,transparent 50%),linear-gradient(118deg,#0b1631,#19234a 64%,#171e45);overflow:hidden}
.bv-edition .page-hero:after{content:"";position:absolute;z-index:-1;inset:0;background:repeating-radial-gradient(ellipse at 97% 140%,transparent 0 32px,#8cdafa28 33px,transparent 34px 54px);mask-image:linear-gradient(105deg,transparent 43%,#000)}
.bv-edition .page-hero h1{font-size:clamp(1.8rem,4vw,2.95rem);letter-spacing:-.032em;line-height:1.14;text-wrap:balance;margin:18px 0 24px}
.bv-edition .bv-kicker{display:flex;flex-wrap:wrap;align-items:center;gap:.75em;text-transform:uppercase;color:var(--edge);font-weight:800;font-size:.76rem;letter-spacing:.12em}
.bv-edition .bv-kicker a{color:#eff6ff;text-decoration:none;border-bottom:1px solid #9ac2f8}
.bv-edition .bv-meta{display:flex;flex-wrap:wrap;gap:.4rem 1.2rem;color:var(--mist);font-size:.94rem}
.bv-edition time{color:var(--ink)}
.bv-edition .pulse-post{padding-top:38px;padding-bottom:72px}
.bv-edition .pp-body{font-size:clamp(1.04rem,1.45vw,1.16rem);line-height:1.73;color:#d3dff3}
.bv-edition .pp-body>p:first-child{font-size:1.14em;line-height:1.55;color:var(--ink)}
.bv-edition .pp-body p,.bv-edition .pp-body ul,.bv-edition .pp-body ol{margin:0 0 1.15em}
.bv-edition .pp-body ul,.bv-edition .pp-body ol{padding-left:1.35em}
.bv-edition li{margin-bottom:.62em;padding-left:.2em}
.bv-edition li::marker{color:var(--edge);font-weight:700}
.bv-edition h2,.bv-edition h3{margin:1.85em 0 .56em;font-size:clamp(1.32rem,2.1vw,1.7rem);letter-spacing:-.02em;line-height:1.3;text-wrap:balance}
.bv-edition h3{font-size:1.12em}
.bv-edition .pp-body strong{color:#fff}
.bv-edition .pp-body .kev-stamp{font-size:.9rem;line-height:1.6;color:var(--edge);padding:12px 0;border-block:1px solid #75e0ff33}
.bv-edition .pp-body .kev-list{list-style:none;padding:0;display:grid;gap:14px}
.bv-edition .kev-list li{padding:20px 22px;background:linear-gradient(110deg,#112646,#10223a);border:1px solid #8caad14d;border-radius:13px;margin:0;font-size:.96em}
.bv-edition .kev-list h3{margin:0 0 6px;color:var(--ink)}
.bv-edition .pp-body .kev-list p{color:var(--mist);font-size:.88em;margin:10px 0 0}
.bv-edition .callout{border-left:3px solid var(--edge);padding:14px 20px;background:#132640}
.bv-edition a,.bv-edition .pp-body a{color:var(--edge);text-underline-offset:.2em}
.bv-edition a:focus-visible{outline:3px solid #fff;outline-offset:5px}
.bv-edition .pp-body blockquote{padding:1.2rem;border-left:3px solid var(--edge);background:#24375155;margin:1.4rem 0}
.bv-edition .pp-body table{width:100%;display:block;overflow:auto;border-collapse:collapse;font-size:.9em}
.bv-edition .pp-body :is(th,td){padding:.65rem;text-align:left;border:1px solid #b4dafe35}
.bv-edition .pp-author{margin:38px 0 16px;border-top:1px solid #88b9ff33;padding:18px 0;color:var(--mist);font-size:.96rem;line-height:1.6}
.bv-edition .pp-cta{display:flex;gap:12px;flex-wrap:wrap}
.bv-edition .pp-cta a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;border:1px solid #7499c2;border-radius:9px;padding:10px 18px;text-decoration:none;font-weight:800}
.bv-edition .pp-cta a:first-child{background:var(--edge);color:#07172f;border-color:var(--edge)}
.bv-edition .pp-cta a:hover{color:#081125;background:white}
@media(max-width:520px){.bv-edition .ctr{padding-inline:19px}.bv-edition .pp-cta a{width:100%}.bv-edition .bv-meta{font-size:.88rem;gap:.4rem .8rem}}
@media print{.bv-edition .pp-cta,.bv-edition .page-hero:after{display:none}.bv-edition .page-hero{padding:0}.bv-edition,.bv-edition *{background:white!important;color:black!important}}
</style>"""


def _daily_page(post, chrome):
    """Build both company editions without inheriting an archive's SEO or old byline."""
    p = normalize_post({**post, "author": "BVTech LLC", "author_url": SITE + "/"})
    p["url"] = p["url"].removesuffix(".html")
    news = post["edition"] == "news"
    label = "Daily KEV briefing" if news else "Business IT guide"
    if news:
        note = "BVTech assembles these automated briefings from public sources. Check the dates and sources in each edition."
    elif post.get("editor") in ("groq", "openrouter-free"):
        note = "BVTech uses AI to help prepare this field guide. The examples are fictional."
    else:
        note = "This practical exercise comes from the BVTech field guide collection. The examples are fictional."
    day = _date.fromisoformat(p["date"])
    html_head = _article_head(chrome, p)
    html_head = re.sub(r'<link\b[^>]*\bhreflang=[^>]+>', "", html_head, flags=re.I)
    html_head = re.sub(r'<meta\b[^>]*\bname=["\x27](?:robots|googlebot)["\x27][^>]*>', "", html_head, flags=re.I)
    policy = '<meta name="robots" content="noindex,follow">\n' if post.get("noindex") else ""
    html_head = html_head.replace("</head>", policy + _DAILY_CSS + "\n</head>", 1)
    mins = reading_minutes(p["body_html"])
    more = ('<a href="/news/">All security briefings →</a>' if news else
            '<a href="/blog/">More business guides →</a>')
    body = (f'<div class="bv-edition" data-edition="{post["edition"]}">'
            '<section class="page-hero"><div class="ctr">'
            '<div class="bv-kicker"><a href="/blog/">BVTech Insights</a>'
            f'<span aria-hidden="true">/</span>{label}</div>'
            f'<h1>{html.escape(p["title"])}</h1>'
            '<div class="bv-meta"><strong>BVTech LLC</strong>'
            f'<time datetime="{day.isoformat()}">{day:%B %-d, %Y}</time>'
            f'<span>{mins} min read</span></div></div></section>'
            '<article class="ctr pulse-post">'
            f'<!-- pulse:post date={day.isoformat()} -->'
            f'<div class="article-body pp-body">\n{p["body_html"]}\n</div>'
            f'<div class="pp-author">{note}</div>'
            f'<nav class="pp-cta" aria-label="Further reading">{more}'
            '<a href="/free-review/">Request an IT review</a></nav></article></div>')
    rendered = _swap_main(html_head, body)
    if 'id="main-content"' not in rendered:
        rendered = rendered.replace("<main>", '<main id="main-content" tabindex="-1">', 1)
    return rendered


def daily_card(archive, url, title, excerpt, date_str, news):
    """Build a complete card. Cloning a featured post leaks its claims and tags."""
    grid = re.search(r'<div\b[^>]*class="blog-grid"[^>]*>', archive)
    if not grid or url in archive:
        return archive, False
    more = "Read the briefing" if news else "Read the guide"
    accent = "#76f2e1" if news else "#9ccaff"
    card = (f'\n<a href="{html.escape(url)}" class="blog-card" style="border-left:3px solid {accent}">'
            f'\n<div class="meta" style="color:{accent}">{html.escape(date_str)}</div>'
            f'\n<h3>{html.escape(title)}</h3>\n<p>{html.escape(excerpt)}</p>'
            f'\n<span class="arr">{more} →</span>\n</a>')
    return archive[:grid.end()] + card + archive[grid.end():], True


def render_in_chrome(post: dict, chrome_html: str) -> str:
    """Post page in the site's OWN chrome and NATIVE post layout (v1.101): the
    same page-hero (breadcrumb, h1, byline, tag chips) + 780px content column
    the hand-built bvtech.org posts use, styled with the site's CSS variables.
    Nothing from any previous post can leak in (v1.99 bug: cloning the newest
    post put April 26's Cisco article under October headlines)."""
    if post.get("edition") in ("news", "bvtech") and post.get("site", SITE) == SITE:
        return _daily_page(post, chrome_html)
    p = normalize_post(post)
    dateline = _date.fromisoformat(p["date"]).strftime("%B %-d, %Y")
    is_news = str(p.get("slug") or "").startswith("bvtech-news")
    t = html.escape(p["title"])
    crumbs = ('<a href="/">Home</a> › <a href="/blog/">Blog</a>'
              + (' › <a href="/news/">📰 News</a>' if is_news else "")
              + f" › {html.escape(post.get('crumb') or p['title'][:48])}")
    tags = list(post.get("tags") or (["CISA KEV", "Threat Intelligence"] if is_news
                                     else ["Small Business IT", "Cybersecurity"]))[:8]
    chips = "".join(f'<span class="pp-tag">{html.escape(str(x))}</span>' for x in tags)
    mins = reading_minutes(p["body_html"])
    author = p["author"]
    if "bvtech" in author.lower():            # company byline -> the founder, as hand-built posts
        author = "Jordan Polasek"
    initials = "".join(w[0] for w in author.split()[:2]).upper() or "BV"
    hero = ('<section class="page-hero"><div class="ctr">'
            f'<div class="breadcrumb">{crumbs}</div>'
            f'<h1>{t}</h1>'
            '<p style="color:var(--muted);font-size:.9rem;margin-top:16px">'
            f'<strong style="color:var(--accent2)">{html.escape(author)}</strong> · Founder, '
            f'BVTech LLC · <time datetime="{p["date"]}">{dateline}</time> · {mins} min read</p>'
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;'
            f'justify-content:center">{chips}</div></div></section>')
    body = ('<section style="padding:40px 0 100px;background:var(--bg)">'
            '<div class="ctr pulse-post" style="max-width:780px">' + _CHROME_CSS
            + f'<!-- pulse:post date={p["date"]} -->'
            + ("<!-- pulse:feature -->" if post.get("feature") else "")
            + f'<div class="article-body pp-body">\n{p["body_html"]}\n</div>'
            + (post.get("cta_html") if post.get("cta_html") is not None else _CTA_HTML)
            + f'<div class="pp-author"><div class="pp-avatar">{initials}</div><div>'
              f'<strong>{html.escape(author)}</strong> is the founder of BVTech LLC, an '
              'El Campo, Texas managed IT and cybersecurity firm serving small and '
              'mid-sized businesses since 2013.</div></div>'
            + '</div></section>')
    return _swap_main(_retitle_head(chrome_html, p), hero + body)


def render_from_skeleton(skeleton_html: str, post: dict,
                         content_classes: tuple[str, ...] | None = None) -> str:
    """Produce a new post by transplanting content into a real blog page
    (header/footer/CSS preserved verbatim). Robust to the exact markup:
    we replace the <title>, description, canonical+OG urls, the schema JSON-LD
    blocks, the <h1>, and the body — preferring a known content wrapper so the
    page's own <h1>/byline survive; only falling back to the whole <article>."""
    p = normalize_post(post)
    h = skeleton_html
    dateline = _date.fromisoformat(p["date"]).strftime("%B %-d, %Y")

    h = _retitle_head(h, p)
    # <h1>
    h = re.sub(r"<h1[^>]*>.*?</h1>", f"<h1>{html.escape(p['title'])}</h1>",
               h, count=1, flags=re.S)
    # the article body — prefer a known content wrapper (preserves a sibling
    # <h1>/byline); only fall back to replacing the whole <article> interior.
    body = p["body_html"]
    byline = f'<p class="meta">By {html.escape(p["author"])} · {dateline}</p>\n'
    if p["site"] == PLANTS_SITE and '<article class="art-body">' in h:
        h = re.sub(r'(<div class="crumbs"><a\b[^>]*>[^<]*</a>\s*/\s*)[^<]*(</div>)',
                   lambda m: m[1] + html.escape(p["title"]) + m[2], h, count=1)
        h = re.sub(r'<p class="summary">.*?</p>',
                   lambda m: '<p class="summary">' + html.escape(p["description"]) + '</p>',
                   h, count=1, flags=re.S)
        # Suppress the second byline only when the visible header already
        # attributes this author and actually contains a date we can update.
        row = re.search(r'<div class="art-meta">.*?</div>', h, re.S)
        if row and html.escape(p["author"]) in row[0]:
            updated, count = re.subn(r'<span>[A-Za-z]+ \d{1,2}, \d{4}</span>',
                                     f'<span>{dateline}</span>', row[0], count=1)
            if count:
                h = h[:row.start()] + updated + h[row.end():]
                byline = ""
        footer = re.search(r'<footer\b[^>]*>.*?</footer>', h, re.S)
        generated = post.get("generated_footer")
        if (generated and footer and "1 Corinthians 3:7" in footer[0]
                and all(f'href="https://{domain}' in footer[0] for domain in
                        ("bvtech.org", "jordanpolasek.com", "autumnpolasek.com"))):
            body = body.removesuffix(generated).rstrip()
    new_body = byline + body
    done = False
    for cls in (content_classes or _CONTENT_CLASSES):
        # v1.99: balanced replacement of the wrapper's WHOLE interior (see
        # element_inner_span) - never "up to the first </div>".
        span = element_inner_span(h, cls=cls)
        if span:
            h = h[:span[0]] + new_body + h[span[1]:]
            done = True
            break
    if not done:
        h = re.sub(r"(<article[^>]*>).*?(</article>)",
                   lambda m: m.group(1) + new_body + m.group(2), h, count=1, flags=re.S)
    # v1.47.7: a post page must ALWAYS carry an <h1>. bvtech's blog skeleton
    # lost its headline in the flood era, and because every publish clones the
    # newest post, the defect self-perpetuated - months of posts rendered with
    # no visible title. If nothing upstream produced one, lead the article.
    if not re.search(r"<h1[\s>]", h):
        h = re.sub(r"(<article[^>]*>)",
                   lambda m: m.group(1) + f"\n<h1>{html.escape(p['title'])}</h1>",
                   h, count=1)
    return h


# --------------------------------------------------------------------------- #
# Mode 2 — standalone (self-contained on-brand page; works with no skeleton)
# --------------------------------------------------------------------------- #
_STANDALONE = """<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | {author} | {org}</title>
<meta name="description" content="{desc_attr}">
<meta name="author" content="{author}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#0E0D2C">
<meta property="og:type" content="article">
<meta property="og:title" content="{title_attr}">
<meta property="og:description" content="{desc_attr}">
<meta property="og:url" content="{url}">
<meta property="og:site_name" content="{org}">
<meta property="og:image" content="{og_image}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700;900&family=Poppins:wght@400;500;600;700;800&display=swap" rel="stylesheet">
{schema}
<style>
:root{{--bg:#0E0D2C;--bg2:#13123A;--bg3:#1A1950;--accent:#4440DB;--accent2:#5B57E8;
--green:#26C485;--gold:#F5BE58;--text:rgba(255,255,255,.88);--muted:rgba(255,255,255,.65);
--border:rgba(255,255,255,.07);--fh:'Poppins',sans-serif;--fb:'Lato',sans-serif}}
*{{box-sizing:border-box}}
body{{margin:0;font-family:var(--fb);color:var(--text);
background:radial-gradient(1100px 560px at 80% -10%,#2a2596 0%,var(--bg) 55%);min-height:100vh}}
a{{color:var(--accent2)}}
.site-head{{display:flex;align-items:center;justify-content:space-between;max-width:1160px;
margin:0 auto;padding:20px 24px;border-bottom:1px solid var(--border)}}
.site-head .logo{{font-family:var(--fh);font-weight:800;font-size:18px;color:#fff;letter-spacing:.3px}}
.site-head .logo span{{color:var(--accent2)}}
.site-head a.cta{{font-family:var(--fh);font-weight:700;font-size:13px;background:var(--accent);
color:#fff;padding:9px 16px;border-radius:10px;text-decoration:none}}
.article-body{{max-width:760px;margin:0 auto;padding:60px 24px 100px;font-family:var(--fb)}}
.article-body h1{{font-family:var(--fh);font-weight:800;font-size:clamp(1.8rem,3.5vw,2.4rem);
line-height:1.2;margin-bottom:16px;color:#fff}}
.article-body .meta{{color:var(--accent2);font-size:.85rem;margin-bottom:32px;font-weight:700}}
.article-body p{{margin-bottom:20px;line-height:1.9;color:var(--text)}}
.article-body h2{{font-family:var(--fh);font-weight:700;font-size:1.45rem;margin:42px 0 16px;color:#fff}}
.article-body h3{{font-family:var(--fh);font-weight:600;font-size:1.15rem;margin:32px 0 12px;color:#fff}}
.article-body ul{{margin:0 0 20px;padding-left:22px;line-height:1.9}}
.article-body blockquote{{border-left:3px solid var(--accent);margin:24px 0;padding:6px 18px;
color:var(--muted);background:rgba(68,64,219,.07);border-radius:0 8px 8px 0}}
.article-body a{{color:var(--accent2);text-decoration:underline}}
.article-body code{{background:rgba(255,255,255,.08);padding:2px 6px;border-radius:5px;font-size:.92em}}
.tag{{display:inline-block;font-family:var(--fh);font-size:11px;font-weight:700;letter-spacing:.5px;
text-transform:uppercase;color:var(--gold);border:1px solid rgba(245,190,88,.4);
padding:4px 10px;border-radius:999px;margin-bottom:18px}}
.site-foot{{max-width:760px;margin:0 auto;padding:24px;border-top:1px solid var(--border);
color:var(--muted);font-size:13px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px}}
</style>
</head>
<body>
<header class="site-head">
<a href="/" class="logo">{logo_html}</a>
<a href="/book/" class="cta">Book a Call</a>
</header>
<main class="article-body">
<a href="/blog/" style="color:var(--muted);font-size:13px;text-decoration:none">← All Articles</a>
<div style="margin-top:18px"><span class="tag">{tag}</span></div>
<h1>{title}</h1>
<p class="meta">By {author} · {dateline}</p>
{body_html}
</main>
<footer class="site-foot">
<span>© {year} {org} · Sugar Land, TX</span>
<span><a href="/">{site_host}</a></span>
</footer>
</body>
</html>
"""


def _logo_html(org: str) -> str:
    """Render the wordmark with the first two letters accented (e.g. 'BV'Tech)."""
    o = html.escape(org)
    if len(org) > 2:
        return f"<span>{html.escape(org[:2])}</span>{html.escape(org[2:])}"
    return o


def render_standalone(post: dict) -> str:
    p = normalize_post(post)
    dateline = _date.fromisoformat(p["date"]).strftime("%B %-d, %Y")
    tag = "Security Advisory" if p["kind"] == "advisory" else "Insights"
    site_host = re.sub(r"^https?://", "", p["site"]).rstrip("/")
    page = _STANDALONE.format(
        title=html.escape(p["title"]),
        title_attr=html.escape(p["title"], quote=True),
        desc_attr=html.escape(p["description"], quote=True),
        author=html.escape(p["author"]),
        org=html.escape(p["org"]), site_host=html.escape(site_host),
        logo_html=_logo_html(p["org"]),
        url=p["url"], og_image=p["og_image"], schema=_schema_blocks(p),
        dateline=dateline, tag=tag, body_html=p["body_html"],
        year=_date.fromisoformat(p["date"]).year,
    )
    return _article_head(page, p) if p["site"] in _ARTICLE_IMAGES else page


def render(post: dict, skeleton_html: str | None = None,
           content_classes: tuple[str, ...] | None = None) -> str:
    """Render a post — pixel-perfect clone if a skeleton is supplied, else the
    self-contained on-brand page."""
    return (render_from_skeleton(skeleton_html, post, content_classes=content_classes)
            if skeleton_html else render_standalone(post))
