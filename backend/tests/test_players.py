from app.engine.players import impact_scores, key_duel, player_stats
from app.engine.timeline import analyse_chase
from app.models import BallState
from tests.helpers import ball


def _chase() -> list[BallState]:
    deliveries = [
        ball(0, 4, striker="A", bowler="X"),
        ball(0, 0, striker="A", bowler="X"),
        ball(0, 6, striker="A", bowler="X"),
        ball(0, 1, striker="A", bowler="X"),
        ball(0, 0, striker="B", non_striker="A", bowler="X", wides=1),
        ball(0, 0, striker="B", non_striker="A", bowler="X", out="B", kind="caught"),
        ball(0, 2, striker="C", non_striker="A", bowler="X"),
        ball(1, 1, striker="A", non_striker="C", bowler="Y"),
        ball(1, 0, striker="C", non_striker="A", bowler="Y"),
    ]
    states, _ = analyse_chase(deliveries, target=40, team="Chasers", max_balls=24)
    return states


def test_stat_lines() -> None:
    stats = player_stats(_chase())
    assert stats["A"].runs == 12 and stats["A"].balls == 5
    assert stats["A"].stat_line == "12* (5) SR 240"
    assert stats["B"].out and stats["B"].stat_line.startswith("0 (1)")
    assert stats["X"].wickets == 1
    assert stats["X"].stat_line == "1-0-14-1 Econ 14.0"


def test_impact_is_normalised() -> None:
    states = _chase()
    impacts = impact_scores([states], [0.5])
    assert max(impacts.values()) == 100.0
    assert all(0 <= v <= 100 for v in impacts.values())
    assert impacts["X"] > 0 and impacts["A"] > 0


def test_key_duel_uses_this_matchs_head_to_head() -> None:
    states = _chase()
    duel = key_duel(states)
    assert duel is not None
    assert (duel.batter, duel.bowler) == ("C", "Y")
    assert (duel.runs, duel.balls, duel.dismissals) == (0, 1, 0)

    duel_earlier = key_duel(states[:7])
    assert duel_earlier is not None
    assert (duel_earlier.batter, duel_earlier.bowler, duel_earlier.runs, duel_earlier.balls) == (
        "C",
        "X",
        2,
        1,
    )
