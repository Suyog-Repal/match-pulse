"""Turns raw deliveries into analysed BallStates (win probability, tension) and moments."""

from dataclasses import dataclass

from app.engine.moments import DetectedMoment, MomentDetector
from app.engine.state import InningsTracker
from app.engine.tension import (
    SWING_WINDOW,
    TensionSmoother,
    chase_raw_tension,
    first_innings_raw_tension,
)
from app.engine.winprob import chase_win_prob, first_innings_win_prob
from app.models import BallState, Delivery


@dataclass(frozen=True)
class MatchAnalysis:
    first_innings: list[BallState]
    chase: list[BallState]
    moments: list[DetectedMoment]


def analyse_first_innings(deliveries: list[Delivery], max_balls: int = 120) -> list[BallState]:
    tracker = InningsTracker(max_balls=max_balls)
    smoother = TensionSmoother()
    states: list[BallState] = []
    for i, d in enumerate(deliveries):
        snap = tracker.add(d)
        win_prob = first_innings_win_prob(snap.score, snap.wickets, snap.legal_balls, max_balls)
        tension = smoother.update(first_innings_raw_tension(snap.wickets, snap.legal_balls, max_balls))
        states.append(
            BallState(
                i=i,
                innings=1,
                over=snap.over,
                over_no=snap.over_no,
                score=snap.score,
                wickets=snap.wickets,
                balls_left=snap.balls_left,
                crr=snap.crr,
                batters=snap.batters,
                bowler=snap.bowler,
                event=snap.event,
                runs=d.total,
                dismissal=d.dismissal,
                win_prob=round(win_prob, 3),
                tension=tension,
            )
        )
    return states


def analyse_chase(
    deliveries: list[Delivery], target: int, team: str, max_balls: int = 120, start_i: int = 0
) -> tuple[list[BallState], list[DetectedMoment]]:
    tracker = InningsTracker(max_balls=max_balls, target=target)
    smoother = TensionSmoother()
    detector = MomentDetector(team=team, max_balls=max_balls)
    opening_prob = chase_win_prob(target, 0, 0, 0, max_balls)
    states: list[BallState] = []
    moments: list[DetectedMoment] = []
    for n, d in enumerate(deliveries):
        snap = tracker.add(d)
        win_prob = chase_win_prob(target, snap.score, snap.wickets, snap.legal_balls, max_balls)
        prob_window_ago = states[n - SWING_WINDOW].win_prob if n >= SWING_WINDOW else opening_prob
        raw = chase_raw_tension(win_prob, prob_window_ago, snap.legal_balls, max_balls)
        state = BallState(
            i=start_i + n,
            innings=2,
            over=snap.over,
            over_no=snap.over_no,
            score=snap.score,
            wickets=snap.wickets,
            balls_left=snap.balls_left,
            needed=snap.needed,
            target=target,
            rrr=snap.rrr,
            crr=snap.crr,
            batters=snap.batters,
            bowler=snap.bowler,
            event=snap.event,
            runs=d.total,
            dismissal=d.dismissal,
            win_prob=round(win_prob, 3),
            tension=smoother.update(raw),
        )
        states.append(state)
        moment = detector.push(state)
        if moment is not None:
            moments.append(moment)
    return states, moments


def analyse_match(
    first: list[Delivery], chase: list[Delivery], target: int, chasing_team: str, max_balls: int = 120
) -> MatchAnalysis:
    first_states = analyse_first_innings(first, max_balls)
    chase_states, moments = analyse_chase(chase, target, chasing_team, max_balls, start_i=len(first_states))
    return MatchAnalysis(first_states, chase_states, moments)
