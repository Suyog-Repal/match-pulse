from app.engine.moments import COOLDOWN_BALLS, MomentDetector
from app.engine.timeline import analyse_chase
from app.models import BallEvent, BallState, BatterLine, BowlerLine, Delivery
from tests.helpers import ball


def _state(
    i: int,
    win_prob: float,
    *,
    over_no: int | None = None,
    tension: float = 75.0,
    event: BallEvent = "dot",
    runs: int = 0,
    legal: int | None = None,
) -> BallState:
    legal = i + 1 if legal is None else legal
    over_no = (legal - 1) // 6 if over_no is None else over_no
    return BallState(
        i=i,
        innings=2,
        over=f"{(legal - 1) // 6}.{(legal - 1) % 6 + 1}",
        over_no=over_no,
        score=0,
        wickets=0,
        balls_left=120 - legal,
        needed=50,
        target=160,
        rrr=8.0,
        crr=8.0,
        batters=[BatterLine(name="A", on_strike=True), BatterLine(name="B")],
        bowler=BowlerLine(name="X"),
        event=event,
        runs=runs,
        win_prob=win_prob,
        tension=tension,
    )


def test_cooldown_between_moments() -> None:
    detector = MomentDetector(team="Chasers")
    fired: list[int] = []
    for i in range(12, 100):
        prob = 0.2 if i % 2 else 0.8  # a 60-point swing on every ball
        if detector.push(_state(i, prob)) is not None:
            fired.append(i)
    assert len(fired) > 3
    assert all(b - a >= COOLDOWN_BALLS for a, b in zip(fired, fired[1:], strict=False))


def test_swing_facts_and_direction() -> None:
    detector = MomentDetector(team="Chasers")
    for i in range(20):
        detector.push(_state(i, 0.5))
    moment = detector.push(_state(20, 0.75))
    assert moment is not None and moment.kind == "swing"
    assert "Chasers win probability rose from 50% to 75%" in moment.facts


def test_no_swing_alerts_in_first_two_overs() -> None:
    detector = MomentDetector(team="Chasers")
    assert all(detector.push(_state(i, 0.2 if i % 2 else 0.8)) is None for i in range(11))


def test_wicket_cluster_needs_tension() -> None:
    calm, tense = MomentDetector(team="C"), MomentDetector(team="C")
    for i in range(30):
        calm.push(_state(i, 0.5, tension=40))
        tense.push(_state(i, 0.5, tension=75))
    calm.push(_state(30, 0.5, tension=40, event="W"))
    tense.push(_state(30, 0.5, tension=75, event="W"))
    assert calm.push(_state(31, 0.5, tension=40, event="W")) is None
    moment = tense.push(_state(31, 0.5, tension=75, event="W"))
    assert moment is not None and moment.kind == "wicket-cluster"
    assert "2 wickets in 2 balls" in moment.facts


def test_big_over_fires_and_quiet_final_over_does_not() -> None:
    # A hopeless chase: the big over barely moves win probability, and tension stays low.
    deliveries: list[Delivery] = [ball(n // 6, 1) for n in range(108)]
    deliveries += [ball(18, 6), ball(18, 4), ball(18, 6), ball(18, 1), ball(18, 0), ball(18, 1)]
    deliveries += [ball(19, 1)]
    _, moments = analyse_chase(deliveries, target=240, team="Chasers")
    assert [m.kind for m in moments] == ["big-over"]
    assert moments[0].over_runs == 18 and moments[0].over == "18.6"


def test_final_over_may_break_cooldown_but_nothing_else_does() -> None:
    detector = MomentDetector(team="C")
    for i in range(113):
        detector.push(_state(i, 0.5))
    assert detector.push(_state(113, 0.8)) is not None  # swing at 18.6
    moment = detector.push(_state(114, 0.8, over_no=19, legal=115))
    assert moment is not None and moment.kind == "final-over"
    assert detector.push(_state(115, 0.2, over_no=19, legal=116)) is None
