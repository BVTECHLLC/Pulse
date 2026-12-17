"""v1.185 Weekly Story Arc — LinkedIn posts that build ONE story Mon -> Fri.

The operator's playbook: give away real value all week, then pitch on Friday.
Each week is a campaign with five parts:

  Mon  story   — a real-world pattern that hooks the reader (the problem)
  Tue  lesson  — the free, practical how-to
  Wed  tool    — a free BVTech tool (bvtech.org/tools/...) that does the work
  Thu  proof   — a deeper free check / second tool / free resource
  Fri  offer   — the pitch: what BVTech does + one clear call to action

Every post ends with what's coming tomorrow ("Tomorrow: ..."), and Friday
teases next week's campaign, so the feed reads like a series, not a pile of
tips. Weekends post nothing. On a holiday Friday the offer moves to Thursday
(and Thursday's part is dropped) so a pitch never lands on Christmas.

Copy is written in the owner's first-person voice — an established business
(BVTech since 2013), never a student/startup voice — and is used VERBATIM the
first time a campaign runs, so what the operator approved in the 30-day plan
is exactly what posts. When a campaign comes round again in the rotation the
body is freshened by the AI writer (same facts/structure), falling back to the
approved copy whenever AI is unavailable. Pure functions, no I/O except the
optional AI call, so the calendar is fully testable offline.
"""
from __future__ import annotations

from datetime import date, timedelta

# --------------------------------------------------------------------------- #
# Calendar
# --------------------------------------------------------------------------- #
PLAN_START = date(2026, 12, 21)      # Monday — Day 1 of the 30-day plan
# The approved 30-day plan, one campaign per week from PLAN_START.
PLAN_ORDER = ["fake_favor", "forgotten_doors", "backup_reality",
              "domain_spoofing", "human_firewall"]
# After the plan: evergreen rotation (the AI writer freshens repeats).
ROTATION = ["breakfix_math", "fake_favor", "backup_reality", "domain_spoofing",
            "human_firewall", "forgotten_doors"]
# No post on these dates (US holidays that land on weekdays).
HOLIDAYS = {date(2026, 12, 25), date(2027, 1, 1), date(2027, 5, 31),
            date(2027, 7, 5), date(2027, 9, 6), date(2027, 11, 25),
            date(2027, 11, 26), date(2027, 12, 24), date(2027, 12, 31)}
ROLES = ("story", "lesson", "tool", "proof", "offer")   # Mon..Fri

# --------------------------------------------------------------------------- #
# Campaigns (owner voice). `teaser` is what the PREVIOUS post promises
# ("Tomorrow: <teaser>."); `hook` is what last Friday promised ("Next week: ...").
# --------------------------------------------------------------------------- #
CAMPAIGNS: dict[str, dict] = {
    "fake_favor": {
        "title": "The Fake Favor",
        "hook": "the email that looks exactly like it came from your boss",
        "tags": "#CyberSecurity #SmallBusiness #Phishing",
        "days": {
            "story": {
                "link": "https://bvtech.org/cyber-range/scam-museum/",
                "teaser": "",
                "body": (
                    "The most expensive email your team gets this year will probably look boring.\n\n"
                    "Here's a pattern I've watched play out more times than I can count since I "
                    "started BVTech in 2013:\n\n"
                    "An office manager gets a quick note from \"the owner.\" Right name. Casual tone. "
                    "\"Need a favor - can you grab six gift cards for client thank-yous? I'm in "
                    "meetings all day, just text me the codes. Keep it between us.\"\n\n"
                    "It's a busy week. She wants to help. By lunch the codes are gone, and they are "
                    "not coming back.\n\n"
                    "Nobody here was careless. The email was built to land when people are rushed "
                    "and eager to help - which is why month-end, payroll week and the holidays are "
                    "prime season for it.\n\n"
                    "This week I'm breaking this attack down, sharing the 30-second check that stops "
                    "it, and giving away the free tools we built to catch it. If you want to see real "
                    "(defanged) examples first, our free Scam Museum has a whole wall of them - link below."),
            },
            "lesson": {
                "link": "https://bvtech.org/academy/glossary/phishing/",
                "teaser": "the 30-second check that stops almost every fake",
                "body": (
                    "Yesterday: the \"quick favor\" email that cost a business its gift card budget. "
                    "Today: how to catch it in 30 seconds.\n\n"
                    "Before anyone acts on an email that asks for money, logins or secrecy, run these "
                    "five checks:\n\n"
                    "1. Read the address, not the name. Display names are free to fake - any name can "
                    "come from any Gmail account on earth.\n"
                    "2. Urgency + secrecy = stop. \"Keep this between us\" and \"I'm in meetings\" are "
                    "the tell, not the excuse.\n"
                    "3. Hover before you click. If the link text says one thing and the real address "
                    "says another, you're done.\n"
                    "4. Money or bank changes get a phone call - to a number you already have, never "
                    "the one in the email.\n"
                    "5. When in doubt, look at the headers. That's where the real sender hides.\n\n"
                    "Screenshot this and send it to your team. It costs nothing and it works.\n\n"
                    "More plain-English definitions (phishing, social engineering, MFA) are free in "
                    "our glossary - link below."),
            },
            "tool": {
                "link": "https://bvtech.org/tools/email-header-analyzer/",
                "teaser": "a free tool that shows you who really sent an email",
                "body": (
                    "Free tool day.\n\n"
                    "Check #5 yesterday was \"look at the headers.\" Most people have never seen an "
                    "email header, so we built something that reads them for you.\n\n"
                    "The BVTech Email Header Analyzer: paste a suspicious email's full headers and get "
                    "a plain-English readout -\n"
                    "- the real path the message took, hop by hop\n"
                    "- SPF, DKIM and DMARC results (was that server allowed to send as that domain?)\n"
                    "- Reply-To mismatches, the classic \"your reply goes somewhere else\" trick\n\n"
                    "It runs entirely in your browser. Nothing is uploaded, no signup.\n\n"
                    "Where to find headers: in Outlook, open the message -> File -> Properties -> "
                    "\"Internet headers.\" In Gmail, the three dots -> \"Show original.\"\n\n"
                    "Rather not dig into headers at all? Our free \"Can I Trust This Email?\" checker "
                    "takes the whole message and explains the red flags in plain English.\n\n"
                    "Tool link below."),
            },
            "proof": {
                "link": "https://bvtech.org/tools/password-breach-checker/",
                "teaser": "how to tell if your team's passwords are already in a breach",
                "body": (
                    "Here's the part of the \"fake favor\" story most people miss.\n\n"
                    "A lot of these scams don't start with a guess. They start with a password that "
                    "leaked from some other site years ago - reused on a work account - which lets the "
                    "attacker into a real mailbox. Now the \"favor\" comes from the real account, and "
                    "every check from this week gets harder.\n\n"
                    "So today's free tool: the BVTech Password Breach Checker. Type a password and it "
                    "tells you whether it has shown up in known data breaches.\n\n"
                    "The important part: your password never leaves the page. It's hashed on your "
                    "device and only the first 5 characters of that hash are sent (the k-anonymity "
                    "method, via Have I Been Pwned's range API). Not even the breach database learns "
                    "what you typed.\n\n"
                    "If a password your team uses shows up: change it everywhere it's used and turn "
                    "on multi-factor authentication. That one-two punch shuts down most account "
                    "takeovers.\n\n"
                    "Link below."),
            },
            "offer": {
                "link": "https://bvtech.org/book/",
                "teaser": "what we actually do about this - and a free call if you want one",
                "body": (
                    "This week, for free: the anatomy of a \"fake favor\" email, a 30-second check "
                    "your team can use today, and free tools that show who really sent a message.\n\n"
                    "Now the part where I tell you what we do for a living.\n\n"
                    "BVTech has protected Texas businesses since 2013. For email, that means:\n"
                    "- filtering and impersonation protection, so most of these never reach an inbox\n"
                    "- multi-factor authentication rolled out properly, for everyone\n"
                    "- security awareness training your team won't hate\n"
                    "- a real person who answers when something looks off - before anyone buys a "
                    "gift card\n\n"
                    "If you'd like a second set of eyes on your email security, book a 15-minute call "
                    "with a BVTech engineer, not a salesperson. You'll leave with a straight answer "
                    "either way.\n\n"
                    "Link below."),
            },
        },
    },
    "forgotten_doors": {
        "title": "The Doors You Forgot to Lock",
        "hook": "the former employee who still has the keys",
        "tags": "#CyberSecurity #SmallBusiness #ITSecurity",
        "days": {
            "story": {
                "link": "https://bvtech.org/guides/cybersecurity-checklist.html",
                "teaser": "",
                "body": (
                    "Quick question for business owners: how many people who no longer work for you "
                    "can still log in to something you own?\n\n"
                    "Most owners say zero. When we actually look, the answer is rarely zero.\n\n"
                    "A pattern I've seen again and again: someone leaves on good terms. Their laptop "
                    "comes back. Their desk gets cleaned out. But their Microsoft 365 account, the "
                    "shared Dropbox, the accounting login, the vendor portal and the Wi-Fi password "
                    "all quietly stay the same.\n\n"
                    "Nothing bad happens - until their personal email gets breached and that old work "
                    "password turns out to still work.\n\n"
                    "That isn't a hacker breaking down the door. It's a door nobody remembered to lock.\n\n"
                    "A quiet week is the perfect time to fix this, and this week I'm giving you "
                    "everything you need to do it yourself.\n\n"
                    "To start, our free 42-point cybersecurity checklist covers access, email, "
                    "backups, devices and training - link below."),
            },
            "lesson": {
                "link": "https://bvtech.org/academy/glossary/multi-factor-authentication/",
                "teaser": "the 30-minute access review you can do this week",
                "body": (
                    "Yesterday: the former employee who still had the keys. Today: the 30-minute fix.\n\n"
                    "Block half an hour and walk through this list:\n\n"
                    "1. Pull your user list in Microsoft 365 or Google Workspace. Anyone who's gone? "
                    "Disable the sign-in today - keep the mailbox if you need it.\n"
                    "2. Check shared passwords. Wi-Fi, the alarm panel, the \"everyone uses this one\" "
                    "login. If someone who left knew it, change it.\n"
                    "3. Look at admin rights. Only people who truly need admin should have it - "
                    "usually fewer than you think.\n"
                    "4. Turn on multi-factor authentication for every account that supports it, "
                    "email first.\n"
                    "5. Write it down. A one-page list of systems and who has access turns the next "
                    "departure into a 10-minute task instead of a mystery.\n\n"
                    "Do just #1 and #4 and you've closed the two biggest doors most small businesses "
                    "leave open.\n\n"
                    "If MFA is new to you, our free glossary explains it in plain English - link below."),
            },
            "tool": {
                "link": "https://bvtech.org/tools/password-generator/",
                "teaser": "a free generator for passwords nobody can guess (and anyone can type)",
                "body": (
                    "Free tool day.\n\n"
                    "Step 2 yesterday was \"change the shared passwords.\" The usual problem: people "
                    "pick something they can remember, which means something someone else can guess.\n\n"
                    "So use the BVTech Secure Password Generator:\n"
                    "- strong random passwords from cryptographically secure randomness\n"
                    "- a passphrase mode for logins people actually have to type (Wi-Fi, door panels)\n"
                    "- an \"avoid look-alikes\" option so nobody confuses l, 1 and I\n"
                    "- generated in your browser - nothing is sent or stored\n\n"
                    "My rule for clients: one unique password per system, kept in a password manager, "
                    "with MFA on top. Reused passwords are how one small breach becomes a big one.\n\n"
                    "Link below."),
            },
            "proof": {
                "link": "https://bvtech.org/tools/password-breach-checker/",
                "teaser": "how to check whether a password is already in a breach",
                "body": (
                    "Before you retire those old passwords, it's worth knowing which ones are already "
                    "out there.\n\n"
                    "The BVTech Password Breach Checker tells you whether a password has appeared in "
                    "known data breaches - without revealing it. It's hashed on your device and only "
                    "the first 5 characters of the hash are sent (k-anonymity, via Have I Been Pwned's "
                    "range API).\n\n"
                    "How I'd use it this week:\n"
                    "- check the shared passwords from Tuesday's list\n"
                    "- check the one you \"only use for unimportant sites\" (everyone has one, and it's "
                    "usually on the email account too)\n"
                    "- anything that shows up: change it everywhere and turn on MFA\n\n"
                    "Five minutes, and one of the highest-value five minutes you'll spend on security "
                    "this year.\n\n"
                    "Link below."),
            },
            "offer": {
                "link": "https://bvtech.org/free-review/",
                "teaser": "how we handle this for clients - and a free review to start",
                "body": (
                    "This week, for free: the former-employee story, a 30-minute access review and a "
                    "password generator that makes the cleanup easy.\n\n"
                    "Here's what we do for a living.\n\n"
                    "At BVTech, access is part of the routine. When someone joins, they get exactly "
                    "what they need. When someone leaves, every account is closed the same day. Admin "
                    "rights get reviewed. MFA is on, everywhere. And it's documented, so you're never "
                    "guessing who can get into what.\n\n"
                    "If you'd like to know where you stand, claim a free 20-minute IT & security "
                    "review. A real BVTech technician checks your email security, backups and top "
                    "risks remotely, then sends you a plain-English report. No cost, no pressure, no "
                    "jargon.\n\n"
                    "Link below."),
            },
        },
    },
    "backup_reality": {
        "title": "The Backup That Wasn't",
        "hook": "the backup that turned out not to be a backup",
        "tags": "#DataProtection #Backup #SmallBusiness",
        "days": {
            "story": {
                "link": "https://bvtech.org/academy/glossary/ransomware/",
                "teaser": "",
                "body": (
                    "Every business I meet \"has backups.\" Far fewer have ever tried to restore one.\n\n"
                    "Here's how the story usually goes: a server drive dies, or ransomware encrypts "
                    "the shared drive, or someone deletes the wrong folder. No panic - \"we have "
                    "backups.\"\n\n"
                    "Then someone tries to restore. The backup job has been failing quietly for months. "
                    "Or it backed up everything except the one database that mattered. Or it sat on "
                    "the same network, so the ransomware encrypted the backup too.\n\n"
                    "In over a decade of running BVTech, the hardest phone calls haven't been about the "
                    "disaster. They've been about the backup nobody had tested.\n\n"
                    "A backup you've never restored is a hope, not a plan.\n\n"
                    "This week: how real backups work, a free calculator for what downtime actually "
                    "costs you, a 15-minute restore test you can run yourself, and a free report.\n\n"
                    "If ransomware is still a fuzzy concept, our glossary explains it in plain English "
                    "- link below."),
            },
            "lesson": {
                "link": "https://bvtech.org/guides/texas-smb-it-guide.html",
                "teaser": "what a backup that actually works looks like",
                "body": (
                    "Yesterday: the backup that wasn't. Today: what a backup that actually works "
                    "looks like.\n\n"
                    "The simplest standard is 3-2-1:\n"
                    "- 3 copies of your data (the original plus two backups)\n"
                    "- on 2 different kinds of storage\n"
                    "- with 1 copy offsite\n\n"
                    "I'd add two more rules:\n"
                    "- Make one copy immutable - it can't be changed or deleted for a set period, even "
                    "by an admin account. That's what stops ransomware from encrypting your backups "
                    "along with everything else.\n"
                    "- Test restores on a schedule. Not \"the job says success\" - actually restore a "
                    "file, a folder, and now and then a whole machine.\n\n"
                    "And don't forget Microsoft 365. Microsoft keeps the service running, but "
                    "protecting the data inside it is largely on you. Email, OneDrive and SharePoint "
                    "need their own backup.\n\n"
                    "Our free Texas SMB IT guide covers this and the rest of the basics - link below."),
            },
            "tool": {
                "link": "https://bvtech.org/tools/downtime-calculator/",
                "teaser": "a free calculator for what one hour of downtime really costs you",
                "body": (
                    "Free tool day.\n\n"
                    "Backups feel like an expense until you put a number on the alternative. So we "
                    "built the BVTech Downtime Cost Calculator.\n\n"
                    "Plug in your own numbers - how many people are affected, their loaded hourly "
                    "cost, revenue per hour, and how much of that revenue stops when systems are down "
                    "- and it itemizes what one hour (or one day) of downtime really costs: labor, "
                    "lost revenue, recovery. Honest math from your numbers, no inflated multipliers.\n\n"
                    "Run it twice: once for \"the server is down for an afternoon\" and once for "
                    "\"we're rebuilding from scratch for three days.\"\n\n"
                    "The gap between those two numbers is what a tested backup is worth to you.\n\n"
                    "Link below."),
            },
            "proof": {
                "link": "https://bvtech.org/resources/BVTech-LLC-2026-2027-Cybersecurity-MSP-Report.pdf",
                "teaser": "the 15-minute restore test you can run yourself",
                "body": (
                    "The 15-minute restore test. Do it this week:\n\n"
                    "1. Pick one file that changed yesterday. Restore it to a different folder. Did "
                    "you get yesterday's version?\n"
                    "2. Pick one folder from last month. Restore it. How long did it take?\n"
                    "3. Check where your backups live. Could a normal user account - or ransomware "
                    "running as that user - delete them? If yes, you need an offsite, immutable copy.\n"
                    "4. Check the alerts. If a backup job fails tonight, who gets told, and do they "
                    "actually read it?\n"
                    "5. Check Microsoft 365. Are email, OneDrive and SharePoint backed up "
                    "separately?\n\n"
                    "If all five pass, you're ahead of most businesses I talk to. If not, now you "
                    "know exactly what to fix.\n\n"
                    "For the bigger picture on what's hitting Texas businesses, our free 2026-2027 "
                    "Cybersecurity & MSP Report is a straight read - link below."),
            },
            "offer": {
                "link": "https://bvtech.org/book/",
                "teaser": "how we run backups for clients - and a free call to check yours",
                "body": (
                    "This week, for free: the backup-that-wasn't story, the 3-2-1 (plus immutable) "
                    "standard, a downtime calculator, a 15-minute restore test and our annual report.\n\n"
                    "Here's what we do for a living.\n\n"
                    "BVTech runs backup and disaster recovery for Texas businesses: local copies for "
                    "fast restores, immutable offsite copies ransomware can't touch, Microsoft 365 "
                    "backup, and - the part most providers skip - scheduled restore testing with the "
                    "results written down. When something goes wrong, you get a person who has done "
                    "this before, not a ticket number.\n\n"
                    "If you want to know whether your backups would actually save you, book a "
                    "15-minute call with a BVTech engineer. We'll ask what you have, tell you what "
                    "we'd check first, and you'll leave with a straight answer either way.\n\n"
                    "Link below."),
            },
        },
    },
    "domain_spoofing": {
        "title": "Someone Can Send Email as You",
        "hook": "the invoice your customer paid - to someone who isn't you",
        "tags": "#EmailSecurity #CyberSecurity #SmallBusiness",
        "days": {
            "story": {
                "link": "https://bvtech.org/academy/glossary/social-engineering/",
                "teaser": "",
                "body": (
                    "Imagine your best customer pays an invoice \"from you.\" Right logo. Right "
                    "amount. New bank details, because \"we switched banks.\"\n\n"
                    "You never sent it.\n\n"
                    "This is business email compromise, and it's one of the most expensive scams "
                    "around. Sometimes the attacker is inside a real mailbox. But often they don't "
                    "need to break into anything - they just send email that claims to be from your "
                    "domain, and nothing stops it.\n\n"
                    "Whether that works depends on three DNS records most owners have never heard of: "
                    "SPF, DKIM and DMARC. Set up properly, they tell the world's mail servers \"if it "
                    "isn't really from us, reject it.\" Missing, or left on \"monitor only,\" they let "
                    "anyone borrow your name.\n\n"
                    "This week: those records in plain English, a free tool that grades your domain "
                    "A-F in seconds, and how to lock down your website while you're at it.\n\n"
                    "Start with the social-engineering basics in our free glossary - link below."),
            },
            "lesson": {
                "link": "https://bvtech.org/guides/cybersecurity-checklist.html",
                "teaser": "SPF, DKIM and DMARC in plain English",
                "body": (
                    "Yesterday: the invoice your customer paid to someone who isn't you. Today: the "
                    "three records that stop it, in plain English.\n\n"
                    "SPF - the guest list. Which servers are allowed to send email for your domain.\n\n"
                    "DKIM - the wax seal. A digital signature on your mail, so the receiving server "
                    "can tell it wasn't altered and really came from you.\n\n"
                    "DMARC - the bouncer's instructions. What to do when a message fails those checks: "
                    "nothing (\"none\"), send it to spam (\"quarantine\") or block it (\"reject\"). It "
                    "also sends you reports, so you can see who's sending as you.\n\n"
                    "The most common problem I see isn't a missing record. It's DMARC sitting on "
                    "\"none\" for years - a bouncer who writes down every fake ID and lets everyone in "
                    "anyway.\n\n"
                    "The goal: SPF and DKIM correct, then DMARC moved step by step to \"reject.\"\n\n"
                    "Our free 42-point checklist covers this alongside the rest of email security - "
                    "link below."),
            },
            "tool": {
                "link": "https://bvtech.org/tools/domain-security-checker/",
                "teaser": "a free tool that grades your domain's email security A-F",
                "body": (
                    "Free tool day.\n\n"
                    "Type your domain into the BVTech Domain Email-Security Checker and get an A-F "
                    "grade on your email defenses in seconds: MX, SPF, DMARC, and how strict each one "
                    "is.\n\n"
                    "What to look for:\n"
                    "- No SPF, or a wide-open one -> anyone can send as you\n"
                    "- No DMARC -> receiving servers have no instructions\n"
                    "- DMARC at \"p=none\" -> you're watching, not protecting\n\n"
                    "Check your own domain first. Then, honestly, check your bank's, your biggest "
                    "vendor's and your biggest customer's. If they can be spoofed, invoices \"from\" "
                    "them can land in your inbox too.\n\n"
                    "Link below."),
            },
            "proof": {
                "link": "https://bvtech.org/tools/security-headers-checker/",
                "teaser": "two more free checks for your website's locks",
                "body": (
                    "While you're checking your domain, check your website too. Two free tools, two "
                    "minutes:\n\n"
                    "The BVTech SSL Certificate Checker shows who issued your certificate, when it "
                    "expires and how many days you have left. An expired certificate puts a scary "
                    "warning in front of every visitor - and it happens to real businesses more than "
                    "you'd think. Put the expiry date on a calendar.\n\n"
                    "The BVTech Security Headers Checker grades your site A-F on the invisible "
                    "seatbelts - HSTS, CSP, X-Frame-Options and more - each explained in plain "
                    "English. They block clickjacking, script injection and downgrade attacks, and "
                    "most sites are missing at least a few.\n\n"
                    "Low grades aren't a crisis. They're a to-do list your web person can usually "
                    "knock out in an afternoon.\n\n"
                    "Headers checker linked below (the SSL checker sits right next to it in our free "
                    "tools)."),
            },
            "offer": {
                "link": "https://bvtech.org/book/",
                "teaser": "how we lock this down for clients - and a free call to check yours",
                "body": (
                    "This week, for free: the spoofed-invoice story, SPF/DKIM/DMARC in plain English, "
                    "a domain grader, an SSL checker and a security-headers checker.\n\n"
                    "Here's what we do for a living.\n\n"
                    "For BVTech clients, email security gets set up and then actually maintained: SPF "
                    "and DKIM configured correctly, DMARC monitored and moved to enforcement without "
                    "breaking legitimate mail, impersonation protection on the inbox, and someone "
                    "watching the reports so a lookalike domain gets caught early. It's the same work "
                    "we do on our own domain - we publish those checks on our Trust Center.\n\n"
                    "If your domain got a C or worse this week, book a 15-minute call with a BVTech "
                    "engineer. We'll tell you exactly what's wrong and what it takes to fix it.\n\n"
                    "Link below."),
            },
        },
    },
    "human_firewall": {
        "title": "Your Team Is the Firewall",
        "hook": "why the best security tool in your office isn't software",
        "tags": "#SecurityAwareness #CyberSecurity #SmallBusiness",
        "days": {
            "story": {
                "link": "https://bvtech.org/academy/",
                "teaser": "",
                "body": (
                    "You can buy the best firewall on the market and still lose to one click.\n\n"
                    "The question I hear most from business owners after an incident: \"We have "
                    "antivirus. We have a firewall. How did this happen?\"\n\n"
                    "It happened because someone on the team got a convincing email on a busy "
                    "afternoon, and nobody had ever shown them what a convincing fake looks like. Not "
                    "because they're careless. Because no one trained them.\n\n"
                    "Most attacks on small businesses don't start by breaking in. They start by asking "
                    "someone nicely: a login page, a document to \"review,\" a call from \"IT.\"\n\n"
                    "The good news: this is the most fixable risk you have. A team that's seen the "
                    "tricks before is remarkably hard to fool.\n\n"
                    "This week: the attacks your team will see this year, free hands-on training "
                    "anyone can do in a browser, and a free 1-100 security score for your business.\n\n"
                    "Our free BVTech Academy has short, self-paced lessons for adults - no account "
                    "needed to start. Link below."),
            },
            "lesson": {
                "link": "https://bvtech.org/cyber-range/scam-museum/",
                "teaser": "the five attacks your team will see this year",
                "body": (
                    "Yesterday: why your team is your firewall. Today: the five attacks they're going "
                    "to see this year.\n\n"
                    "1. The fake login page. \"Your password expires today.\" It looks like Microsoft "
                    "365. It isn't.\n"
                    "2. The document share. \"Invoice attached - click to view.\" The click asks for "
                    "your email password.\n"
                    "3. The fake favor. A message from \"the boss\" asking for gift cards or a quick "
                    "payment.\n"
                    "4. The bank-change request. A vendor's \"new\" account details, right before a "
                    "big payment.\n"
                    "5. The call from \"IT.\" A friendly voice asking you to approve a sign-in prompt "
                    "or install a remote tool.\n\n"
                    "The defense for all five is the same habit: pause, then verify through a channel "
                    "you already trust.\n\n"
                    "Want your team to practice? The free BVTech Scam Museum lets anyone play "
                    "\"Legit or Scam?\" on real, defanged examples. Link below."),
            },
            "tool": {
                "link": "https://bvtech.org/cyber-range/",
                "teaser": "free hands-on cyber training anyone can do in a browser",
                "body": (
                    "Free tool day - and this one is training.\n\n"
                    "The BVTech Cyber Range is free, hands-on cybersecurity practice right in your "
                    "browser: capture-the-flag challenges, password cracking, log analysis and "
                    "malware detection, with verifiable skill badges along the way.\n\n"
                    "Who it's for:\n"
                    "- the employee who's curious how attacks actually work (they make the best early "
                    "warning system)\n"
                    "- the office manager who ends up being \"the IT person\"\n"
                    "- anyone considering a career in cybersecurity\n\n"
                    "For the rest of the team, BVTech Academy's Lightning Labs are short scenarios - "
                    "\"would you trust that sign-in?\" - that take a few minutes and need no account.\n\n"
                    "Ten minutes of practice beats an hour of slides.\n\n"
                    "Link below."),
            },
            "proof": {
                "link": "https://bvtech.org/tools/security-scoreboard/",
                "teaser": "a free 1-100 security score for your business",
                "body": (
                    "Training covers the people. Today, a quick look at the systems.\n\n"
                    "The BVTech SMB Security Scoreboard takes your domain and runs nine real checks in "
                    "about 15 seconds - SPF, DKIM, DMARC, DNSSEC, SSL, MX, Cloudflare edge, exposed "
                    "surface and breach signals - then scores your business from 1 to 100.\n\n"
                    "It's built in-house, needs no signup, and we don't store your employees' emails.\n\n"
                    "Use it as a starting point, not a final grade. A strong score means your "
                    "outward-facing basics are in place. A weak one gives you a short, specific list "
                    "to fix - and it's a fair way to check whether your current IT provider is "
                    "covering the fundamentals.\n\n"
                    "Run your domain and screenshot your score.\n\n"
                    "Link below."),
            },
            "offer": {
                "link": "https://bvtech.org/pricing/",
                "teaser": "what we do for a living - and a free call to start",
                "body": (
                    "This week, for free: why your team is your firewall, the five attacks they'll "
                    "see, the Cyber Range, Academy Lightning Labs, the Scam Museum and a 1-100 "
                    "security score.\n\n"
                    "Here's what we do for a living.\n\n"
                    "BVTech is a managed IT and cybersecurity provider. We've served Texas businesses "
                    "since 2013, and in 2023 we were named SuperOps Solo MSP of the Year. Our plans "
                    "include continuous monitoring, patch management, endpoint protection, a "
                    "U.S.-based help desk and quarterly business reviews - for a flat monthly price "
                    "per user that's published on our website. No \"contact us for a quote\" wall.\n\n"
                    "See what it would cost for your business at the link below. And if you'd rather "
                    "talk it through, book a 15-minute call at bvtech.org/book - an engineer, not a "
                    "salesperson."),
            },
        },
    },
    "breakfix_math": {
        "title": "What Break-Fix Really Costs",
        "hook": "why paying for IT only when it breaks costs more",
        "tags": "#ManagedIT #MSP #SmallBusiness",
        "days": {
            "story": {
                "link": "https://bvtech.org/blog/5-clear-signs-your-sugar-land-business-has-outgrown-break-fix-it.html",
                "teaser": "",
                "body": (
                    "For years, plenty of small businesses have run IT the same way: when something "
                    "breaks, call someone. Pay the bill. Hope it doesn't break again.\n\n"
                    "It feels cheaper. Here's why it usually isn't.\n\n"
                    "Under break-fix, your IT provider makes money when things go wrong. More "
                    "problems, bigger invoice. Nobody is paid to prevent the problem, so nobody does - "
                    "patches slip, backups go unchecked, the \"we should really look at that\" list "
                    "grows.\n\n"
                    "Then one bad week costs more than a year of prevention would have.\n\n"
                    "I've run BVTech since 2013. What changes most when a business moves off "
                    "break-fix usually isn't the bill. It's the hours they get back.\n\n"
                    "This week: the honest math on break-fix vs. managed IT, a free pricing "
                    "calculator with real numbers (no sales call), and a free guide to switching "
                    "providers without downtime.\n\n"
                    "Start with the five signs a business has outgrown break-fix - link below."),
            },
            "lesson": {
                "link": "https://bvtech.org/comparison/",
                "teaser": "the honest math on break-fix vs. managed IT",
                "body": (
                    "Yesterday: why break-fix rewards your provider when things break. Today: the "
                    "honest math.\n\n"
                    "Break-fix looks like this: nothing most months, then an emergency call, then a "
                    "server problem, then a week of \"can you look at this when you get a chance.\" "
                    "Unpredictable - and the expensive part is the downtime, not the invoice.\n\n"
                    "Managed IT looks like this: one flat price per user per month. Monitoring, "
                    "patching, endpoint protection and help desk included, so the provider is paid to "
                    "keep things running - and loses money when they don't.\n\n"
                    "Questions to ask any IT provider, including us:\n"
                    "- What's included, and what's billed extra?\n"
                    "- How fast do you respond, and who actually answers?\n"
                    "- How do you prove the backups work?\n"
                    "- Do I own my accounts, domain and data if I leave?\n\n"
                    "Our side-by-side comparison is free to read - link below."),
            },
            "tool": {
                "link": "https://bvtech.org/tools/msp-pricing-calculator/",
                "teaser": "a free calculator that shows real managed IT pricing - no sales call",
                "body": (
                    "Free tool day.\n\n"
                    "Most IT companies hide their pricing behind a sales call. I think that's "
                    "backwards, so we built the BVTech MSP Pricing Calculator.\n\n"
                    "Answer a few quick questions - how many employees need support and what coverage "
                    "you want - and get an honest monthly ballpark for managed IT and cybersecurity in "
                    "Texas. No email required to see your number.\n\n"
                    "Then compare it with what you spent on IT last year: invoices, emergency calls, "
                    "and the hours your team lost waiting. For a lot of businesses the flat number is "
                    "close to what they already pay - they just get prevention instead of "
                    "firefighting.\n\n"
                    "Link below."),
            },
            "proof": {
                "link": "https://bvtech.org/guides/how-to-switch-it-providers-texas.html",
                "teaser": "a free guide to switching IT providers without downtime",
                "body": (
                    "The biggest reason businesses stay with an IT provider they're unhappy with isn't "
                    "price. It's fear of the switch.\n\n"
                    "\"What if they won't hand over the passwords?\" \"What if email goes down?\" \"Do "
                    "we even own our domain?\"\n\n"
                    "Fair questions. So we wrote the guide: How to Switch IT Providers in Texas "
                    "Without Downtime. It's free, and it walks through:\n"
                    "- getting admin credentials, your domain and Microsoft 365 ownership in your name "
                    "first\n"
                    "- documenting what you have before anyone touches anything\n"
                    "- timing the cutover so your team barely notices\n"
                    "- reading your current contract for notice periods and exit terms\n\n"
                    "Even if you never switch, step one is worth doing this month: make sure your "
                    "business, not your IT provider, owns your domain and admin accounts.\n\n"
                    "Link below."),
            },
            "offer": {
                "link": "https://bvtech.org/pricing/",
                "teaser": "how we work with clients - and a free call to see if it fits",
                "body": (
                    "This week, for free: the break-fix trap, the honest math, a pricing calculator "
                    "and a switching guide.\n\n"
                    "Here's what we do for a living.\n\n"
                    "BVTech has provided managed IT and cybersecurity to Texas businesses since 2013 - "
                    "San Antonio, Houston, Austin, Sugar Land, New Braunfels and the areas around them. "
                    "One flat monthly price per user. Monitoring, patching, endpoint protection, a "
                    "U.S.-based help desk and quarterly business reviews included. Your accounts and "
                    "data stay in your name. And our pricing is published, so you can see it before "
                    "you ever talk to us.\n\n"
                    "If you're curious whether we'd be a fit, book a 15-minute call with a BVTech "
                    "engineer at bvtech.org/book. You'll leave with a straight answer - even if the "
                    "answer is \"you're fine where you are.\"\n\n"
                    "Pricing linked below."),
            },
        },
    },
}


# --------------------------------------------------------------------------- #
# Schedule math
# --------------------------------------------------------------------------- #
def week_monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def week_index(d: date) -> int:
    """0 for the plan's first week; negative before PLAN_START."""
    return (week_monday(d) - PLAN_START).days // 7


def campaign_key_for_week(idx: int) -> str | None:
    if idx < 0:
        return None
    if idx < len(PLAN_ORDER):
        return PLAN_ORDER[idx]
    return ROTATION[(idx - len(PLAN_ORDER)) % len(ROTATION)]


def campaign_cycle(idx: int) -> int:
    """How many earlier weeks already ran this week's campaign (0 = first run,
    so the approved copy posts verbatim)."""
    key = campaign_key_for_week(idx)
    return sum(1 for i in range(max(idx, 0)) if campaign_key_for_week(i) == key)


_DROP_ORDER = ("proof", "tool", "lesson")   # what a short (holiday) week gives up first


def week_schedule(monday: date) -> list[tuple[date, str]]:
    """The (date, role) posts for the week starting `monday`. Weekdays only, no
    holidays. A short week keeps the story's shape — it always OPENS with the
    story and ENDS on the offer — and drops the middle parts in _DROP_ORDER. So
    a holiday Friday moves the pitch to Thursday (never a pitch on Christmas)
    and a holiday Monday still starts the week with Part 1."""
    days = [monday + timedelta(days=i) for i in range(5)]
    days = [d for d in days if d not in HOLIDAYS]
    roles = list(ROLES)
    for r in _DROP_ORDER:
        if len(roles) <= len(days):
            break
        roles.remove(r)
    roles = roles[:len(days)] if len(days) >= 2 else (["offer"] if days else [])
    if days and roles and roles[-1] != "offer":
        roles[-1] = "offer"
    return list(zip(days, roles))


def compose(campaign_key: str, role: str, part: int, total: int,
            next_line: str | None, body: str | None = None) -> str:
    c = CAMPAIGNS[campaign_key]
    parts = [(body or c["days"][role]["body"]).strip()]
    if next_line:
        parts.append(next_line)
    parts.append(f"Part {part} of {total} - {c['title']}")
    parts.append(c["tags"])
    return "\n\n".join(parts)


def post_for(d: date) -> dict | None:
    """Today's story-arc post, or None (before the plan, weekends, holidays)."""
    idx = week_index(d)
    key = campaign_key_for_week(idx)
    if key is None:
        return None
    sched = week_schedule(week_monday(d))
    roles = [r for _, r in sched]
    pos = next((i for i, (dd, _) in enumerate(sched) if dd == d), None)
    if pos is None:
        return None
    role = roles[pos]
    if pos + 1 < len(sched):
        nxt = CAMPAIGNS[key]["days"][roles[pos + 1]]["teaser"]
        next_line = f"Tomorrow: {nxt}." if nxt else None
    else:
        nk = campaign_key_for_week(idx + 1)
        next_line = f"Next week: {CAMPAIGNS[nk]['hook']}." if nk else None
    day = CAMPAIGNS[key]["days"][role]
    return {"date": d.isoformat(), "campaign": key, "title": CAMPAIGNS[key]["title"],
            "role": role, "part": pos + 1, "total": len(sched),
            "cycle": campaign_cycle(idx), "link": day["link"], "next_line": next_line,
            "text": compose(key, role, pos + 1, len(sched), next_line)}


def next_posting_day(d: date) -> date:
    """The next date (after d) that has a story-arc post."""
    x = d + timedelta(days=1)
    for _ in range(21):
        if post_for(x):
            return x
        x += timedelta(days=1)
    return x


def calendar(start: date, days: int = 30) -> list[dict]:
    """Every story-arc post from `start` for `days` days (for the plan/preview)."""
    out = []
    for i in range(days):
        p = post_for(start + timedelta(days=i))
        if p:
            out.append(p)
    return out


_REFRESH_SYSTEM = (
    "You rewrite LinkedIn posts for Jordan Polasek, owner of BVTech LLC - a Texas managed IT and "
    "cybersecurity provider running since 2013. Rewrite the post with fresh wording and a new "
    "opening line. Keep EVERY fact, number, tool name, list item and the overall structure. "
    "First-person, confident, plain English, an established business owner (never a student or "
    "startup voice). No hype, no emojis, no links, no hashtags, under 1,300 characters. Never "
    "mention El Campo. Return only the post text."
)


def freshen(body: str) -> str:
    """AI-reworded body for a repeat run; the approved copy on any failure."""
    try:
        from . import ai
        out = (ai.complete(_REFRESH_SYSTEM, body, max_tokens=600) or "").strip()
    except Exception:  # noqa: BLE001 — AI down / no key: the approved copy is the floor
        return body
    if len(out) < 200 or len(out) > 2200 or "http" in out.lower():
        return body
    return out


def todays_post(d: date) -> dict | None:
    """post_for(d), with the body freshened when this campaign is a repeat."""
    p = post_for(d)
    if not p or not p["cycle"]:
        return p
    body = freshen(CAMPAIGNS[p["campaign"]]["days"][p["role"]]["body"])
    p = dict(p)
    p["text"] = compose(p["campaign"], p["role"], p["part"], p["total"], p["next_line"], body=body)
    return p
