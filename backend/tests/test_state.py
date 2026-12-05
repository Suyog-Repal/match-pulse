from app.engine.state import InningsTracker, overs_label
from tests.helpers import ball


def test_overs_label() -> None:
    assert overs_label(0) == "0.0"
    assert overs_label(1) == "0.1"
    assert overs_label(6) == "0.6"
    assert overs_label(7) == "1.1"
    assert overs_label(120) == "19.6"


def test_extras_and_rates() -> None:
    t = InningsTracker(target=100)
    t.add(ball(0, 4))
    wide = t.add(ball(0, 0, wides=1))
    assert wide.legal_balls == 1 and wide.event == "wd"
    t.add(ball(0, 0, byes=2))
    snap = t.add(ball(0, 1, noballs=1))
    assert snap.score == 4 + 1 + 2 + 2
    assert snap.legal_balls == 2
    assert snap.needed == 91
    assert snap.balls_left == 118
    assert snap.rrr == round(91 / 118 * 6, 2)
    striker = next(b for b in snap.batters if b.on_strike)
    assert striker.balls == 3  # the wide is not a ball faced, the no-ball is
    assert striker.runs == 5
    assert snap.bowler.runs == 4 + 1 + 1 + 1  # byes not charged to the bowler
    assert snap.bowler.overs == "0.2"


def test_wickets_and_bowler_credit() -> None:
    t = InningsTracker()
    t.add(ball(0, 0, out="A", kind="caught"))
    snap = t.add(ball(0, 0, striker="C", out="B", kind="run out"))
    assert snap.wickets == 2
    assert snap.bowler.wickets == 1
    assert snap.event == "W"
    assert next(b for b in snap.batters if b.name == "B").out


def test_boundary_events() -> None:
    t = InningsTracker()
    assert t.add(ball(0, 6)).event == "6"
    assert t.add(ball(0, 4)).event == "4"
    assert t.add(ball(0, 0)).event == "dot"
    assert t.add(ball(0, 2)).event == "2"
    assert t.add(ball(0, 0, byes=4)).event == "4"
