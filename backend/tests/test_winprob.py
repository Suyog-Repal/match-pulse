import itertools

import pytest

from app.engine.winprob import chase_win_prob, first_innings_win_prob


def test_bounded_over_a_grid_of_states() -> None:
    for score, wickets, legal in itertools.product(range(0, 200, 15), range(0, 10), range(0, 120, 10)):
        prob = chase_win_prob(170, score, wickets, legal)
        assert 0.0 <= prob <= 1.0


def test_open_chase_is_clamped() -> None:
    for score, wickets, legal in [(0, 0, 0), (168, 0, 119), (0, 9, 119), (100, 2, 60)]:
        assert 0.01 <= chase_win_prob(170, score, wickets, legal) <= 0.99


def test_forced_outcomes() -> None:
    assert chase_win_prob(170, 170, 5, 100) == 1.0
    assert chase_win_prob(170, 180, 9, 119) == 1.0
    assert chase_win_prob(170, 160, 4, 120) == 0.0
    assert chase_win_prob(170, 160, 10, 110) == 0.0


@pytest.mark.parametrize("legal", [12, 60, 100])
def test_losing_wickets_lowers_win_prob(legal: int) -> None:
    probs = [chase_win_prob(170, legal, wickets, legal) for wickets in range(0, 10)]
    assert probs == sorted(probs, reverse=True)
    assert probs[0] > probs[-1]


@pytest.mark.parametrize("legal", [30, 72, 108])
def test_lower_required_rate_raises_win_prob(legal: int) -> None:
    # Same wickets and balls; more runs already scored means a lower required rate.
    probs = [chase_win_prob(170, score, 4, legal) for score in range(40, 165, 5)]
    assert probs == sorted(probs)
    assert probs[-1] > probs[0]


def test_steeper_target_starts_lower() -> None:
    assert chase_win_prob(120, 0, 0, 0) > chase_win_prob(170, 0, 0, 0) > chase_win_prob(210, 0, 0, 0)


def test_first_innings_projection_is_gentle_and_sensible() -> None:
    strong = first_innings_win_prob(120, 1, 84)
    weak = first_innings_win_prob(60, 6, 84)
    assert 0.1 <= weak < strong <= 0.9
