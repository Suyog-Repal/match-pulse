"""Choose the replay matches: a thriller, a medium match, a dull one and a low-profile (associate) match.

Usage (from backend/):  python -m scripts.pick_matches
Reads Cricsheet JSON from data/raw/{t20s,ipl,it20s}/ and writes data/processed/picks.json.
"""

import json
from collections.abc import Callable
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from app.engine.timeline import analyse_chase
from scripts.cricsheet import CricsheetMatch, iter_matches

PICKS_PATH = Path(__file__).resolve().parent.parent / "data" / "processed" / "picks.json"
MIN_YEAR = 2018
BIG_SWING = 0.20
FULL_MEMBERS = frozenset(
    {
        "India",
        "Australia",
        "England",
        "Pakistan",
        "South Africa",
        "New Zealand",
        "Sri Lanka",
        "Bangladesh",
        "West Indies",
        "Ireland",
        "Zimbabwe",
    }
)


@dataclass(frozen=True)
class Candidate:
    match_id: str
    archive: str
    title: str
    date: str
    gender: str
    peak_tension: float
    mean_tension: float
    moments: int
    big_swings: int
    last_over_finish: bool
    margin: str
    teams: tuple[str, str]

    @property
    def margin_value(self) -> int:
        return int(self.margin.split()[0])


@dataclass(frozen=True)
class Pick:
    category: str
    match_id: str
    archive: str
    title: str
    reason: str


def _chase_legal_balls(match: CricsheetMatch) -> int:
    return sum(d.is_legal for d in match.innings[1].deliveries)


def _prefilter(match: CricsheetMatch) -> bool:
    by = match.info["outcome"]["by"]
    return bool(
        by.get("runs", 99) <= 25
        or by.get("wickets", 0) >= 8
        or _chase_legal_balls(match) >= 108
        or match.archive == "it20s"
    )


def _count_big_swings(probs: list[float]) -> int:
    """Non-overlapping 6-ball windows in which win probability moved 20+ points."""
    count, k = 0, 6
    while k < len(probs):
        window = probs[k - 6 : k + 1]
        if max(window) - min(window) >= BIG_SWING:
            count += 1
            k += 6
        else:
            k += 1
    return count


def _analyse(match: CricsheetMatch) -> Candidate:
    chase = match.innings[1]
    assert chase.target_runs is not None
    states, moments = analyse_chase(chase.deliveries, chase.target_runs, chase.team)
    probs = [s.win_prob for s in states]
    by = match.info["outcome"]["by"]
    margin = f"{by['runs']} runs" if "runs" in by else f"{by['wickets']} wickets"
    tensions = [s.tension for s in states]
    return Candidate(
        match_id=match.match_id,
        archive=match.archive,
        title=f"{match.innings[0].team} vs {chase.team}, {match.info.get('event', {}).get('name', 'T20')}",
        date=match.info["dates"][0],
        gender=match.info.get("gender", "male"),
        peak_tension=max(tensions),
        mean_tension=round(sum(tensions) / len(tensions), 1),
        moments=len(moments),
        big_swings=_count_big_swings(probs),
        last_over_finish=_chase_legal_balls(match) >= 115 or by.get("runs", 99) <= 6,
        margin=margin,
        teams=(match.innings[0].team, chase.team),
    )


def _choose(cands: list[Candidate]) -> list[Pick]:
    picks: list[Pick] = []
    used: set[str] = set()

    def take(
        category: str, pool: list[Candidate], key: Callable[[Candidate], tuple[Any, ...]], why: str
    ) -> None:
        pool = [c for c in pool if c.match_id not in used]
        if not pool:
            print(f"  no candidate for {category}")
            return
        best = max(pool, key=key)
        used.add(best.match_id)
        picks.append(Pick(category, best.match_id, best.archive, best.title, why.format(c=best)))

    mainstream = [
        c
        for c in cands
        if c.gender == "male"
        and (c.archive == "ipl" or (c.archive == "t20s" and set(c.teams) <= FULL_MEMBERS))
    ]
    take(
        "thriller",
        [c for c in mainstream if c.last_over_finish and c.big_swings >= 2 and 4 <= c.moments <= 8],
        lambda c: (c.peak_tension, c.big_swings, c.date),
        "decided in the last over ({c.margin}), {c.big_swings} win-probability swings of 20+ points, "
        "{c.moments} moments, peak tension {c.peak_tension}",
    )
    take(
        "medium",
        [
            c
            for c in mainstream
            if c.archive == "ipl"
            and not c.last_over_finish
            and 1 <= c.moments <= 3
            and 60 <= c.peak_tension <= 78
            and (10 <= c.margin_value <= 30 if c.margin.endswith("runs") else 3 <= c.margin_value <= 6)
        ],
        lambda c: (-abs(c.mean_tension - 45), c.date),
        "a contest that rose and settled ({c.margin}): {c.moments} moments, peak tension {c.peak_tension}, "
        "mean {c.mean_tension}",
    )
    take(
        "dull",
        [
            c
            for c in mainstream
            if c.margin.endswith("wickets") and c.margin_value >= 8 and c.moments == 0 and c.archive == "t20s"
        ],
        lambda c: (-c.peak_tension, c.date),
        "one-sided ({c.margin}), no moments, peak tension only {c.peak_tension}: "
        "proof the app says when to skip",
    )
    take(
        "associate",
        [c for c in cands if c.archive == "it20s" and 2 <= c.moments <= 6],
        lambda c: (c.peak_tension, c.date),
        "low-profile match with almost no coverage elsewhere: "
        "{c.moments} moments, peak tension {c.peak_tension}",
    )
    return picks


def main() -> None:
    cands: list[Candidate] = []
    for match in iter_matches():
        if not match.is_clean_t20 or match.info["dates"][0][:4] < str(MIN_YEAR):
            continue
        if _prefilter(match):
            cands.append(_analyse(match))
    print(f"Analysed {len(cands)} candidate chases")
    picks = _choose(cands)
    for p in picks:
        print(f"[{p.category}] {p.match_id} ({p.archive}) {p.title}\n    why: {p.reason}")
    PICKS_PATH.write_text(json.dumps([asdict(p) for p in picks], indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {PICKS_PATH}")


if __name__ == "__main__":
    main()
