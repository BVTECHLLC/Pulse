"""Exercise the Texas Roots selection path without a model, database or network."""
import re
import unittest
from unittest.mock import Mock

from app.services.field_note_reserve import choose
from app.services.publication_week import field_note_problem


class FieldNoteReserveTests(unittest.TestCase):
    def test_candidate_first_and_copy_only(self):
        original = choose(None, lambda _: False)
        title = "A simple way to compare two garden spots"
        draft = dict(original, title=" " + title + " ", slug="override",
                     allow_second_today=True, author="override")
        exists = Mock(return_value=False)
        result = choose(draft, exists)
        self.assertEqual(result, dict(original, title=title))
        exists.assert_called_once_with(title)
        self.assertIn("slug", draft)

    def test_held_or_missing_draft_uses_a_clean_note(self):
        first = choose(None, lambda _: False)
        for bad in (None, [], {"title": "Too short", "html": "<p>A tip.</p>"},
                    dict(first, title="An untrusted article", html=first["html"] + "<script/>"),
                    dict(first, title="An unsupported article", html=first["html"] + "<p>90%</p>"),
                    dict(first, title="A malformed article", excerpt=["text"])):
            with self.subTest(draft=type(bad)):
                exists = Mock(return_value=False)
                self.assertEqual(choose(bad, exists), first)
                exists.assert_called_once_with(first["title"])

    def test_duplicate_draft_skips_used_notes_and_stops_when_exhausted(self):
        used = set()
        paths = set()
        bodies = set()
        draft = None
        for _ in range(20):
            post = choose(draft, used.__contains__)
            if post is None:
                break
            self.assertIsNone(field_note_problem(post))
            self.assertEqual(set(post), {"title", "excerpt", "html"})
            self.assertTrue(0 < len(post["excerpt"]) <= 160)
            slug = re.sub(r"[^a-z0-9]+", "-", post["title"].lower()).strip("-")[:70]
            self.assertNotIn(slug, paths)
            self.assertNotIn(post["html"], bodies)
            paths.add(slug)
            bodies.add(post["html"])
            used.add(post["title"])
            draft = post
        self.assertGreaterEqual(len(used), 5)
        self.assertIsNone(choose(None, used.__contains__))
        self.assertIsNone(choose(draft, used.__contains__))

    def test_caller_cannot_change_future_notes(self):
        post = choose(None, lambda _: False)
        pristine = dict(post)
        post["html"] += "<p>Footer</p>"
        self.assertEqual(choose(None, lambda _: False), pristine)

    def test_lookup_error_does_not_spend_another_note(self):
        exists = Mock(side_effect=TimeoutError("repository unavailable"))
        with self.assertRaises(TimeoutError):
            choose(None, exists)
        exists.assert_called_once()
