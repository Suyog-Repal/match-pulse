"""Build the processed replay files the API serves.

Usage (from backend/):
    python -m scripts.build_match              # every match in data/processed/picks.json
    python -m scripts.build_match 1512767 ...  # specific Cricsheet ids
    python -m scripts.build_match --no-llm     # template alerts only (no Groq calls)
Alerts are written by the LLM when GROQ_API_KEY is set (checked by the guard), templates otherwise.
Writes data/processed/replay-<id>.json and data/processed/index.json, then prints a sanity summary.
"""

import asyncio
import json
import sys
from pathlib import Path
from typing import Any

from app.config import get_settings
from app.engine.moments import DetectedMoment
from app.engine.players import impact_scores, player_stats
from app.engine.state import completed_overs
from app.engine.timeline import analyse_match
from app.engine.winprob import chase_win_prob, first_innings_win_prob
from app.llm.alerts import write_alert
from app.llm.client import get_llm
from app.llm.fallback import moment_alert
from app.models import BallState, Moment, MomentAlert, TextSource
from app.teams import team_for
from scripts.cricsheet import CricsheetMatch, find_match

PROCESSED = Path(__file__).resolve().parent.parent / "data" / "processed"
PICKS_PATH = PROCESSED / "picks.json"
INDEX_PATH = PROCESSED / "index.json"


def _role(name: str, states: list[BallState], keepers: set[str]) -> str:
    if name in keepers:
        return "Wicketkeeper"
    batted = any(b.name == name for s in states for b in s.batters)
    bowled = sum(1 for s in states if s.bowler.name == name and s.event not in ("wd", "nb"))
    if bowled >= 12 and batted:
        return "All-rounder"
    if bowled:
        return "Bowler"
    return "Batter"


def _players(match: CricsheetMatch, states: list[BallState]) -> list[dict[str, Any]]:
    keepers = {
        f for s in states if s.dismissal and s.dismissal.kind == "stumped" for f in s.dismissal.fielders
    }
    registry: dict[str, str] = match.info.get("registry", {}).get("people", {})
    impacts = impact_scores(
        [
            [s for s in states if s.innings == 1],
            [s for s in states if s.innings == 2],
        ],
        [first_innings_win_prob(0, 0, 0), chase_win_prob(match.innings[1].target_runs or 1, 0, 0, 0)],
    )
    players = []
    for team_name, names in match.info["players"].items():
        colour = team_for(team_name).color
        for name in names:
            players.append(
                {
                    "id": registry.get(name, name),
                    "name": name,
                    "team": team_for(team_name).code,
                    "role": _role(name, states, keepers),
                    "color": colour,
                    "impact": impacts.get(name, 0.0),
                }
            )
    return players


def _innings_summary(team: str, states: list[BallState]) -> dict[str, Any]:
    last = states[-1]
    stats = player_stats(states)
    batters = sorted(
        ((n, st) for n, st in stats.items() if any(b.name == n for s in states for b in s.batters)),
        key=lambda item: (-item[1].runs, item[1].balls),
    )[:3]
    bowlers = sorted(
        ((n, st) for n, st in stats.items() if st.legal_balls_bowled),
        key=lambda item: (-item[1].wickets, item[1].runs_conceded),
    )[:2]
    return {
        "team": team_for(team).code,
        "score": last.score,
        "wickets": last.wickets,
        "overs": completed_overs(last.over),
        "top_batters": [{"name": n, "line": st.stat_line.split(" | ")[0]} for n, st in batters],
        "top_bowlers": [{"name": n, "line": st.stat_line.split(" | ")[-1]} for n, st in bowlers],
    }


def _result(match: CricsheetMatch) -> str:
    outcome = match.info["outcome"]
    by = outcome["by"]
    margin = f"{by['runs']} runs" if "runs" in by else f"{by['wickets']} wickets"
    return f"{team_for(outcome['winner']).name} won by {margin}"


async def _alerts(moments: list[DetectedMoment], use_llm: bool) -> list[tuple[MomentAlert, TextSource]]:
    """LLM-written alerts when GROQ_API_KEY is set, templates otherwise (or on any failure)."""
    if not (use_llm and get_settings().llm_enabled):
        return [(moment_alert(m), "template") for m in moments]
    llm = get_llm()
    return [await write_alert(llm, m) for m in moments]  # one at a time: free-tier token limits


def build(cricsheet_id: str, category: str, reason: str, use_llm: bool = True) -> dict[str, Any]:
    match = find_match(cricsheet_id)
    if not match.is_clean_t20:
        raise ValueError(f"{cricsheet_id} is not a clean 20-over chase with a result")
    first, chase = match.innings
    assert chase.target_runs is not None
    analysis = analyse_match(first.deliveries, chase.deliveries, chase.target_runs, chase.team)
    all_states = analysis.first_innings + analysis.chase
    alerts = asyncio.run(_alerts(analysis.moments, use_llm))
    moments = [
        Moment(
            i=m.i,
            over=m.over,
            kind=m.kind,
            tension_before=m.tension_before,
            tension_after=m.tension_after,
            win_prob_before=m.win_prob_before,
            win_prob_after=m.win_prob_after,
            facts=m.facts,
            alert=alert,
            alert_source=source,
        )
        for m, (alert, source) in zip(analysis.moments, alerts, strict=True)
    ]
    info = match.info
    event = info.get("event", {})
    return {
        "id": f"replay-{cricsheet_id}",
        "source": "cricsheet",
        "category": category,
        "picked_because": reason,
        "tournament": event.get("name", "T20 match"),
        "match_number": event.get("match_number"),
        "season": str(info.get("season", "")),
        "date": info["dates"][0],
        "gender": info.get("gender", "male"),
        "format": "T20",
        "venue": info.get("venue"),
        "city": info.get("city"),
        "toss": {"winner": team_for(info["toss"]["winner"]).code, "decision": info["toss"]["decision"]},
        "teams": [team_for(first.team).model_dump(), team_for(chase.team).model_dump()],
        "batting_first": team_for(first.team).code,
        "chasing": team_for(chase.team).code,
        "target": chase.target_runs,
        "result": _result(match),
        "first_innings": _innings_summary(first.team, analysis.first_innings),
        "first_innings_balls": [s.model_dump(exclude_none=True) for s in analysis.first_innings],
        "timeline": [s.model_dump(exclude_none=True) for s in analysis.chase],
        "moments": [m.model_dump() for m in moments],
        "players": _players(match, all_states),
    }


def _biggest_swings(timeline: list[dict[str, Any]], top: int = 3) -> list[str]:
    swings: list[tuple[float, str]] = []
    for k in range(6, len(timeline)):
        a, b = timeline[k - 6], timeline[k]
        swings.append((b["win_prob"] - a["win_prob"], f"{a['over']} to {b['over']}"))
    swings.sort(key=lambda x: -abs(x[0]))
    chosen: list[tuple[float, str]] = []
    for delta, label in swings:
        start = float(label.split()[0])
        if all(abs(start - float(c[1].split()[0])) >= 1.0 for c in chosen):
            chosen.append((delta, label))
        if len(chosen) == top:
            break
    return [f"{'+' if d > 0 else ''}{round(d * 100)} pts ({label})" for d, label in chosen]


def _print_summary(data: dict[str, Any]) -> None:
    timeline = data["timeline"]
    peak = max(timeline, key=lambda s: s["tension"])
    print(f"\n{data['id']} [{data['category']}] {data['teams'][0]['name']} vs {data['teams'][1]['name']}")
    print(f"  {data['result']} | target {data['target']}")
    print(f"  peak tension {peak['tension']} at over {peak['over']} | moments {len(data['moments'])}")
    print(f"  biggest swings: {', '.join(_biggest_swings(timeline))}")
    for m in data["moments"]:
        print(f"    {m['over']:>5} {m['kind']:<15} [{m['alert_source']}] {m['alert']['en']}")


def main(argv: list[str]) -> None:
    use_llm = "--no-llm" not in argv
    argv = [a for a in argv if a != "--no-llm"]
    if argv:
        targets = [(cid, "custom", "chosen on the command line") for cid in argv]
    else:
        picks = json.loads(PICKS_PATH.read_text(encoding="utf-8"))
        targets = [(p["match_id"], p["category"], p["reason"]) for p in picks]
    index: list[dict[str, str]] = []
    for cricsheet_id, category, reason in targets:
        data = build(cricsheet_id, category, reason, use_llm)
        (PROCESSED / f"{data['id']}.json").write_text(
            json.dumps(data, separators=(",", ":")), encoding="utf-8"
        )
        index.append({"id": data["id"], "category": category})
        _print_summary(data)
    if not argv:  # a full rebuild from picks.json drops replays that are no longer picked
        keep = {f"{entry['id']}.json" for entry in index}
        for stale in PROCESSED.glob("replay-*.json"):
            if stale.name not in keep:
                stale.unlink()
                print(f"Removed stale {stale.name}")
    INDEX_PATH.write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
    print(f"\nWrote {len(index)} matches and {INDEX_PATH.name}")


if __name__ == "__main__":
    main(sys.argv[1:])
