"""Tension score (0 to 100): how thrilling the match is right now.

Chase:
    closeness = 1 - |win_prob - 0.5| * 2
    swing     = min(1, |win_prob - win_prob_6_balls_ago| / 0.25)
    lateness  = min(1, balls_played / 120)
    raw       = 100 * (0.50 * closeness + 0.35 * swing + 0.15 * lateness)
First innings: a low band (20 to 40) that rises with wickets and lateness; the chase drives the drama.
Both are smoothed with an exponential moving average (alpha 0.35).
"""

from dataclasses import dataclass

EMA_ALPHA = 0.35
SWING_WINDOW = 6
SWING_FULL_SCALE = 0.25


def chase_raw_tension(
    win_prob: float, win_prob_window_ago: float, legal_balls: int, max_balls: int = 120
) -> float:
    closeness = 1 - abs(win_prob - 0.5) * 2
    swing = min(1.0, abs(win_prob - win_prob_window_ago) / SWING_FULL_SCALE)
    lateness = min(1.0, legal_balls / max_balls)
    return 100 * (0.50 * closeness + 0.35 * swing + 0.15 * lateness)


def first_innings_raw_tension(wickets: int, legal_balls: int, max_balls: int = 120) -> float:
    lateness = min(1.0, legal_balls / max_balls)
    return 20 + 20 * min(1.0, 0.5 * lateness + 0.08 * wickets)


def tension_label(tension: float) -> str:
    if tension >= 70:
        return "Edge of your seat"
    if tension >= 40:
        return "Warming up"
    return "Quiet, safe to skip"


@dataclass
class TensionSmoother:
    """Exponential moving average of raw tension, clamped to 0..100."""

    value: float | None = None

    def update(self, raw: float) -> float:
        self.value = raw if self.value is None else EMA_ALPHA * raw + (1 - EMA_ALPHA) * self.value
        return round(min(100.0, max(0.0, self.value)), 1)
