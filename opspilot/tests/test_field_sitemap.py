"""Offline regression for the TX Plants public_search_check failure."""
import base64
import unittest
from datetime import date
from unittest.mock import Mock, patch
from urllib.parse import unquote, urlsplit

from app.services import cloudflare, field_sitemap, jp_site


SITEMAP = ('<?xml version="1.0" encoding="UTF-8"?>\n'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
           '  <url><loc>https://tx-plants.com/</loc><priority>1.0</priority></url>\n'
           '</urlset>\n')
URL = "https://tx-plants.com/blog/winter-garden"


class FieldSitemapTests(unittest.TestCase):
    def publish(self, sitemap):
        files = {"sitemap.xml": sitemap,
                 "blog/index.html": '<div class="posts"><article><h2><a href="/blog/summer">'
                                    'Summer</a></h2></article></div>'}
        cfg = dict(configured=True, base="https://gitlab.invalid", project="field",
                   branch="main", token="test", style="blog-file")
        commits = []

        def gitlab(method, url, token, payload=None):
            if method == "POST":
                commits.append(payload)
                return {"id": "article-sha"}
            path = unquote(urlsplit(url).path.split("/files/")[1])
            if path not in files:
                raise RuntimeError("GitLab 404")
            return {"content": base64.b64encode(files[path].encode()).decode(),
                    "last_commit_id": "prior-" + path}

        post = {"title": "Winter garden", "html": "<p>Preparing the beds.</p>"}
        with (patch.object(jp_site, "get_config", return_value=cfg),
              patch.object(jp_site, "detect_layout", return_value={"format": "html"}),
              patch.object(jp_site, "_newest_skeleton", return_value=None),
              patch.object(jp_site, "site_posted_today", return_value=None),
              patch.object(jp_site, "_HTTP", side_effect=gitlab),
              patch.object(jp_site, "secure_config") as vault,
              patch.object(cloudflare, "purge_urls", return_value={"ok": False})):
            vault.get_platform.return_value = None
            return jp_site.publish(Mock(), post, site="txplants"), commits

    def test_same_commit_and_versioned_updates(self):
        result, commits = self.publish(SITEMAP)
        self.assertTrue(result["ok"], result)
        self.assertEqual(len(commits), 1)
        actions = {row["file_path"]: row for row in commits[0]["actions"]}
        self.assertEqual(set(actions), {"blog/winter-garden.html", "blog/index.html", "sitemap.xml"})
        self.assertIn(f'rel="canonical" href="{URL}"', actions["blog/winter-garden.html"]["content"])
        self.assertIn(f'href="{URL}"', actions["blog/index.html"]["content"])
        self.assertEqual(actions["sitemap.xml"]["last_commit_id"], "prior-sitemap.xml")
        updated = actions["sitemap.xml"]["content"]
        self.assertTrue(updated.startswith(SITEMAP.split("</urlset>")[0]))
        self.assertEqual(updated.count(f"<loc>{URL}</loc>"), 1)
        self.assertEqual(field_sitemap.add_entry(updated, URL, date(2031, 1, 1)), updated)

    def test_bad_sitemap_never_commits_an_unlisted_article(self):
        for xml in ("", "<urlset><url></urlset>", "<sitemapindex/>"):
            with self.subTest(xml=xml):
                result, commits = self.publish(xml)
                self.assertFalse(result["ok"])
                self.assertIn("sitemap.xml", result["error"])
                self.assertEqual(commits, [])

    def test_only_extensionless_clean_blog_urls(self):
        for url in (URL + ".html", URL + "?query", "https://elsewhere.test/blog/winter"):
            with self.assertRaises(ValueError):
                field_sitemap.add_entry(SITEMAP, url, date.today())
