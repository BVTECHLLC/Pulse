"""Reviewed editions for brief provider outages. Never re-date an existing article."""
from . import daily_editor, field_note_reserve, publication_week
from .business_reserve import ORIGINALS, archive_drill

PAGES = {
    "jp": [
        ("The second person test for a finished project",
         "Before accepting a handoff, give a teammate the instructions and watch where they need the author.",
         """<p>A project can work beautifully while its builder is in the room. Before signing off, hand the instructions to someone who missed the project meetings. Give them one ordinary task and let them decide where to start.</p>
<h2>Write the finish line first</h2>
<p>Suppose a studio has a new way to deliver proofs. The designer knows the folder structure by heart. A substitute needs to find the approved revision and send a test link to an internal reviewer. Make a practice folder with two versions of a fictional order. Write down which file the reviewer should receive and which one must stay private.</p>
<p>Ask the substitute to use the written guide. The designer can observe and record each pause. Stop the exercise before any real delivery or permission change.</p>
<h2>Count the missing decisions</h2>
<p>If the substitute asks which revision counts as final, another screenshot of the share button will do little good. Name the person who approves revisions and show where that approval appears. If the reviewer can see both files, check the scope of the link and fix the sharing procedure.</p>
<p>Repeat with a different sample order. Confirm the reviewer can open exactly one approved proof. Save the final instructions beside the work so a substitute can find them. Which decision on the next handoff still depends on having the builder in the room?</p>"""),
        ("Put an expiration date on a workaround",
         "A temporary spreadsheet deserves an owner, a clear exit condition and a way to verify the final handoff.",
         """<p>The fastest way to end a workaround is to agree on its last job while everyone still remembers why it exists. Set a date to review it and choose the person who can retire it.</p>
<h2>Describe the gap in one sentence</h2>
<p>Suppose a small dispatch office has a new booking system. It accepts morning and afternoon jobs, but drivers need a separate list of customers who requested a call before arrival. A shared spreadsheet fills the gap. The overhead starts when two people change the same booking in different places.</p>
<p>Write a short note beside the sheet. The dispatcher owns the call list. The booking record remains authoritative. A change goes there first. The team will review the sheet when the new call flag is available.</p>
<h2>Check the replacement on a quiet day</h2>
<p>Create a sample route with a cancellation, a changed time and two callbacks. Compare the new view with the sample. Ask a second dispatcher to find the callbacks without opening the sheet. Record any difference, including one that a veteran would silently correct.</p>
<p>When the two views agree, confirm who needs the old records and follow the office retention process. Update the daily instructions and remove the obsolete shortcut. Which shortcut on the team desktop still points to a supposedly temporary process?</p>"""),
    ],
    "bvtech": ORIGINALS,
}


def select(site, day, exists, *, recent=()):
    if site == "autumn":
        return None  # Never substitute a generic or previous photo reflection.
    if site == "txplants":
        return field_note_reserve.choose(None, exists)
    for title, excerpt, body in PAGES[site]:
        post = {"title": title, "excerpt": excerpt, "html": body}
        if site == "bvtech":
            if title in recent or daily_editor.market(day) not in title:
                continue
            try:
                daily_editor.distinct(title, recent)
                daily_editor.business_distinct(title, recent)
                daily_editor.business_check(post, day)
            except ValueError:
                continue
        if not publication_week.article_problem(post) and not exists(title):
            return post
    if site == "bvtech":
        # A prolonged outage must never re-date an old article as new.
        post = archive_drill(day, recent)
        if not publication_week.article_problem(post) and not exists(post["title"]):
            return post
    return None
