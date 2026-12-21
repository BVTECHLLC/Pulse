"""Keep Texas Roots' article and its search entry in the same GitLab commit."""
import re
import xml.etree.ElementTree as ET
from datetime import date

_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


def add_entry(source: str | None, public_url: str, today: date) -> str:
    """Preserve existing URLs, annotations and dates byte-for-byte on retries."""
    if not re.fullmatch(r"https://tx-plants\.com/blog/[a-z0-9][a-z0-9-]*", public_url):
        raise ValueError("Invalid TX Plants article URL")
    if not source or "<!DOCTYPE" in source or not source.rstrip().endswith("</urlset>"):
        raise ValueError("Missing or unsupported TX Plants sitemap.xml")
    try:
        root = ET.fromstring(source)
    except ET.ParseError as exc:
        raise ValueError("Malformed TX Plants sitemap.xml") from exc
    if root.tag != _NS + "urlset":
        raise ValueError("Unexpected TX Plants sitemap.xml root")
    if any((node.text or "").strip() == public_url
           for node in root.findall(f"{_NS}url/{_NS}loc")):
        return source
    head, end, tail = source.rpartition("</urlset>")
    entry = f"  <url><loc>{public_url}</loc><lastmod>{today.isoformat()}</lastmod></url>\n"
    return head + entry + end + tail


def stage(cfg: dict, actions: list, public_url: str) -> None:
    """The site's search audit runs on every push, before any later sync."""
    from . import jp_site

    path = "sitemap.xml"
    if any(item["file_path"] == path for item in actions):
        raise ValueError("Conflicting TX Plants sitemap.xml edits")
    source = jp_site._fetch_file(cfg, path)  # Records the revision for _versioned.
    updated = add_entry(source, public_url, jp_site.biz_now().date())
    if updated != source:
        actions.append({"action": "update", "file_path": path, "content": updated})
