"""Repeatable office exercises using fictional work orders and no live customer data."""

from typing import NamedTuple


class _Job(NamedTuple):
    job: str
    role: str
    note: str
    change: str
    question: str


_JOBS = (
    _Job("an office furniture delivery", "driver",
         "Deliver the desks to Suite 220.", "Deliver the desks to Suite 202.",
         "Which suite gets the desks?"),
    _Job("a conference room setup", "coordinator",
         "Set up six tables in pairs.", "Set up six tables in a U shape.",
         "How should the tables be arranged?"),
    _Job("a laptop pickup", "courier",
         "Collect the laptops from the library.", "Collect the laptops from the main office.",
         "Where are the laptops waiting?"),
    _Job("a sign installation", "installer",
         "Use the blue version of the logo.", "Use the white version of the logo.",
         "Which logo belongs on the sign?"),
    _Job("a catering order", "catering lead",
         "Set up the buffet in the lobby.", "Set up the buffet on the patio.",
         "Where does the buffet go?"),
    _Job("a landscaping visit", "crew lead",
         "Mulch the beds along the sidewalk.", "Mulch the beds along the back fence.",
         "Which beds get the mulch?"),
    _Job("a print order", "print operator",
         "Print 60 copies on matte paper.", "Print 60 copies on glossy paper.",
         "Which paper goes in the printer?"),
    _Job("a product photo shoot", "photographer",
         "Use a gray background for the catalog.", "Use a white background for the catalog.",
         "Which background goes in the catalog photos?"),
    _Job("a supply run for a repair shop", "buyer",
         "Pick up two boxes of wide labels.", "Pick up two boxes of narrow labels.",
         "Which size labels does the shop need?"),
    _Job("an audiovisual equipment rental", "technician",
         "Pack two handheld microphones.", "Pack two lapel microphones.",
         "Which microphones go in the kit?"),
    _Job("a retail window display", "designer",
         "Feature the green chairs.", "Feature the oak benches.",
         "What furniture belongs in the window?"),
    _Job("a staff training session", "instructor",
         "Cover purchase orders first.", "Cover inventory counts first.",
         "Which topic opens the session?"),
    _Job("a warehouse collection", "driver",
         "Load at the east dock.", "Load at the west dock.",
         "Which dock should the truck use?"),
    _Job("an office move", "moving crew",
         "Take the bookcases to the break room.", "Take the bookcases to the training room.",
         "Where should the bookcases end up?"),
    _Job("a website update", "editor",
         "Feature the Austin showroom on the homepage.", "Feature the Houston showroom on the homepage.",
         "Which showroom gets the homepage spot?"),
    _Job("a batch of embroidered shirts", "machine operator",
         "Stitch the team name on the left sleeve.", "Stitch the team name on the right sleeve.",
         "Where does the team name go?"),
    _Job("a trade show booth setup", "exhibit lead",
         "Put the demo screen beside the entrance.", "Put the demo screen behind the counter.",
         "Where should visitors see the demo screen?"),
    _Job("a bicycle repair", "mechanic",
         "Fit a silver bell.", "Fit a black bell.",
         "Which bell goes on the bike?"),
    _Job("a flower delivery", "florist",
         "Use a tall glass vase.", "Use a short ceramic vase.",
         "Which vase goes with the arrangement?"),
    _Job("a showroom flooring estimate", "estimator",
         "Quote the front room only.", "Quote both rooms.",
         "How many rooms should the estimate cover?"),
    _Job("a batch of framed prints", "framer",
         "Use black frames for the prints.", "Use walnut frames for the prints.",
         "Which frames go on the prints?"),
    _Job("a podcast editing job", "producer",
         "Open with the host introduction.", "Open with the guest interview.",
         "What should listeners hear first?"),
    _Job("an event badge order", "volunteer coordinator",
         "Sort the badges by company.", "Sort the badges by last name.",
         "How should the badges be sorted?"),
)

# Each task uses facts from the same example. A revision always replaces the
# instruction, so a contradiction in a practice record has a definite answer.
_TESTS = (
    "What makes it onto a phone screen for {job}?\n\n"
    "A test order says, “{note}” Open the mobile view the {role} uses and "
    "read just the first screen.\n\n{question} If the answer is buried, try moving "
    "that detail into the task summary and check again.",

    "Imagine you get a last-minute correction on {job}.\n\n"
    "The original request said, “{note}” The customer has since said, “{change}”\n\n"
    "Try updating a practice order while a teammate has the old version open. "
    "What tells them something changed before they start work?",

    "How would a new employee find {job} without the order number?\n\n"
    "Create a test record that includes the instruction “{detail}” alongside a few similar "
    "jobs. Have someone locate it using only words from that note.\n\n"
    "If search ignores the notes, agree on a detail to put in every job title.",

    "Give two people the same fictional request for {job}.\n\n"
    "One gets a mock email and the other gets a pretend phone call. Both include the same "
    "reference number and the instruction “{note}”\n\n"
    "Walk through intake together. Where would the second person notice the first order "
    "before assigning the work twice?",

    "Leave one detail out of a practice request for {job}.\n\n"
    "The missing sentence reads, “{note}” Let a coworker take the request "
    "as far as they can.\n\n{question} At what point does someone ask, and how does the "
    "{role} know the job is waiting for clarification?",

    "Try a shift change halfway through {job}.\n\n"
    "A fictional customer tells the outgoing shift, “{note}” Let them write "
    "their usual handoff and step away.\n\n"
    "Can the next person answer this from the handoff alone? {question} "
    "Compare the answer with the original wording.",

    "Suppose the person assigned to {job} calls in sick.\n\n"
    "Reassign a sample ticket carrying the note “{detail}” in a training workspace. "
    "Look at both people's work lists.\n\n"
    "Check that the replacement has the instruction and that the original assignment "
    "no longer looks like a second open job.",

    "A paper work order for {job} needs to stand on its own.\n\n"
    "Place “{detail}” at the end of a long practice order. Open the print preview with "
    "the paper size your office actually uses.\n\n"
    "Does the sentence get cut off or spill onto a loose page with no job number?",

    "Move {job} to another day on a practice calendar.\n\n"
    "Start with a sample work order that says, “{note}” Reschedule it the way your "
    "front desk normally would.\n\n"
    "Open the new entry from the assignment list. {question} "
    "Check whether the instruction moved with the appointment or stayed behind.",

    "Can you reconstruct the decisions behind {job}?\n\n"
    "Start a mock order with “{note}” Replace that request with “{revision}” and mark "
    "the sample complete.\n\n"
    "Ask a colleague to show you the original instruction, the revision and when the "
    "change happened. See how much you can recover without anyone's personal inbox.",

    "What would your team accidentally copy into a repeat order for {job}?\n\n"
    "Duplicate a fictional completed order containing “{note}” The new request says, "
    "“{change}”\n\n"
    "Review the copied checklist, attachments and default notes. Mark the fields "
    "you'd want to start blank next time.",

    "Look at both sides of the confirmation for {job}.\n\n"
    "Put “{detail}” in a practice order. Add a separate internal comment asking a teammate "
    "to check staffing.\n\n"
    "Preview the customer copy without sending it. Can the customer verify the instruction "
    "while the staffing conversation stays inside the office?",

    "Take the software out of {job} for five minutes.\n\n"
    "Sketch the paper form you'd use during an outage. Halfway through this fictional "
    "job, replace “{detail}” with “{change}”\n\n"
    "Hand the form to someone else to enter into a training system. Which instruction "
    "survives, and can they tell who recorded the change?",

    "Ask the person quoting {job} to sit beside the person doing it.\n\n"
    "Add “{detail}” to a sample estimate. Convert it into a work order in a test account. "
    "Now read the task list the {role} gets.\n\n"
    "{question} Flag any instructions that disappeared between the two screens.",

    "Imagine a customer calls back about {job} while the office manager is at lunch.\n\n"
    "The sample order says, “{note}” Give the person covering the phone their normal "
    "view of the job and start a timer.\n\n"
    "{question} Count the screens they need to answer accurately before deciding "
    "whether to change the layout.",

    "Try closing out {job} with a single word.\n\n"
    "The mock order said, “{note}” The completion record says “Done.” "
    "What could a supervisor verify from that?\n\n"
    "Have the {role} write a one-line example of what actually happened. Compare "
    "the two records and decide what belongs on the closeout form.",

    "Which update wins when two people edit {job} at once?\n\n"
    "Open a fictional order in two staff sessions in a test workspace. Have one person "
    "change “{detail}” to “{revision}” while the other edits the job title.\n\n"
    "Save in turn and reopen the record. Check that both edits survived or that someone "
    "got a clear warning.",
)


def exercise(index: int) -> str:
    """Walk all 391 pairs before repeating, without depending on process state."""
    # Each 23-day pass covers every job. For a given job the exercise advances
    # by 116 mod 17, coprime to 17, so each pass gives it a different task.
    turn, offset = divmod(index, len(_JOBS))
    job = _JOBS[(offset * 7) % len(_JOBS)]
    task = _TESTS[(index * 5 + turn) % len(_TESTS)]
    return task.format(**job._asdict(), detail=job.note.rstrip("."), revision=job.change.rstrip("."))
