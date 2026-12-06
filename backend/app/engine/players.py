"""Player impact, figures and the key duel, all derived from analysed BallStates."""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass

from app.engine.state import NON_BOWLER_DISMISSALS, bowler_overs
from app.models import BallState, Dismissal, KeyDuel, PlayerStats


def involved_players(s: BallState) -> set[str]:
    names = {s.bowler.name}
    striker = next((b.name for b in s.batters if b.on_strike), None)
    if striker:
        names.add(striker)
    if s.dismissal:
        names.add(s.dismissal.player_out)
        names.update(s.dismissal.fielders)
    return names


def impact_scores(innings: Iterable[list[BallState]], openings: Iterable[float]) -> dict[str, float]:
    """Sum of |win-probability change| on balls each player was involved in, scaled so the top is 100.

    `openings` gives the win probability before the first ball of each innings.
    """
    totals: dict[str, float] = defaultdict(float)
    for states, opening in zip(innings, openings, strict=True):
        prev_prob = opening
        for s in states:
            delta = abs(s.win_prob - prev_prob)
            for name in involved_players(s):
                totals[name] += delta
            prev_prob = s.win_prob
    top = max(totals.values(), default=0.0)
    if top <= 0:
        return {name: 0.0 for name in totals}
    return {name: round(value / top * 100, 1) for name, value in totals.items()}


def how_out(dismissal: Dismissal, bowler: str) -> str:
    """A dismissal in plain words: "Caught by X off Y", "Bowled by Y", "Run out (X)"."""
    kind, fielder = dismissal.kind, ", ".join(dismissal.fielders)
    if kind == "caught":
        return f"Caught by {fielder} off {bowler}" if fielder else f"Caught off {bowler}"
    if kind == "caught and bowled":
        return f"Caught and bowled by {bowler}"
    if kind == "bowled":
        return f"Bowled by {bowler}"
    if kind == "lbw":
        return f"LBW to {bowler}"
    if kind == "stumped":
        return f"Stumped by {fielder} off {bowler}" if fielder else f"Stumped off {bowler}"
    if kind == "run out":
        return f"Run out ({fielder})" if fielder else "Run out"
    return kind.capitalize()


@dataclass
class _Bowling:
    legal: int = 0
    runs: int = 0
    wickets: int = 0
    maidens: int = 0


def player_stats(states: Iterable[BallState]) -> dict[str, PlayerStats]:
    """Batting and bowling figures as of the last state given."""
    batting: dict[str, PlayerStats] = {}
    dismissed: dict[str, str] = {}
    bowling: dict[str, _Bowling] = defaultdict(_Bowling)
    over_runs: dict[tuple[int, int, str], int] = defaultdict(int)
    over_legal: dict[tuple[int, int, str], int] = defaultdict(int)
    for s in states:
        for b in s.batters:
            batting[b.name] = PlayerStats(
                batted=True, runs=b.runs, balls=b.balls, fours=b.fours, sixes=b.sixes, out=b.out
            )
        if s.dismissal:
            dismissed[s.dismissal.player_out] = how_out(s.dismissal, s.bowler.name)
        prev_runs = bowling[s.bowler.name].runs
        key = (s.innings, s.over_no, s.bowler.name)
        over_runs[key] += s.bowler.runs - prev_runs
        over_legal[key] += s.event not in ("wd", "nb")
        bowling[s.bowler.name] = _Bowling(s.bowler.legal_balls, s.bowler.runs, s.bowler.wickets)
    for name, line in dismissed.items():
        if name in batting:
            batting[name].out = True
            batting[name].how_out = line
    for key, legal in over_legal.items():
        if legal == 6 and over_runs[key] == 0:
            bowling[key[2]].maidens += 1

    names = set(batting) | set(bowling)
    result: dict[str, PlayerStats] = {}
    for name in names:
        stats = batting.get(name, PlayerStats())
        lines: list[str] = []
        if name in batting:
            sr = round(stats.runs / stats.balls * 100) if stats.balls else 0
            lines.append(f"{stats.runs}{'' if stats.out else '*'} ({stats.balls}) SR {sr}")
        bowl = bowling.get(name)
        if bowl and bowl.legal:
            econ = bowl.runs / bowl.legal * 6
            lines.append(
                f"{bowler_overs(bowl.legal)}-{bowl.maidens}-{bowl.runs}-{bowl.wickets} Econ {econ:.1f}"
            )
            stats = stats.model_copy(
                update={
                    "legal_balls_bowled": bowl.legal,
                    "maidens": bowl.maidens,
                    "runs_conceded": bowl.runs,
                    "wickets": bowl.wickets,
                }
            )
        result[name] = stats.model_copy(update={"stat_line": " | ".join(lines)})
    return result


def key_duel(states: list[BallState]) -> KeyDuel | None:
    """Current striker versus current bowler, using this match's head-to-head so far."""
    if not states:
        return None
    last = states[-1]
    striker = next((b.name for b in last.batters if b.on_strike and not b.out), None)
    if striker is None:
        striker = next((b.name for b in last.batters if not b.out), None)
    if striker is None:
        return None
    bowler = last.bowler.name
    runs = balls = dismissals = 0
    prev_runs: dict[str, int] = {}
    for s in states:
        for b in s.batters:
            gained = b.runs - prev_runs.get(b.name, 0)
            if b.on_strike and b.name == striker and s.bowler.name == bowler:
                runs += gained
                balls += s.event != "wd"
            prev_runs[b.name] = b.runs
        if (
            s.dismissal
            and s.dismissal.player_out == striker
            and s.bowler.name == bowler
            and s.dismissal.kind not in NON_BOWLER_DISMISSALS
        ):
            dismissals += 1
    return KeyDuel(
        batter=striker,
        bowler=bowler,
        runs=runs,
        balls=balls,
        dismissals=dismissals,
        insight=duel_insight(striker, bowler, runs, balls, dismissals),
    )


def duel_insight(batter: str, bowler: str, runs: int, balls: int, dismissals: int) -> str:
    if balls == 0:
        return f"First meeting today: {batter} has not faced {bowler} yet."
    if dismissals:
        return f"{bowler} has already dismissed {batter} once today."
    rate = runs / balls * 100
    if rate >= 150:
        return f"{batter} is on top: {runs} off {balls} balls against {bowler}."
    if rate <= 80:
        return f"{bowler} is winning this one: {batter} has {runs} off {balls}."
    return f"Even contest so far: {batter} has {runs} off {balls} against {bowler}."


def player_insight(stats: PlayerStats | None, impact: float, tag: str | None) -> str:
    """One plain line about a player, built only from this match's numbers."""
    if stats is None or (stats.balls == 0 and stats.legal_balls_bowled == 0):
        return "Yet to bat or bowl in this match."
    at_crease = tag in ("On strike", "Non-striker")  # batting right now: their innings is the story
    if stats.legal_balls_bowled >= 6 and not at_crease:
        econ = stats.runs_conceded / stats.legal_balls_bowled * 6
        if stats.wickets >= 3:
            return f"{stats.wickets} wickets so far: the bowler shaping this match."
        if stats.wickets >= 1 and econ <= 7:
            return f"Tight and dangerous: {stats.wickets} for {stats.runs_conceded}, {econ:.1f} an over."
        if econ >= 11:
            return f"Under attack: going at {econ:.1f} an over."
    if stats.balls:
        sr = stats.runs / stats.balls * 100
        if stats.runs >= 50:
            return f"Big innings: {stats.runs} off {stats.balls}."
        if tag == "On strike" and stats.runs >= 20:
            return f"Holding the chase together: {stats.runs} off {stats.balls}."
        if stats.runs >= 25 and sr >= 150:
            return f"Quick runs: {stats.runs} off {stats.balls}."
        if stats.out and stats.balls <= 5 and impact >= 30:
            return "A short stay, but the wicket changed the match."
    # No headline yet: a specific line from the bigger of the two contributions.
    lead = "Shaping this match: " if impact >= 70 else ""
    if stats.legal_balls_bowled >= 6 and stats.legal_balls_bowled >= stats.balls and not at_crease:
        overs = f"{stats.legal_balls_bowled // 6}.{stats.legal_balls_bowled % 6}".removesuffix(".0")
        econ = stats.runs_conceded / stats.legal_balls_bowled * 6
        line = f"{stats.wickets} for {stats.runs_conceded} from {overs} overs, {econ:.1f} an over."
        return lead + line if lead else line
    if stats.out:
        line = f"made {stats.runs} off {stats.balls} before falling."
    elif tag == "On strike":
        line = f"on strike with {stats.runs} off {stats.balls}."
    elif tag == "Non-striker":
        line = f"{stats.runs} off {stats.balls} and still there."
    else:  # not out, but no longer at the crease: their innings is over
        line = f"{stats.runs} not out off {stats.balls}."
    return lead + line if lead else line[0].upper() + line[1:]
