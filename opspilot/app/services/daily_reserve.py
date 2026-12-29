"""Reviewed editions for brief provider outages. Never re-date an existing article."""
from . import field_note_reserve, publication_week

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
    "bvtech": [
        ("Can someone cover the shared inbox at lunch?",
         "Run a two-message rehearsal to check who can see a request, who owns the reply and where the next shift finds it.",
         """<p>Two people can read the same inbox and still leave a customer waiting. Test the handoff with two harmless messages and a coworker who normally covers lunch. Use an internal test sender and keep the practice thread separate from customer mail.</p>
<h2>Give each message a different job</h2>
<p>For example, send one request titled Practice delivery window and another titled Practice address change. Ask the regular coordinator to claim the first and leave the second untouched. Write down where the team expects to see the owner of a request. A read flag alone says very little about who is working on it.</p>
<p>Have the covering person open the shared inbox with their own account. Check that they can identify the unclaimed message, assign it to themselves and reply to the internal sender using the expected team address.</p>
<h2>Verify the return trip</h2>
<p>Ask the sender to confirm which address appears on the reply. Then have the returning coordinator find the response without asking the covering person to forward anything. Compare the sent time and the name on the assignment.</p>
<p>If the reply is missing from the shared history, record which inbox contains it and ask the administrator to review the sent-copy settings. Repeat the exercise before the next coverage shift. The test passes when both people can explain the state of both requests using the shared record alone.</p>"""),
        ("What breaks when the office scanner changes?",
         "A test page and a destination checklist can catch missing files and misrouted scans before a replacement printer goes into service.",
         """<p>Start the replacement checklist at the destination. A device can produce a perfect scan and still send it to a folder nobody checks. Write down the name of each button staff actually use and ask the recipient what should appear at the other end.</p>
<h2>Trace one test sheet</h2>
<p>Suppose a front desk sends packing slips to receiving and signed forms to an office manager. Create two practice sheets with large, different labels and no real personal information. Have the administrator verify the intended destinations before anyone sends a page. Record the time, expected file name and intended reader.</p>
<p>Run the receiving test first. Ask the recipient to open the file from their usual workstation and read the label back. Check page order and legibility. Repeat with the other sheet, then confirm that each team sees only the material intended for its role.</p>
<h2>Check what the next person sees</h2>
<p>Have a colleague scan a second copy of the same sample. Compare the two file names. If the second scan replaces the first, agree on a naming rule and repeat the test. A duplicate name can hide a missing record even when the device reports success.</p>
<p>Keep a short record of expected results and who confirmed them. If a page lands in an unexpected place, pause the rollout and ask the administrator to correct routing before real documents enter the machine.</p>"""),
    ],
}

def select(site, day, exists):
    if site == "autumn":
        return None  # Never substitute a generic or previous photo reflection.
    if site == "txplants":
        return field_note_reserve.choose(None, exists)
    for title, excerpt, body in PAGES[site]:
        post = {"title": title, "excerpt": excerpt, "html": body}
        if not publication_week.article_problem(post) and not exists(title):
            return post
    return None
