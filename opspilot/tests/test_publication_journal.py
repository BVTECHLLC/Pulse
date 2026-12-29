"""Pure offline tests for the static Autumn publisher."""
import json
import unittest
from datetime import timedelta
from xml.etree import ElementTree as ET

from app.services import autumn_journal as journal


def state():
    return {
        "index.html": "".join(f'<figure id="photo-{n}"><img src="/assets/img/{n}.jpg" alt="A different scene {n}." width="80" height="120"></figure>' for n in range(25)),
        journal.SEED: '<script type="application/ld+json">{"publisher":{"name":"Publisher"},"about":{"name":"Subject"}}</script>',
        "journal/entries.json": "[]",
        "sitemap.xml": '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
        '<url><loc>https://autumnpolasek.com/</loc></url>'
        '<url><loc>https://autumnpolasek.com/film/</loc></url></urlset>',
    }


def day(n):
    return (journal.START + timedelta(days=n)).isoformat()


def article(n):
    return {"title": f"Frame {n} & the family album", "paragraphs": [
        f"Frame {n}. " + "The photograph records a small detail alongside the dog. " * 4,
        "Looking at the two pictures together, another detail catches the eye. " * 4,
    ]}


class JournalTests(unittest.TestCase):
    def test_album_rotation(self):
        pairs = {frozenset(p["description"] for p in journal.brief(day(n), journal.album(state()))["photos"]) for n in range(300)}
        self.assertEqual(len(pairs), 300)
        self.assertTrue(all(len(pair) == 2 for pair in pairs))
        self.assertNotEqual(journal.brief(day(0), journal.album(state()))["focus"], journal.brief(day(300), journal.album(state()))["focus"])

    def test_rolling_feed_permanent_archive_and_idempotence(self):
        files = state()
        for n in range(32):
            updates = journal.render(day(n), article(n), files)
            self.assertEqual(len(updates), 5)
            files.update(updates)
        self.assertEqual(journal.render(day(31), article(31), files), {})
        archive = files["journal/index.html"]
        self.assertIn("Frame 31 &amp; the family album", archive)
        self.assertIn(f'/journal/{day(0)}/', archive)
        self.assertIn(f'/journal/{day(30)}/', files[f'journal/{day(31)}/index.html'])
        self.assertEqual(len(json.loads(files["journal/entries.json"])), 32)
        items = ET.fromstring(files["journal/feed.xml"]).findall(".//item")
        self.assertEqual(len(items), 30)
        self.assertEqual(items[0].findtext("title"), article(31)["title"])
        urls = [node.text for node in ET.fromstring(files["sitemap.xml"]).findall(".//{*}loc")]
        self.assertEqual(len(urls), 35)
        self.assertEqual(len(urls), len(set(urls)))
        self.assertIn("https://autumnpolasek.com/film/", urls)

    def test_reject_bad_state_unsafe_copy_and_duplicates(self):
        files = {**state(), **journal.render(day(0), article(0), state())}
        with self.assertRaises(ValueError):
            journal.render(day(1), article(0), files)
        for unsafe in ["<script>bad</script>", "https://example.org", "", None]:
            with self.assertRaises(ValueError):
                journal.render(day(1), dict(article(1), title=unsafe), files)
        with self.assertRaises(ValueError):
            journal.render(day(1), article(1), state())
        with self.assertRaises(ValueError):
            journal.render(day(1), article(1), {**files, "sitemap.xml": "<wrong/>"})


if __name__ == "__main__":
    unittest.main()
