import random

from app.engine.tension import (
    TensionSmoother,
    chase_raw_tension,
    first_innings_raw_tension,
    tension_label,
)
from app.engine.timeline import analyse_chase
from tests.helpers import ball


def test_raw_tension_extremes() -> None:
    assert chase_raw_tension(0.5, 0.5, 120) == 100 * (0.5 + 0.15)
    assert chase_raw_tension(0.5, 0.0, 120) == 100.0
    assert chase_raw_tension(0.99, 0.99, 0) < 5


def test_first_innings_band() -> None:
    for wickets in range(11):
        for legal in range(0, 121, 6):
            assert 20 <= first_innings_raw_tension(wickets, legal) <= 40


def test_smoother_stays_in_range_and_smooths() -> None:
    smoother = TensionSmoother()
    assert smoother.update(80) == 80
    value = smoother.update(0)
    assert 0 < value < 80
    for raw in [150, -20, 1000, -1000]:
        assert 0 <= smoother.update(raw) <= 100


def test_labels() -> None:
    assert tension_label(10) == "Quiet, safe to skip"
    assert tension_label(39.9) == "Quiet, safe to skip"
    assert tension_label(40) == "Warming up"
    assert tension_label(69.9) == "Warming up"
    assert tension_label(70) == "Edge of your seat"


def test_random_chases_keep_tension_in_range() -> None:
    rng = random.Random(7)
    for _ in range(30):
        deliveries = []
        wickets = 0
        for n in range(120):
            out = rng.random() < 0.06 and wickets < 9
            wickets += out
            deliveries.append(ball(n // 6, rng.choice([0, 0, 1, 1, 2, 4, 6]), out="A" if out else None))
        states, _ = analyse_chase(deliveries, target=rng.randint(100, 230), team="Chasers")
        assert all(0 <= s.tension <= 100 for s in states)
        assert all(0 <= s.win_prob <= 1 for s in states)
