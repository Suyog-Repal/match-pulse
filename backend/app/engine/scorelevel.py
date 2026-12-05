"""Score-level analysis for live matches without ball-by-ball data.

Each poll gives only score, wickets and overs. We keep a short history of snapshots between polls,
so tension can still use the six-ball swing and its moving average, and moments can still fire
(swing, wicket cluster, final over) with the same thresholds as the ball-level detector.
"""

from dataclasses import dataclass, field

from app.engine.moments import (
    CLUSTER_MIN_TENSION,
    CLUSTER_WINDOW,
    COOLDOWN_BALLS,
    FINAL_OVER_MIN_TENSION,
    SWING_MIN,
    SWING_MIN_LEGAL_BALLS,
    SWING_WINDOW,
    DetectedMoment,
    pct,
)
from app.engine.state import overs_label
from app.engine.tension import TensionSmoother, chase_raw_tension, first_innings_raw_tension
from app.engine.winprob import chase_win_prob, first_innings_win_prob
from app.models import MomentKind

MAX_SNAPSHOTS = 60


@dataclass(frozen=True)
class Snapshot:
    innings: int
    legal_balls: int
    score: int
    wickets: int
    win_prob: float
    tension: float


@dataclass
class ScoreHistory:
    snapshots: list[Snapshot] = field(default_factory=list)
    last_moment_balls: int | None = None


def overs_to_balls(overs: float) -> int:
    """46.3 overs -> 279 balls (the decimal part counts balls, not tenths)."""
    whole = int(overs)
    return whole * 6 + round((overs - whole) * 10)


def _ago(history: list[Snapshot], innings: int, legal: int, window: int) -> Snapshot | None:
    """Latest snapshot at least `window` balls back in this innings, else the earliest we have."""
    same = [s for s in history if s.innings == innings and s.legal_balls < legal]
    older = [s for s in same if s.legal_balls <= legal - window]
    return older[-1] if older else (same[0] if same else None)


def analyse_score(
    history: ScoreHistory,
    *,
    innings: int,
    score: int,
    wickets: int,
    legal_balls: int,
    target: int | None,
    team: str,
    max_balls: int = 120,
) -> tuple[Snapshot, DetectedMoment | None]:
    """Add one poll to the history. Returns the new snapshot and a moment if this poll created one."""
    last = history.snapshots[-1] if history.snapshots else None
    if last and (last.innings, last.legal_balls, last.score, last.wickets) == (
        innings,
        legal_balls,
        score,
        wickets,
    ):
        return last, None  # nothing new since the last poll

    if innings == 2 and target is not None:
        win_prob = chase_win_prob(target, score, wickets, legal_balls, max_balls)
        before = _ago(history.snapshots, 2, legal_balls, SWING_WINDOW)
        if before is not None:
            prob_before = before.win_prob
        elif legal_balls == 0:
            prob_before = chase_win_prob(target, 0, 0, 0, max_balls)
        else:
            prob_before = win_prob  # joined mid-chase: no history, so no swing is known yet
        raw = chase_raw_tension(win_prob, prob_before, legal_balls, max_balls)
    else:
        win_prob = first_innings_win_prob(score, wickets, legal_balls, max_balls)
        prob_before = win_prob
        raw = first_innings_raw_tension(wickets, legal_balls, max_balls)

    smoother = TensionSmoother(value=last.tension if last and last.innings == innings else None)
    snap = Snapshot(innings, legal_balls, score, wickets, round(win_prob, 3), smoother.update(raw))
    history.snapshots = [*history.snapshots, snap][-MAX_SNAPSHOTS:]
    moment = _detect(history, snap, prob_before, target, team, max_balls) if innings == 2 and target else None
    if moment is not None:
        history.last_moment_balls = legal_balls
    return snap, moment


def _detect(
    history: ScoreHistory, snap: Snapshot, prob_before: float, target: int, team: str, max_balls: int
) -> DetectedMoment | None:
    needed = target - snap.score
    balls_left = max_balls - snap.legal_balls
    if needed <= 0 or balls_left <= 0 or snap.wickets >= 10:
        return None
    previous = [s for s in history.snapshots[:-1] if s.innings == 2]
    last_over_start = max_balls - 6
    final_over = (
        snap.legal_balls > last_over_start
        and all(s.legal_balls <= last_over_start for s in previous)
        and snap.tension >= FINAL_OVER_MIN_TENSION
    )
    cooling = (
        history.last_moment_balls is not None
        and snap.legal_balls - history.last_moment_balls < COOLDOWN_BALLS
    )
    if cooling and not final_over:
        return None

    kind: MomentKind | None = None
    facts: list[str] = []
    wickets_in_window = window_balls = 0
    if final_over:
        kind = "final-over"
        facts.append("the final over has started")
    cluster_from = _ago(history.snapshots[:-1], 2, snap.legal_balls, CLUSTER_WINDOW)
    if cluster_from and not cooling:
        wickets_in_window = snap.wickets - cluster_from.wickets
        window_balls = snap.legal_balls - cluster_from.legal_balls
        if wickets_in_window >= 2 and window_balls <= CLUSTER_WINDOW and snap.tension >= CLUSTER_MIN_TENSION:
            kind = kind or "wicket-cluster"
            facts.append(f"{wickets_in_window} wickets in {window_balls} balls")
    swing = abs(snap.win_prob - prob_before)
    if not cooling and snap.legal_balls >= SWING_MIN_LEGAL_BALLS and swing >= SWING_MIN:
        kind = kind or "swing"
        direction = "rose" if snap.win_prob > prob_before else "fell"
        facts.append(f"{team} win probability {direction} from {pct(prob_before)} to {pct(snap.win_prob)}")
    if kind is None:
        return None

    over = overs_label(snap.legal_balls)
    facts += [
        f"{team} are {snap.score}/{snap.wickets} after {over} overs, chasing {target}",
        f"{needed} needed off {balls_left} balls",
        f"{team} win probability {pct(snap.win_prob)}",
    ]
    before_snap = _ago(history.snapshots[:-1], 2, snap.legal_balls, SWING_WINDOW)
    return DetectedMoment(
        i=snap.legal_balls,
        over=over,
        kind=kind,
        tension_before=before_snap.tension if before_snap else snap.tension,
        tension_after=snap.tension,
        win_prob_before=round(prob_before, 3),
        win_prob_after=snap.win_prob,
        facts=facts,
        team=team,
        needed=needed,
        balls_left=balls_left,
        wickets_in_window=wickets_in_window,
        window_balls=window_balls,
    )
