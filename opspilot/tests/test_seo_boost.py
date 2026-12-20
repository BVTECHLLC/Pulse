"""Offline checks of scheduled public files with the repository and HTTP mocked."""
from datetime import datetime, timezone
import unittest
from unittest.mock import Mock, patch

from app.services import jp_site, seo_boost


class SeoBoostTests(unittest.TestCase):
    def test_site_controlled_files(self):
        files = {
            "llms.txt": "# Directory\n\n<!-- pulse:preserve -->\n\nHand-written copy.",
            "robots.txt": "# pulse:preserve\nUser-agent: *\nDisallow: /private/\n",
            "testkey.txt": "testkey",
        }
        commit, ping = Mock(), Mock(return_value=200)
        ops = {"fetch": files.get, "commit": commit}
        with (patch.object(jp_site, "get_config", return_value={"configured": True}),
              patch.object(jp_site, "_repo_ops", return_value=ops),
              patch.object(seo_boost, "_indexnow_key", return_value="testkey"),
              patch.object(seo_boost, "_HTTP_FN", ping)):
            for site in seo_boost.SITES:
                with self.subTest(site=site):
                    result = seo_boost.run_for_site(None, site, datetime.now(timezone.utc))
                    self.assertEqual(result["robots_txt"], "preserved")
                    self.assertEqual(result["llms_txt"], "preserved")
                    self.assertTrue(result["indexnow_ping"]["ok"])
        commit.assert_not_called()
        self.assertEqual(ping.call_count, len(seo_boost.SITES))

    def test_existing_wildcard_cannot_be_overridden(self):
        original = "User-agent: *\nDisallow: /private/\n"
        updated = seo_boost.build_robots_txt("bvtech", original)
        self.assertEqual(updated, original + "\nSitemap: https://bvtech.org/sitemap.xml\n")
        self.assertEqual(seo_boost.build_robots_txt("bvtech", updated), updated)
