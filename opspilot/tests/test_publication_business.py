"""Offline checks for the BVTech editorial calendar and outage path."""
from collections import Counter
from datetime import date, timedelta
import json
import re
import unittest
from unittest.mock import patch

from app.services import ai, business_reserve, daily_editor, daily_reserve, publication_week

TUESDAY = date(2026, 12, 29)


def example():
    title, excerpt, body = business_reserve.ORIGINALS[0]
    lead, *sections = body.split("<h2>")
    return {
        "title": title,
        "excerpt": excerpt,
        "lead": lead.strip()[3:-4],
        "sections": [{"heading": part.split("</h2>")[0],
                      "paragraphs": re.findall(r"<p>(.*?)</p>", part)} for part in sections],
        "slug": "ignore-this",
        "allow_second_today": True,
        "noindex": True,
    }


class BusinessEditions(unittest.TestCase):
    def test_city_schedule_and_topics_do_not_track_the_same_weekday_forever(self):
        start = TUESDAY
        for week in range(105):
            days = [start + timedelta(days=week * 7 + d) for d in range(7)]
            counts = Counter(daily_editor.market(day) for day in days)
            self.assertEqual(counts, {"Houston": 5, "Austin": 1, "San Antonio": 1})
            for day in days:
                self.assertTrue(daily_editor.setting(day).endswith(" in " + daily_editor.market(day)))
        days = [start + timedelta(days=i) for i in range(366)]
        prompts = [(daily_editor.topic("bvtech", day), daily_editor.setting(day)) for day in days]
        self.assertEqual(len(set(prompts)), len(prompts))

    def test_groq_first_free_alternate_and_no_private_context(self):
        providers = [
            {"base": "https://openrouter.ai/api/v1", "model": "other:free", "key": "secret"},
            {"base": "https://openrouter.ai/api/v1", "model": "paid", "key": "secret"},
            {"base": "https://api.groq.com/openai/v1", "model": "retired", "key": "secret"},
        ]
        response = {"choices": [{"message": {"content": json.dumps(example())}}]}
        with (patch.object(ai, "_providers", return_value=providers),
              patch.object(ai, "_free_post", return_value=response) as send):
            for turn, expected in enumerate(("groq", "openrouter-free", "groq")):
                post, source = daily_editor.write("bvtech", TUESDAY, turn, ["private headline"])
                self.assertEqual(source, expected)
                self.assertEqual(set(post), {"title", "excerpt", "html"})
                prompt = send.call_args.args[2]
                self.assertNotIn("secret", prompt)
                self.assertNotIn("private headline", prompt)
                self.assertEqual(json.loads(prompt)["setting"], daily_editor.setting(TUESDAY))
            self.assertEqual([args.args[0] for args in send.call_args_list],
                             ["openai/gpt-oss-120b", "other:free", "openai/gpt-oss-20b"])

    def test_city_swaps_wrong_market_and_fake_personal_claims_are_rejected(self):
        post = example()
        with self.assertRaisesRegex(ValueError, "recent headline"):
            daily_editor.validate("bvtech", post, [post["title"].replace("Houston", "San Antonio")], TUESDAY)
        with self.assertRaisesRegex(ValueError, "article"):
            daily_editor.validate("bvtech", post, [], TUESDAY + timedelta(days=1))
        for claim in ("Jordan Polasek rescued a client.", "We fixed this at a warehouse.",
                      "BVTech managed this actual incident.", "The Austin office lost its records."):
            with self.assertRaises(ValueError):
                daily_editor.validate("bvtech", dict(post, lead=post["lead"] + " " + claim), [], TUESDAY)

    def test_extended_outage_starts_with_originals_then_switches_to_unindexed_practice(self):
        titles, keys = [], set()
        for i in range(42):
            day = TUESDAY + timedelta(days=i)
            post = daily_reserve.select("bvtech", day, titles.__contains__, recent=titles)
            self.assertIsNotNone(post, day)
            self.assertIsNone(publication_week.article_problem(post))
            daily_editor.business_check(post, day)
            daily_editor.distinct(post["title"], titles)
            key = publication_week.article_key(post)
            self.assertNotIn(key, keys)
            keys.add(key)
            titles.append(post["title"])
            if i < 14:
                self.assertFalse(post.get("noindex"))
            else:
                self.assertTrue(post["noindex"])
                self.assertIn("From the archive", post["html"])
                self.assertIn(day.isoformat(), post["title"])
                self.assertRegex(post["html"], r'<a href="/blog/[a-z0-9-]+">')
        self.assertEqual(set(titles[:14]), {a[0] for a in business_reserve.ORIGINALS})
        # Repository checks still prevent an overwrite after a receipt-store reset.
        self.assertTrue(daily_reserve.select("bvtech", TUESDAY, titles.__contains__)["noindex"])
        self.assertIsNone(daily_reserve.select("bvtech", TUESDAY, lambda _: True))

    def test_archive_review_changes_even_when_recent_titles_force_the_same_exercise(self):
        first = business_reserve.archive_drill(date(2027, 1, 3))
        later = date(2027, 1, 14)
        blocked = []
        for _ in range(2):
            blocked.append(business_reserve.archive_drill(later, blocked)["title"])
        post = business_reserve.archive_drill(later, blocked)
        self.assertEqual(first["title"][:-10], post["title"][:-10])
        # Publication fingerprints strip digits. A changed date alone cannot
        # be the only difference between a pair of practice sessions.
        def exercise(row):
            return {"html": row["html"].split("</p>", 1)[1]}
        self.assertNotEqual(publication_week.article_key(exercise(first)),
                            publication_week.article_key(exercise(post)))
