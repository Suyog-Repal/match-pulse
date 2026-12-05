"""Win probability from score state alone (no per-ball history needed).

Chase model, chasing side's probability:
    pressure = rrr - crr_eff
    z = b0 + b_pressure * pressure + b_wickets * (wickets_left - 5)
          + b_steep * max(0, rrr - 12) + b_time * (balls_left - 60)
    win_prob = 1 / (1 + exp(-z)), clamped to [0.01, 0.99]

crr_eff shrinks the current run rate toward a par T20 scoring rate (PAR_CHASE_RATE) using
CRR_PRIOR_BALLS phantom balls, so one early boundary does not swing the curve wildly and a steep
target already shows as pressure before the first ball.
The coefficients were fitted by scripts/calibrate_winprob.py (logistic regression on Cricsheet
second-innings states) starting from the hand-set values in the product brief; see that script.
"""

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class ChaseCoefficients:
    b0: float
    b_pressure: float
    b_wickets: float
    b_steep: float
    b_time: float


# The brief's hand-set starting point, kept for reference and for the calibration script.
BRIEF_COEFFICIENTS = ChaseCoefficients(0.4, -0.35, 0.45, -0.2, 0.015)
# Fitted on 712,085 legal-ball chase states from 6,859 clean T20 matches (T20Is, IPL, associate
# T20Is; every fifth match held out). Held-out Brier score 0.118, every 10% probability bucket
# within 0.03 of the observed win rate. The positive b_steep softens the linear penalty at very
# high required rates, where the pressure term alone already overshoots.
COEFFICIENTS = ChaseCoefficients(
    b0=-0.3723, b_pressure=-0.6819, b_wickets=0.4237, b_steep=0.3725, b_time=-0.0368
)
CRR_PRIOR_BALLS = 36  # 18 fitted marginally better but made powerplay curves ~25% jumpier
PAR_CHASE_RATE = 8.0
MAX_RRR = 36.0  # a six off every ball; caps the features for hopeless states
MIN_PROB, MAX_PROB = 0.01, 0.99

# First-innings projection (batting side's probability) against a par score.
FIRST_INNINGS_PAR = 160
FIRST_INNINGS_SPREAD = 22.0
PAR_RATE = FIRST_INNINGS_PAR / 20


def _sigmoid(z: float) -> float:
    if z < -40:
        return 0.0
    return 1.0 / (1.0 + math.exp(-z))


def effective_crr(score: int, legal_balls: int, prior_rate: float) -> float:
    return (score + CRR_PRIOR_BALLS * prior_rate / 6) / (legal_balls + CRR_PRIOR_BALLS) * 6


def chase_features(
    target: int, score: int, wickets: int, legal_balls: int, max_balls: int = 120
) -> tuple[float, float, float, float]:
    """(pressure, wickets_left - 5, steepness, balls_left - 60). Only valid while the chase is open."""
    balls_left = max_balls - legal_balls
    needed = target - score
    rrr = min(MAX_RRR, needed / balls_left * 6)
    pressure = rrr - effective_crr(score, legal_balls, PAR_CHASE_RATE)
    return (pressure, float(10 - wickets - 5), max(0.0, rrr - 12), float(balls_left - 60))


def chase_win_prob(
    target: int,
    score: int,
    wickets: int,
    legal_balls: int,
    max_balls: int = 120,
    coef: ChaseCoefficients = COEFFICIENTS,
) -> float:
    needed = target - score
    if needed <= 0:
        return 1.0
    if legal_balls >= max_balls or wickets >= 10:
        return 0.0
    pressure, wickets_term, steep, time_term = chase_features(target, score, wickets, legal_balls, max_balls)
    z = (
        coef.b0
        + coef.b_pressure * pressure
        + coef.b_wickets * wickets_term
        + coef.b_steep * steep
        + coef.b_time * time_term
    )
    return min(MAX_PROB, max(MIN_PROB, _sigmoid(z)))


def first_innings_win_prob(score: int, wickets: int, legal_balls: int, max_balls: int = 120) -> float:
    """Gentle projection: batting side's chance from projected total versus a par score."""
    balls_left = max_balls - legal_balls
    rate = effective_crr(score, legal_balls, PAR_RATE)
    resources = ((10 - wickets) / 10) ** 0.5
    projected = score + balls_left / 6 * rate * resources
    return min(0.9, max(0.1, _sigmoid((projected - FIRST_INNINGS_PAR) / FIRST_INNINGS_SPREAD)))
