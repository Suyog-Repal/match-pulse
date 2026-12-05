"""Plain-language status lines built from numbers (no LLM)."""

from app.engine.tension import tension_label
from app.models import BallState


def chase_status_line(team: str, needed: int, balls_left: int, wickets: int) -> str:
    if needed <= 0:
        return f"{team} have done it"
    if wickets >= 10 or balls_left == 0:
        return f"{team} fall short"
    if balls_left <= 6:
        return f"Last over: {needed} needed off {balls_left}"
    return f"Need {needed} off {balls_left}"


def first_innings_status_line(team: str, score: int, wickets: int, overs: str, tension: float) -> str:
    if tension >= 40:
        return f"{team} {score}/{wickets} ({overs}), wickets tumbling"
    return f"{team} {score}/{wickets} after {overs} overs"


def ball_status_line(state: BallState, batting_code: str) -> str:
    if state.innings == 2 and state.needed is not None:
        return chase_status_line(batting_code, state.needed, state.balls_left, state.wickets)
    return first_innings_status_line(batting_code, state.score, state.wickets, state.over, state.tension)


def replay_teaser(peak_tension: float, peak_over: str, moments: int) -> str:
    """Spoiler-free line for a replay card."""
    if moments == 0:
        return "Quiet one. Safe to skip"
    if peak_tension >= 70:
        return f"Peaks at {round(peak_tension)} in over {peak_over.split('.')[0]}. {moments} big moments"
    return f"{tension_label(peak_tension)}: {moments} moment{'s' if moments > 1 else ''} to catch"
