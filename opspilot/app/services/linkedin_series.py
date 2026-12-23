"""Reviewed five-day editions. Only an A/B choice can cross the AI boundary."""
from datetime import date, timedelta
from functools import lru_cache
import json
from pathlib import Path
import re

FIRST = date(2026, 12, 23)
MONDAY = date(2026, 12, 28)
BASE = "https://portal.bvtech.org/guides"
ROLES = ("check", "plan", "script", "log", "compare")
STORE = "profile_editor"
DEFAULT = "AAAAA"


@lru_cache(maxsize=1)
def library():
    # Append-only stable slugs keep links printed in earlier posts alive.
    data = json.loads(Path(__file__).with_name("linkedin_series.json").read_text("utf-8"))
    return {w["slug"]: w for w in data}


def series(day):
    keys = tuple(library())
    if day < MONDAY:
        return keys[0]
    n = (day - MONDAY).days // 7
    # The opening holiday week is a one-off.
    return keys[1 + n % (len(keys) - 1)]


def brief(day):
    week = library()[series(day)]
    return week["theme"] + ". " + " / ".join(d[0] for d in week["days"])


def _week_id(day):
    return (day - timedelta(days=day.weekday())).isoformat()


def _pick(week):
    """One bounded call to the configured Groq endpoint. No paid fallback, no customer data."""
    from . import ai
    provider = next((p for p in ai._providers()
                     if p["base"] == "https://api.groq.com/openai/v1" and p.get("model")), None)
    if not provider:
        return DEFAULT, "editorial"
    prompt = ("You edit a Monday-Friday LinkedIn series by Jordan of BVTech for busy Texas "
              "small-business owners. For each day pick the opening A or B that sounds more like "
              "a person, names a specific problem and leads naturally into the body. Read all five "
              "together. Vary sentence shapes, prefer concrete details, avoid a run of questions, "
              "and keep Friday useful even if a reader missed Monday. Reply with exactly five "
              "capital A/B letters in order, without spaces, punctuation or explanation.")
    material = {"theme": week["theme"], "days": [
        {"A": row[1], "B": row[2], "body": row[3]} for row in week["days"]]}
    response = ai._free_post(provider["model"], prompt, json.dumps(material, ensure_ascii=False),
                             16, provider, timeout=9)
    pick = response["choices"][0]["message"]["content"].strip()
    return (pick, "groq") if re.fullmatch("[AB]{5}", pick) else (DEFAULT, "editorial")


def _vary(week, picks):
    """Prefer a specific statement over a third consecutive question or repeated lead-in."""
    result, recent = [], []
    for row, pick in zip(week["days"], picks):
        def penalty(option):
            line = row[1 if option == "A" else 2]
            return (int("?" in line and len(recent) == 2 and all("?" in x for x in recent)) * 3
                    + sum(line.lower().split()[:2] == x.lower().split()[:2] for x in recent))
        choice = min([pick, "B" if pick == "A" else "A"], key=penalty)
        result.append(choice)
        recent = (recent + [row[1 if choice == "A" else 2]])[-2:]
    return "".join(result)


def selection(db, day, *, prepare=False):
    """Persist only the week's five choices, once. Reads/previews never call a model."""
    from . import secure_config
    week = library()[series(day)]
    if db is None:
        return _vary(week, DEFAULT), "preview"
    entry = secure_config.get_platform(db, STORE)
    raw = (entry.config if entry else None) or {}
    key = _week_id(day)
    if raw.get("week") == key and re.fullmatch("[AB]{5}", str(raw.get("picks", ""))):
        return raw["picks"], raw.get("source", "editorial")
    if not prepare:
        return _vary(week, DEFAULT), "preview"
    try:
        picks, source = _pick(week)
    except Exception:
        picks, source = DEFAULT, "editorial"
    picks = _vary(week, picks)
    secure_config.upsert_platform(db, STORE, "LinkedIn weekly editor", "Publishing",
                                  {"week": key, "picks": picks, "source": source})
    return picks, source


def card(slug, step):
    week = library()[slug]
    if not 1 <= step <= 5:
        raise KeyError(step)
    title, a, b, body, *rest = week["days"][step - 1]
    rows = [tuple(r.split("|")) for r in rest[:3]]
    kind = week["kinds"][step - 1]
    return {"theme": week["theme"], "step": step, "title": title, "rows": rows, "kind": kind}


@lru_cache(maxsize=12)
def picture(slug, step):
    from .linkedin_graphic import render_card
    return render_card(**card(slug, step))


def edition(day, picks=DEFAULT):
    if day < FIRST or day.weekday() >= 5:
        return None
    slug = series(day)
    index = day.weekday()
    step = index + 1
    spec = card(slug, step)
    title, a, b, body, *rest = library()[slug]["days"][index]
    hook = b if picks[index] == "B" else a
    text = f"{hook}\n\n{body}"
    if (not 22 <= len(text.split()) <= 76 or len(text) > 530
            or re.search(r"https?://|www\.|#|\[insert|as an ai|game.chang|unlock the power|"
                         r"^in today.s|agree\?|comment below|guaranteed|dm me|<[^>]+>", text, re.I)):
        raise ValueError("LinkedIn copy needs editorial review")
    link = f"{BASE}/{slug}/{step}"
    description = ". ".join([spec["theme"], title] + [f"{k} — {v}" for k, v in spec["rows"]])
    return {"text": text, "title": title, "link": link, "image_url": link + ".png",
            "role": spec["kind"], "campaign": spec["theme"], "part": step,
            "description": description, "slug": slug}


def media(text, url, image):
    """Never download a queue URL. Recreate and verify its locally reviewed worksheet."""
    if not url or image != url + ".png":
        raise ValueError("Missing or mismatched worksheet")
    match = re.fullmatch(re.escape(BASE) + r"/([a-z0-9-]+)/([1-5])", url)
    if not match:
        raise ValueError("Unrecognized worksheet")
    slug, step = match[1], int(match[2])
    week = library()[slug]
    title, a, b, body, *_ = week["days"][step - 1]
    if text not in (a + "\n\n" + body, b + "\n\n" + body):
        raise ValueError("Copy and graphic do not match")
    spec = card(slug, step)
    description = ". ".join([spec["theme"], title] + [f"{k} — {v}" for k, v in spec["rows"]])
    return {"image_bytes": picture(slug, step), "description": description}
