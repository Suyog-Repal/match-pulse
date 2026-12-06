from app.engine.players import how_out, impact_scores, key_duel, player_insight, player_stats
from app.engine.timeline import analyse_chase
from app.models import BallState, Dismissal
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
    assert stats["A"].batted and not stats["A"].out and stats["A"].how_out is None
    assert stats["B"].how_out == "Caught off X"  # the test delivery names no fielder
    assert not stats["X"].batted and stats["X"].maidens == 0


def test_how_out_reads_in_plain_words() -> None:
    assert how_out(Dismissal(player_out="A", kind="caught", fielders=["F"]), "B") == "Caught by F off B"
    assert how_out(Dismissal(player_out="A", kind="lbw"), "B") == "LBW to B"
    assert how_out(Dismissal(player_out="A", kind="stumped", fielders=["K"]), "B") == "Stumped by K off B"
    assert how_out(Dismissal(player_out="A", kind="run out", fielders=["F"]), "B") == "Run out (F)"
    assert how_out(Dismissal(player_out="A", kind="hit wicket"), "B") == "Hit wicket"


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


def test_insights_are_specific_to_the_player() -> None:
    from app.engine.players import player_insight
    from app.models import PlayerStats

    batter = PlayerStats(runs=17, balls=17)
    assert player_insight(batter, 46.0, "On strike") == "On strike with 17 off 17."
    assert (
        player_insight(PlayerStats(runs=24, balls=22, out=True), 20.0, None)
        == "Made 24 off 22 before falling."
    )
    bowler = PlayerStats(legal_balls_bowled=15, runs_conceded=19, wickets=1)
    assert player_insight(bowler, 34.0, "Bowling") == "1 for 19 from 2.3 overs, 7.6 an over."
    # an all-rounder batting right now is described by the innings, not earlier bowling
    allrounder = PlayerStats(runs=32, balls=18, legal_balls_bowled=24, runs_conceded=23, wickets=2)
    assert "32 off 18" in player_insight(allrounder, 76.0, "On strike")


def test_insight_says_not_out_once_the_innings_is_over() -> None:
    stats = player_stats(_chase())["A"]
    assert player_insight(stats, 10, "Non-striker") == "12 off 5 and still there."
    assert player_insight(stats, 10, None) == "12 not out off 5."
