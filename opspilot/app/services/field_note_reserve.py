"""Choose one original Texas Roots article without republishing an old slug."""
from __future__ import annotations

from collections.abc import Callable

from .publication_week import field_note_problem


# Keep titles stable. The site's existing title-to-path lookup is the record
# of which notes have been used, including notes published before a restart.
_NOTES = (
    {
        "title": "Where Does the Winter Sun Land on Your Porch?",
        "excerpt": "Use a spare pot and a few photos to compare two spots before moving your whole container garden.",
        "html": (
            "<p>A porch can look bright all afternoon while the roof shades every leaf "
            "below the railing. Before you haul a row of pots across the yard, find out "
            "where the sun actually reaches plant height.</p>"
            "<h2>Follow the shadow of a pencil</h2>"
            "<p>Choose two places that could hold the same pot. On a clear day, stand "
            "a pencil upright in an empty pot at each spot. Look for a distinct pencil "
            "shadow on a sheet of paper at rim height. Check at breakfast, noon and "
            "midafternoon. Take a photo each time. If clouds roll in off the Gulf, "
            "mark that check as cloudy and try again on another day.</p>"
            "<h2>Make the move in stages</h2>"
            "<p>Suppose the east end gets direct light only at breakfast while the "
            "other end gets it at noon and again at three. Try a single pot in the "
            "second spot and compare its new growth with a similar plant over the next "
            "couple of weeks. Repeat the shadow check in spring. A winter map is a "
            "snapshot of one season.</p>"
        ),
    },
    {
        "title": "Draw a Puddle Map After a Gulf Coast Shower",
        "excerpt": "Track which parts of a garden path dry first and use the results to plan your next planting day.",
        "html": (
            "<p>Where do you leave your boots when the yard turns to gumbo? That muddy "
            "walk between the back door and the garden is worth a page in your notebook. "
            "A single wet stretch can decide which bed you actually visit every day.</p>"
            "<h2>Sketch the route from the door</h2>"
            "<p>Draw the house, your garden gate and one fixed landmark like a pecan "
            "tree. From a dry spot after the rain, outline the puddles you can see. "
            "Add the time. Use another color to trace the edges a few hours later. "
            "Check again the next morning and circle any water that remains.</p>"
            "<h2>Give one change a trial</h2>"
            "<p>Compare your map with a second shower. If the gate corner stays wet "
            "both times but a nearby stretch clears quickly, mark an alternate route "
            "on paper. Try the walk when the yard dries. Can you get a loaded garden "
            "cart around the bend? That little test can change where you put the next "
            "bed before you spend a dime on lumber.</p>"
        ),
    },
    {
        "title": "A Seed Packet Audit Before You Order Another Variety",
        "excerpt": "Match the seeds in your drawer to the space in one bed and make a shorter shopping list.",
        "html": (
            "<p>Three envelopes of beans might cover a whole fence or just one small "
            "corner. Before the next seed order, empty the drawer onto a table and "
            "start with the space you want to fill.</p>"
            "<h2>Count spaces first</h2>"
            "<p>Pick one row and measure its usable length. Check the packet for the "
            "final spacing of that variety. For example, a six-foot row with a plant "
            "every six inches has room for twelve plants if you leave three inches "
            "at each end. Write the number on a slip of paper beside the packet.</p>"
            "<h2>Separate the wish list from the gaps</h2>"
            "<p>Count the seeds you have and note the year on each envelope. Twelve "
            "seeds leave no room for a missed sprout in that example. Flag any opened "
            "packet with an uncertain count or unknown age. Before ordering, compare "
            "the remaining gaps with your other packets. A second variety you already "
            "own might fill the short end of the row. Keep its name on a separate "
            "label so you can compare the two at harvest.</p>"
        ),
    },
    {
        "title": "Try the Reach Test Before You Build a Raised Bed",
        "excerpt": "Lay out a bed with string and a handful of empty pots to see where you can comfortably reach.",
        "html": (
            "<p>A bed tucked against a fence gives you only one side to work from. "
            "A narrow strip beside a Gulf Coast driveway might have room for a wide "
            "box on paper, yet leave the back row out of reach.</p>"
            "<h2>Mock up a harvest</h2>"
            "<p>Lay string on the ground to mark the outline. Place empty nursery pots "
            "at the back corners and along the middle. From the path, try to pick up "
            "each pot and set it back without stepping inside the outline. Ask anyone "
            "else who gardens with you to try it too. For a tall bed, repeat the test "
            "on a table near the planned height.</p>"
            "<h2>Trade a few inches for access</h2>"
            "<p>Move the far edge closer until every pot is easy to reach. Measure "
            "that width and sketch a second version with a path on both sides. Count "
            "how many pots fit comfortably in each layout. Take a watering can along "
            "the proposed paths one last time before you choose the lumber.</p>"
        ),
    },
    {
        "title": "Keep a Bloom Calendar for One Corner of Your Texas Garden",
        "excerpt": "A weekly photo can reveal a gap between bloom times that a nursery label misses.",
        "html": (
            "<p>Two plants labeled for spring can put on completely separate shows "
            "along the Texas coast. If you want a little color by the front steps "
            "through more of the year, start by finding the quiet weeks.</p>"
            "<h2>Pick a view you can repeat</h2>"
            "<p>Stand at the same porch post once a week and photograph the same "
            "patch of garden. Give each plant a short name in your notebook. Mark "
            "buds, open flowers or spent blooms beside each name. If nothing is "
            "flowering, record that too. Leave a blank for a week you missed.</p>"
            "<h2>Shop for the gap</h2>"
            "<p>Line up the photos by date. Suppose the last flowers fade in one "
            "clump three weeks before the next one opens. During that gap, look "
            "around local gardens with similar sun and soil. Ask which plants are "
            "flowering there. Choose one candidate to try in a small space and check "
            "your calendar next year to see how much the bloom periods overlap.</p>"
        ),
    },
)


def choose(candidate: dict | None, exists_callable: Callable[[str], bool]) -> dict | None:
    """Prefer an eligible draft, then the first unused note. Never guess on lookup failure."""
    checked = set()
    for source in (candidate, *_NOTES):
        if not isinstance(source, dict):
            continue
        # Accept copy only. A JSON draft cannot select the path, author, or daily cap.
        fields = {key: source.get(key, "") for key in ("title", "excerpt", "html")}
        if not all(isinstance(value, str) for value in fields.values()):
            continue
        post = {key: value.strip() for key, value in fields.items()}
        title = post["title"]
        if title in checked or field_note_problem(post):
            continue
        checked.add(title)
        if not exists_callable(title):
            return post
    return None
