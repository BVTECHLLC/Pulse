"""BVTech listing only. Records entered in Google's own scheduling interface.

Each entry gives a Central time for duplicate protection, observed state and title.
These reservations never create Pulse delivery receipts. Google displayed 3 pm
without a time zone for scheduled entries. Reserve 3 pm Central on those dates
and display dates only, without inferring provider publication timestamps.
"""

NATIVE_SLOTS = (
    ("2026-12-21T20:04:32-06:00", "live", "Holiday IT handoff"),
    ("2026-12-28T15:00:00-06:00", "scheduled", "Test a backup restore"),
    ("2027-01-04T15:00:00-06:00", "scheduled", "Microsoft 365 onboarding"),
    ("2027-01-11T15:00:00-06:00", "scheduled", "Conference room Wi-Fi"),
)
