"""Test article templates and site publishers without network or live writes."""
import json
import re
import unittest
from unittest.mock import Mock, patch

from app.services import content_studio, jp_site


class PublicPostTests(unittest.TestCase):
    POST = {"title": "Spring & summer", "slug": "spring-summer", "body": "New body.",
            "description": "A seasonal guide.", "date": "2026-03-01", "articleSection": "Business"}
    SKELETON = """<html><head>
        <title>Old</title>
        <meta property="og:image" content="stale">
        <meta content="stale" name="twitter:description">
        <link href="stale" rel="canonical">
        <link rel="canonical" href="stale">
        <script id="post" type="application/ld+json">{"old":"stale"}</script>
        <meta name="robots" content="noindex">
        </head><body><article class="article"><h1>Old</h1>
        <div class="content">Old article</div><aside class="related">Related</aside>
        </article></body></html>"""

    def test_clean_links_metadata_and_identity(self):
        for site, path, expected, image, fragment in (
            ("jp", "spring-summer/index.html", "/spring-summer/", "jordan-network.jpg", "#post"),
            ("txplants", "blog/spring-summer.html", "/blog/spring-summer", "tunnel-entrance.jpg", "#article"),
        ):
            meta = jp_site.SITES[site]
            url = meta["site"] + expected
            post = {**self.POST, "site": meta["site"], "org": meta["org"]}
            self.assertEqual(jp_site._post_url_for(meta, path, meta["style"]), url)
            for skeleton in (None, self.SKELETON):
                with self.subTest(site=site, clone=bool(skeleton)):
                    page = content_studio.render(post, skeleton, content_classes=("content",))
                    self.assertNotIn("stale", page)
                    self.assertEqual(page.count('rel="canonical"'), 1)
                    self.assertIn(f'<link rel="canonical" href="{url}">', page)
                    self.assertIn(f'property="og:url" content="{url}"', page)
                    self.assertIn('name="twitter:card" content="summary_large_image"', page)
                    if skeleton:
                        self.assertIn('<aside class="related">Related</aside>', page)
                        self.assertIn('name="robots" content="noindex"', page)
                        self.assertNotIn("Old article", page)
                    blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page)
                    article = next(a for a in map(json.loads, blocks) if a["@type"] == "BlogPosting")
                    self.assertEqual(article["@id"], url + fragment)
                    self.assertEqual(article["mainEntityOfPage"], url)
                    self.assertEqual(article["articleSection"], "Business")
                    self.assertEqual(article["author"]["@id"], "https://jordanpolasek.com/#person")
                    self.assertTrue(article["image"].endswith(image))
                    self.assertIn(f'name="twitter:image" content="{article["image"]}"', page)
                    if site == "jp":
                        self.assertEqual(article["publisher"], article["author"])
                    else:
                        self.assertEqual(article["publisher"]["@id"], "https://tx-plants.com/#organization")
                        self.assertTrue(article["publisher"]["logo"]["url"].endswith("/favicon/icon-512.png"))

    def test_plants_template_updates_visible_summary_and_keeps_one_footer(self):
        template = """<head></head><body>
        <div class="crumbs"><a href="./">Field Notes</a> / Stale</div>
        <h1>Stale</h1><p class="summary">Stale summary</p>
        <div class="art-meta"><span>By Jordan Polasek</span> · <span>May 2, 2025</span></div>
        <article class="art-body">Stale content</article>
        <footer>1 Corinthians 3:7 <a href="https://autumnpolasek.com">Autumn</a>
        <a href="https://bvtech.org">BVTech</a><a href="https://jordanpolasek.com">Jordan</a></footer>
        </body>"""
        suffix = "<p>Generated 1 Corinthians 3:7</p>"
        post = {**self.POST, "site": "https://tx-plants.com", "html": "<p>Fresh</p>" + suffix,
                "generated_footer": suffix}
        page = content_studio.render(post, template)
        self.assertNotIn("Stale", page)
        self.assertIn("<span>March 1, 2026</span>", page)
        self.assertIn('<p class="summary">A seasonal guide.</p>', page)
        self.assertIn('<article class="art-body"><p>Fresh</p></article>', page)
        self.assertEqual(page.count("1 Corinthians 3:7"), 1)
        self.assertIn(suffix, content_studio.render(post, template.partition("<footer>")[0]))

    def test_clean_and_legacy_cards(self):
        url = "https://tx-plants.com/blog/spring-summer"
        for old in ("/blog/old.html", "/blog/old"):
            menu = '<button id="burger"><span></span><span></span><span></span></button>'
            source = menu + f'<div class="posts"><article><h2><a href="{old}">Old</a></h2></article></div>'
            options = dict(title="Fresh", url=url, excerpt="Summary", date_str="", style="blog-file")
            listing, changed = jp_site.inject_post_into_listing(source, **options)
            self.assertTrue(changed)
            self.assertIn(menu, listing)
            self.assertEqual(listing.count(f'href="{url}"'), 1)
            self.assertFalse(jp_site.inject_post_into_listing(listing, **options)[1])
        self.assertEqual(jp_site._post_url_for(jp_site.SITES["bvtech"], "blog/post.html", "blog-file"),
                         "https://bvtech.org/blog/post.html")

    def test_sitemap_normalization_and_idempotency(self):
        prefix = "https://tx-plants.com/blog/"
        old = (f'<urlset><url><loc>{prefix}</loc></url>'
               f'<url><loc>{prefix}one.html</loc><lastmod>2026-01-01</lastmod></url>'
               f'<url><loc>{prefix}one</loc></url></urlset>')
        files = {"sitemap.xml": old}
        save = Mock(side_effect=lambda path, s, *args: files.update({path: s}))
        with (patch.object(jp_site, "get_config", return_value={"configured": True, "style": "blog-file"}),
              patch.object(jp_site, "_fetch_file", side_effect=lambda cfg, path: files.get(path)),
              patch.object(jp_site, "_list_post_paths", return_value=["blog/one.html", "blog/two.html"]),
              patch.object(jp_site, "_repo_ops", return_value={"commit": save})):
            for i in range(2):
                self.assertTrue(jp_site.sitemap_sync(Mock(), "txplants")["ok"])
        save.assert_called_once()
        result = files["sitemap.xml"]
        for path in ("", "one", "two"):
            self.assertEqual(result.count(f"<loc>{prefix}{path}</loc>"), 1)
        self.assertNotIn(".html", result)
        self.assertIn("<lastmod>2026-01-01</lastmod>", result)
