"""Find Wikipedia/Wikimedia thumbnails for every player in the processed replays.

Usage (from backend/):  python -m scripts.fetch_photos [--refresh]
Needs WIKIMEDIA_CONTACT (env var or backend/.env): Wikimedia only serves clients whose User-Agent
carries contact details (an email or a URL), see https://w.wiki/4wJS. Without it the script exits
and players keep initials avatars.
Writes data/processed/players.json: {player_id: {name, wiki_title, photo}}. Misses are stored with
photo null (the app shows initials), and are skipped on later runs unless --refresh is given.
Title lookup uses the MediaWiki search API; the thumbnail comes from the REST summary endpoint
https://en.wikipedia.org/api/rest_v1/page/summary/<Title>. A hit must look like a cricketer whose
surname and first initial match the scorecard name.
"""

import json
import sys
import time
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx

from app.config import get_settings

PROCESSED = Path(__file__).resolve().parent.parent / "data" / "processed"
PLAYERS_PATH = PROCESSED / "players.json"
SEARCH_URL = "https://en.wikipedia.org/w/api.php"
SUMMARY_URL = "https://en.wikipedia.org/api/rest_v1/page/summary/{title}"
PAUSE_SECONDS = 0.2


def _name_parts(name: str) -> tuple[str, str]:
    """('D', 'Mitchell') for 'DJ Mitchell'; ('B', 'Azam') for 'Babar Azam'."""
    tokens = name.replace(".", " ").split()
    return tokens[0][0].upper(), tokens[-1]


def _plausible(title: str, name: str) -> bool:
    initial, surname = _name_parts(name)
    words = title.split(" (")[0].split()
    return bool(words) and words[0][0].upper() == initial and surname.lower() in title.lower()


def _lookup(client: httpx.Client, name: str, team: str) -> dict[str, Any]:
    _, surname = _name_parts(name)
    initials_form = name.split()[0].isupper() and len(name.split()) > 1
    query = f"{surname if initials_form else name} cricketer {team}"
    response = client.get(
        SEARCH_URL,
        params={"action": "query", "list": "search", "srsearch": query, "format": "json", "srlimit": 5},
    )
    response.raise_for_status()
    for hit in response.json().get("query", {}).get("search", []):
        title = hit["title"]
        if not _plausible(title, name):
            continue
        time.sleep(PAUSE_SECONDS)
        summary = client.get(SUMMARY_URL.format(title=quote(title.replace(" ", "_"), safe="")))
        if summary.status_code != 200:
            continue
        data = summary.json()
        if "cricket" not in (data.get("description", "") + data.get("extract", "")[:300]).lower():
            continue
        thumb = data.get("thumbnail", {}).get("source")
        return {"name": name, "wiki_title": title, "photo": thumb}
    return {"name": name, "wiki_title": None, "photo": None}


def _roster() -> dict[str, tuple[str, str]]:
    """player_id -> (scorecard name, team full name) across all processed replays."""
    roster: dict[str, tuple[str, str]] = {}
    for path in sorted(PROCESSED.glob("replay-*.json")):
        match = json.loads(path.read_text(encoding="utf-8"))
        team_names = {t["code"]: t["name"] for t in match["teams"]}
        for p in match["players"]:
            roster[p["id"]] = (p["name"], team_names.get(p["team"], ""))
    return roster


def main(argv: list[str]) -> None:
    contact = get_settings().wikimedia_contact.strip()
    if not contact:
        print("WIKIMEDIA_CONTACT is not set; skipping photos (the app shows initials avatars).")
        print("Set it to an email or URL Wikimedia can reach you at, then rerun.")
        return
    headers = {"User-Agent": f"MatchPulse/0.1 (offline data build script; {contact})"}
    refresh = "--refresh" in argv
    known: dict[str, Any] = {}
    if PLAYERS_PATH.exists() and not refresh:
        known = json.loads(PLAYERS_PATH.read_text(encoding="utf-8"))
    roster = _roster()
    hits = misses = 0
    with httpx.Client(headers=headers, timeout=15, follow_redirects=True) as client:
        for player_id, (name, team) in roster.items():
            if player_id not in known:
                try:
                    known[player_id] = _lookup(client, name, team)
                except httpx.HTTPError as exc:
                    print(f"  ! {name}: {exc.__class__.__name__}, will retry next run")
                    continue
                time.sleep(PAUSE_SECONDS)
            found = known[player_id]["photo"] is not None
            hits += found
            misses += not found
            print(f"  {'photo' if found else 'none '}  {name} ({team}) -> {known[player_id]['wiki_title']}")
    known = {pid: known[pid] for pid in sorted(known) if pid in roster}
    PLAYERS_PATH.write_text(json.dumps(known, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{hits} photos, {misses} without (initials avatar). Wrote {PLAYERS_PATH.name}")


if __name__ == "__main__":
    main(sys.argv[1:])
