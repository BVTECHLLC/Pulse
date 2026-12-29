"""BVTech's one-use outage editions and a separate, unindexed archive exercise."""
from .daily_editor import distinct, market, setting


# Stable, existing BVTech articles. Link to the original rather than reprinting it.
_READING = (
    ("Laptop handoff", "preparing-a-laptop-for-a-traveling-employee-in-a-houston-warehouse",
     "Prepare a loaner for a morning visit. Have a substitute open a demonstration file on the loaner and identify the approved revision without asking the owner."),
    ("Restore test", "the-3-2-1-backup-rule-in-plain-english",
     "Ask the backup operator for a practice restore to a separate location. Compare the last entry of a fictional job list with the expected ending and count the rows."),
    ("Inbox review", "the-email-that-looks-real-is-the-whole-problem",
     "Draw a sample request to change a delivery address on paper. Have a colleague identify the existing contact record used to verify the change independently."),
    ("Sign-in plan", "multi-factor-authentication-is-the-cheapest-insurance-you-ll-ever-buy",
     "Imagine an employee has left a work phone at home. Find the approved support route from a signed-out device without requesting a reset or sharing credentials."),
    ("Update check", "patch-management-the-boring-habit-that-prevents-the-emergencies",
     "Choose a routine job in a practice environment and list the result expected after an application update. Compare the printed output and saved copy against a reference sample."),
    ("Office Wi-Fi", "wi-fi-security-basics-every-houston-small-business-needs",
     "Sketch the main work area on paper. Ask a teammate to mark a spot where the connection must support a call and record a test result there using a work device."),
    ("Guest access", "secure-your-business-wi-fi-in-san-antonio-a-simple-checklist",
     "Imagine a visitor arrives for a meeting. Have the host find the approved guest instructions without displaying a staff password or changing network settings."),
    ("File sharing", "8-microsoft-365-security-settings-san-antonio-businesses-need",
     "Make a practice folder diagram with a private draft and a finished copy. Mark exactly which file a guest should receive. Ask an administrator to check the proposed audience."),
    ("Recovery order", "backups-and-disaster-recovery-a-practical-guide-for-austin",
     "Pick one job that must resume after an interruption. Work backward from the first usable result and list the sign-in, software and data it depends on."),
    ("Support scope", "austin-businesses-outsource-it-or-hire",
     "Use a fictional broken printer ticket. Read the support agreement and identify who handles the workstation, the printer itself and any call to the equipment supplier."),
    ("Staff training", "quarterly-employee-security-training-strategy-for-san-antonio-smbs",
     "Give a teammate a printed example of a suspicious attachment notice. Ask them to demonstrate where a concern belongs using a blank practice form and no live links."),
)

_CHALLENGES = (
    ("a missing owner", "Have the first person leave the exercise. Who is authorized to take the next step when the usual owner is away?"),
    ("two revisions", "Hand over two versions of the instructions. Check which approval mark or publication date identifies the current one."),
    ("a shift change", "Stop halfway through and switch participants. Can the next shift find the last completed step without calling the earlier team?"),
    ("a closed office", "Repeat the discussion as if the office were closed. Which instruction depends on a binder, workstation or desk phone inside?"),
    ("a second location", "Ask another location to read the procedure. Replace an ambiguous direction such as upstairs with the precise site and department."),
    ("a delayed reply", "Assume the first request has gone unanswered. Set the point when the owner should follow up and identify the next approved contact."),
    ("a phone screen", "Read the handoff note on a small screen. Find the first line that needs horizontal scrolling or depends on a missing attachment."),
    ("duplicate requests", "Give two people the same practice request. What shared reference would tell the second person that someone has already started?"),
    ("a new starter", "Ask a newcomer to underline unfamiliar abbreviations. Rewrite the first unclear instruction and have them explain it in their own words."),
    ("a false finish", "Label the exercise complete before checking the result. Ask the reviewer to name the evidence still missing from that claim."),
    ("a shorter window", "Allow only half the expected time. Choose the safe stopping point and write down what remains unfinished for the next person."),
    ("an old shortcut", "Ask a second person to start from the current team directory instead of a saved bookmark. Compare where each route leads."),
    ("a lost note", "Remove the handwritten reminder from the exercise. Determine whether the shared record alone tells a substitute what happens next."),
)

_REVIEW = (
    "Circle the first word that two people interpreted differently and agree on a more specific replacement.",
    "Keep one example of an acceptable result alongside the note so a substitute can recognize it.",
    "Underline the point where a supervisor must approve any further action.",
    "Record how long it took to find the starting instructions separately from the time spent doing the task.",
    "Identify the team responsible for updating this note when the process changes.",
    "Add a safe stopping point for anyone who cannot confirm the expected result.",
    "Mark which part of the task could be demonstrated during a new employee’s first shift.",
)


def archive_drill(day, recent=()):
    """Recurring practice. Keep the issued challenge distinct from recent headlines."""
    city = market(day)
    ordinal = day.toordinal()
    for offset in range(len(_READING) * len(_CHALLENGES)):
        alternate, variant = divmod(offset, len(_CHALLENGES))
        topic, slug, task = _READING[(ordinal + alternate) % len(_READING)]
        challenge, prompt = _CHALLENGES[(ordinal + variant) % len(_CHALLENGES)]
        title = f"{city} · {topic} · {challenge.capitalize()} · {day.isoformat()}"
        try:
            distinct(title, recent)
            break
        except ValueError:
            continue
    else:
        raise ValueError("recent headline")
    return {
        "title": title,
        "excerpt": f"From the archive, a short {topic.lower()} exercise for {city} teams. {prompt.split('.')[0]}.",
        "noindex": True,
        "html": (
            f'<p>From the archive · {day.strftime("%A, %B %-d, %Y")}. Revisit the <a href="/blog/{slug}">{topic.lower()} guide</a> '
            'with a colleague. This is a practice exercise based on an earlier article. Its original publication date still applies.</p>'
            f'<h2>Try the task with {challenge}</h2>'
            f'<p>For example, imagine {setting(day)}. Choose one person to handle the task and another to review the result. '
            'Use fictional records only. Keep the exercise separate from customer accounts, live orders and production changes.</p>'
            f'<p>{task}</p><p>{prompt}</p>'
            '<h2>Leave a note the next person can test</h2>'
            '<p>Write down the starting point, the expected result and what the reviewer actually found. Record the first decision that required a guess. '
            'If the two accounts differ, ask the person responsible for that step to clarify the instruction before trying again.</p>'
            f'<p>{_REVIEW[(ordinal // 7) % len(_REVIEW)]} Hand the revised note to a colleague who missed the first run. '
            'The check passes when that colleague can identify the same result and explain who owns any unfinished work.</p>'
        ),
    }


# Each piece has its own handoff, verification step and worked example. Stable
# titles make the repository itself a durable record of which pieces were used.
ORIGINALS = (
    ("Which gate does a Houston delivery driver see?",
     "Use a practice delivery to find the first point where a phone map, a gate sign and a shipping confirmation disagree.",
     """<p>Open a sample delivery confirmation on a phone and follow its map link from a desk. Before a driver has to call for directions, compare the destination with the entrance that actually accepts freight.</p>
<h2>Read the label like a first-time visitor</h2>
<p>Suppose a Houston distributor has a public showroom facing one street and a receiving gate behind the building. Both share a mailing address. Create a fictional shipment marked Practice 42 and send the confirmation to a coworker who rarely visits the dock.</p>
<p>Ask the coworker to identify the gate, the receiving hours and the number to call if the gate is closed. Record what the message tells them before explaining the layout. A pin over the showroom can be technically accurate and still cost the receiving team a trip across the property.</p>
<h2>Change the right record</h2>
<p>If the message omits the entrance, check whether the shipping application stores delivery notes separately from the billing address. Have the shipping lead review a sample with the gate name and approach street beside the map link.</p>
<p>Print the revised label as well. Confirm the last line survives on paper. A visitor should be able to pick the correct entrance from either version.</p>"""),
    ("A Houston print shop’s test for the wrong proof",
     "Give two nearly identical files to the person releasing a print job. See which approval survives outside the design program.",
     """<p>Place two almost identical proofs in a practice folder. Give the person at the press a sample order and ask which file they would print. Keep the exercise away from the production queue.</p>
<h2>Put a change where it can hide</h2>
<p>For example, a Houston shop could make two versions of a fictional event poster. Both display the same headline. Revision B changes the room number in the footer from 104 to 140. Mark B approved in the practice order, then save a copy of A later so it sorts first by modification time.</p>
<p>Ask the operator to open the selected proof and read the room number aloud. Record whether they relied on the filename, the thumbnail or the approval attached to the order.</p>
<h2>Make the decision travel with the file</h2>
<p>If the newest file wins by accident, add the approved revision to the sample job ticket. Include a small preview of the changed area for the person checking the first sheet.</p>
<p>Repeat with an unrelated change and a different operator. The test passes when both the revision and the actual text match the approved order. Save the ticket layout with the shop’s other production examples.</p>"""),
    ("A Houston dispatch test for a canceled service call",
     "Follow one fictional cancellation from a dispatcher’s desk to a technician’s phone and the next available appointment.",
     """<p>Remove a visit from a training calendar and check the technician’s view. An empty square on the dispatch board only answers part of the question.</p>
<h2>Follow one afternoon appointment</h2>
<p>Imagine a Houston air conditioning company with two technicians taking calls on opposite sides of town. Use a test calendar and internal recipients only. Create a practice visit for the afternoon, assign it to the first technician and confirm the appointment appears on a test phone.</p>
<p>Have a dispatcher cancel the visit through the usual training workflow. Ask the technician to open the day’s route from the phone. Compare the result with the list of reminders waiting to go out.</p>
<h2>Check who can use the time</h2>
<p>Suppose the route clears but the booking page still shows the afternoon as occupied. Record the appointment number, cancellation time and the last time each screen refreshed. Check whether a separate travel block still holds that time.</p>
<p>Try booking a second fictional visit in the released window. Verify there is only one active assignment and the first reminder is gone. Give the calendar administrator the screen names and timestamps if any view disagrees.</p>"""),
    ("Will a Houston warehouse scanner preserve a leading zero?",
     "Check three sample stock codes before a spreadsheet import silently combines two different bins into one.",
     """<p>Choose two stock codes that differ only by a leading zero. Run them through a practice copy of the inventory report before accepting a new scanner or spreadsheet template.</p>
<h2>Build a small order with a known total</h2>
<p>For example, imagine a Houston warehouse where bin 071 holds four cartons and bin 71 holds six. Add a third bin named A71 with two cartons. Print the three practice labels and ask a receiver to scan each one into a training file.</p>
<p>Open the exported text in a plain text viewer before loading it into a spreadsheet. Check whether 071 is intact. Then compare the imported values. If the first two codes now read 71, the report can still show twelve cartons while pointing a picker to the wrong shelf.</p>
<h2>Test the return trip</h2>
<p>Have the report owner import the identifier column as text in a fresh copy. Save the file, reopen it through the normal reporting process and ask a picker to read back all three locations.</p>
<p>Record each expected code and quantity beside its observed value. Keep this sample with the import instructions so the next template change gets the same check.</p>"""),
    ("Can the Houston field team reopen a quote on a phone?",
     "Send a sample estimate through the usual delivery process and check which details survive a phone preview and a download.",
     """<p>Take a practice quote off the estimator’s large monitor. Open the delivered copy on the kind of phone a site supervisor carries and find the exact work included in the total.</p>
<h2>Make the exclusions easy to miss</h2>
<p>Suppose a Houston renovation team quotes cabinets for two rooms. The first room includes installation. The second includes delivery only. Put the difference in the normal scope column and use a fictional job number. Send a test copy to an internal reviewer with signing and payment disabled.</p>
<p>Ask the reviewer which room needs a separate installation estimate. Check the answer once in the email preview and again in the downloaded file. A narrow table may push a final word outside the printable area even though the spreadsheet looks fine.</p>
<h2>Compare the two exports</h2>
<p>Try a second layout with a short scope line beneath each room name. Keep the same quantities and total. Have another person read it without a verbal explanation.</p>
<p>Record the version that makes both the installation difference and the final total visible. Save that example alongside the quoting template and check it after the next layout change.</p>"""),
    ("Who gets a Houston tenant’s second repair request?",
     "Use a practice maintenance ticket to see whether a new photo and a corrected unit number land on the same work order.",
     """<p>Submit a fictional repair request in a training portal. Reply to the confirmation with a correction and find out which version a technician would take to the building.</p>
<h2>Give the two messages one owner</h2>
<p>Imagine a Houston property manager coordinating work at two buildings with a unit 204. Create a practice request for a sticking window at Building A. Send a follow-up from an internal test account correcting the location to Building B. Attach a picture of a blank sheet labeled Practice B.</p>
<p>Ask the coordinator to find the original request, the amended address and the attachment. Compare the ticket number in the confirmation with the number on the technician’s assignment. If a second ticket appeared, check whether both visits are still scheduled.</p>
<h2>Read the work order away from the desk</h2>
<p>Ask the technician to open the mobile view and identify the destination before seeing the office screen. Record whether the corrected building appears in the routing field or only in a comment.</p>
<p>Keep a short handoff example showing one active visit, the corrected address and the original request history. Use it when training the next coordinator.</p>"""),
    ("Check a Houston caterer’s pickup list before printing",
     "A late quantity change can reach the kitchen and miss the loading sheet. Rehearse one revision with a small practice order.",
     """<p>Print a sample loading sheet before and after a quantity change. Ask the person organizing pickup to identify which copy belongs at the door.</p>
<h2>Choose one item that moves between teams</h2>
<p>Suppose a Houston catering team prepares a fictional order for three coffee dispensers and four supply boxes. A coordinator adds a fourth dispenser after printing the original sheet. Save the change in a training order and have the kitchen lead open the preparation view.</p>
<p>Compare the quantity in that view with the file attached to the pickup calendar. A calendar invitation may still carry an earlier attachment even when the order screen shows four dispensers. Check the revision mark on the printed copy as well.</p>
<h2>Make the last change visible</h2>
<p>Ask the coordinator to place the approved revision and preparation time near the order number on the sample printout. Give a second employee both sheets, shuffled. Have them select the correct version and count the items aloud.</p>
<p>Record how obsolete copies leave the staging area and who confirms a late change. Keep the example with the packing checklist for the next busy pickup window.</p>"""),
    ("Will a Houston design review work without its author?",
     "Try opening a sample drawing from a separate project folder to find references that still point to the designer’s computer.",
     """<p>Open a copy of a practice drawing from a workstation that never held the original project. Compare it with a reference print before sending a design package outside the office.</p>
<h2>Include a detail that lives elsewhere</h2>
<p>For example, a Houston design office could prepare a fictional floor plan with a door symbol in a separate reference file and a title block in a shared library. Ask the designer to package the sample using the normal delivery process.</p>
<p>Have a reviewer open the package in a clean practice folder without access to the author’s personal files. Check that the door symbol appears, the sheet number is correct and the title block matches the reference print. Record any missing reference messages exactly as they appear.</p>
<h2>Fix the package at its source</h2>
<p>If the symbol disappears, ask the designer to inspect the reference location. A path that begins inside a personal folder deserves a closer look. Include only files the recipient is authorized to receive.</p>
<p>Repeat with the revised package on the second workstation. Save a checklist of the visible details the reviewer confirmed, along with the approved reference print and the package revision.</p>"""),
    ("A Houston front desk’s test for duplicate reminders",
     "Move a fictional visit between two offices and check the queue for messages that still point to the original location.",
     """<p>Move a practice appointment from one office to another. Before anyone contacts a real visitor, look for reminders that still show the previous location.</p>
<h2>Keep both offices in view</h2>
<p>Imagine a Houston practice with a north office and a west office. Use a training calendar with external messages disabled and a fictional appointment for the north office. Ask the receptionist to change the location to the west office while keeping the same arrival time.</p>
<p>Open the reminder preview, the calendar invitation and the printed schedule. Compare the address in each place. A map link in the footer may still point north even after the first line of the message says west.</p>
<h2>Check the count as well as the wording</h2>
<p>Have a second receptionist find every pending reminder associated with the sample appointment number. Record the destination and the scheduled send time for each one. An old entry may be waiting in a different office queue.</p>
<p>Confirm that only the intended messages remain and that every link points to the revised location. Save this example as a check for the next change to appointment templates.</p>"""),
    ("Can a Houston parts counter find yesterday’s return?",
     "Trace a fictional exchange across an evening shift and check that the replacement item and returned unit are counted separately.",
     """<p>Use two sample serial numbers to rehearse an exchange in a training system. Ask the opening clerk to reconstruct the return from the record left by the closing shift.</p>
<h2>Follow both pieces of equipment</h2>
<p>Suppose a Houston parts counter accepts a practice return marked R14 and issues a replacement marked R41. The model numbers match. The closing clerk marks R14 for inspection and records R41 on the exchange slip. Keep both items outside live inventory.</p>
<p>Ask the morning clerk to look up the exchange by the original order number. Check which unit the customer record would show and whether the returned item appears available for sale. A correct quantity on the summary report can hide two serial numbers in the wrong places.</p>
<h2>Test a second way to find the record</h2>
<p>Start again using only the replacement serial number. Compare the resulting history with the printed exchange slip. The clerk should be able to identify the original unit, its inspection status and the replacement without contacting the previous shift.</p>
<p>Record the first missing link and give the inventory lead the exact lookup path that failed.</p>"""),
    ("A spare microphone test for Austin event crews",
     "Run two fictional equipment orders through the rental calendar to see when a promised spare is really available.",
     """<p>Reserve a backup microphone in a practice calendar. Then ask another coordinator to book the same unit for a different room just after the first session ends.</p>
<h2>Count the time outside the session</h2>
<p>For example, an Austin event supplier might plan a morning presentation at one venue and an afternoon panel at another. Put thirty minutes between the bookings. Give the crew a sample itinerary that allows fifteen minutes for packing, twenty for travel and ten for setup.</p>
<p>Ask the coordinator to compare the actual transfer window with the time needed. The equipment list may show an open slot while the crew is still fifteen minutes short. Record whether the calendar reserves time for the handoff or only for the sessions themselves.</p>
<h2>Try the change from both ends</h2>
<p>Have the rental lead add the transfer time to the practice reservation. Check availability again from the second venue’s booking screen. Confirm that a different spare can still be reserved independently.</p>
<p>Give the loadout team the revised schedule. Each unit should have a clear destination and a departure time that leaves the crew enough room to set up.</p>"""),
    ("When an Austin software demo outlives a contractor’s access",
     "Rehearse the end of a temporary assignment with a mock project and find any demo materials still owned by one person.",
     """<p>Choose a sample demonstration that a contractor would normally run. Ask the person who will inherit it to start from the team workspace and finish the presentation using their own authorized account.</p>
<h2>Follow the links inside the presentation</h2>
<p>Suppose an Austin software team is preparing a fictional product demo. The presentation sits in the team folder, but the recording behind the opening slide lives in a personal training folder. Create a practice copy with the same arrangement and no customer material.</p>
<p>Have the presenter open every supporting file. Record which items require a request to the original owner. Check whether the team can replace the recording when the product screen changes.</p>
<h2>Test the ownership change</h2>
<p>Ask the administrator to put approved sample materials in the team’s managed location and update the links in the practice copy. Compare the presentation from the new owner’s view with the original reference.</p>
<p>Write down the person responsible for edits, the location of the master copy and the person authorized to approve publication. The handoff passes when a substitute can present and revise the sample without borrowing credentials or extending the contractor’s access.</p>"""),
    ("A San Antonio banquet team’s room change rehearsal",
     "Change one fictional meeting room and check what the front desk, banquet captain and printed lobby sign each show.",
     """<p>Move a practice meeting to another room without changing its start time. Ask the front desk and the person setting up the room to name the destination independently.</p>
<h2>Give the meeting one reference number</h2>
<p>Imagine a San Antonio hotel preparing two morning workshops with similar names. Create fictional bookings for Workshop East and Workshop West. Move only Workshop West from Room 12 to Room 21 in a training calendar. Keep any guest notifications switched off.</p>
<p>Ask the banquet captain to print the setup sheet while the front desk checks the lobby sign preview. Compare the room number, event reference and chair count on both copies. An earlier export can leave a perfectly legible sign pointing visitors to an empty room.</p>
<h2>Find where the old room survives</h2>
<p>Record when the sign file was generated and when the booking changed. If the file is older, ask the coordinator to regenerate the test sign from the current record. Check that Workshop East remains in its original room.</p>
<p>Save the sample output with a short instruction naming who refreshes each display after a late room change.</p>"""),
    ("Can a San Antonio booking desk spot a missing seat?",
     "Reconcile a partial cancellation across two pickup lists before a tour operator releases seats for a new reservation.",
     """<p>Cancel one seat from a practice group booking. Follow the change through the remaining balance of seats, the pickup list and the reservation screen a second agent would use.</p>
<h2>Give one group two meeting points</h2>
<p>Suppose a San Antonio tour operator has a fictional group of six. Four travelers meet at the first pickup point and two at the second. Use a training departure with no live notifications or payments. Have the booking agent remove one traveler from the second pickup.</p>
<p>Ask the coordinator to read the passenger counts from the driver’s sheet. Compare four plus one with the five remaining seats on the group reservation. A total of five on the office screen tells the driver very little if both original names remain on the second list.</p>
<h2>Check what a new agent can sell</h2>
<p>Open the same departure from another practice desk. Confirm that availability has risen by exactly one. Try adding a fictional single booking and then check the pickup totals again.</p>
<p>Record the booking number and the first screen that differed. Keep the completed example with the procedure for changing only part of a group.</p>"""),
)
