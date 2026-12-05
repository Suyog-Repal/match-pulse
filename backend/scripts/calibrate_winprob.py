"""Fit the chase win-probability coefficients on Cricsheet second innings.

Usage (from backend/):  python -m scripts.calibrate_winprob
Needs numpy (requirements-scripts.txt). Prints the fitted coefficients, a calibration table on a
held-out set and a few sanity scenarios; copy the coefficients into app/engine/winprob.py.
"""

import numpy as np

from app.engine.winprob import BRIEF_COEFFICIENTS, ChaseCoefficients, chase_features, chase_win_prob
from scripts.cricsheet import RAW_DIR, iter_matches


def _collect() -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    rows: list[tuple[float, float, float, float]] = []
    labels: list[int] = []
    groups: list[int] = []
    for n, match in enumerate(iter_matches()):
        if not match.is_clean_t20:
            continue
        chase = match.innings[1]
        assert chase.target_runs is not None
        won = int(match.info["outcome"]["winner"] == chase.team)
        score = wickets = legal = 0
        for d in chase.deliveries:
            if d.is_legal and legal < 120 and wickets < 10 and score < chase.target_runs:
                rows.append(chase_features(chase.target_runs, score, wickets, legal))
                labels.append(won)
                groups.append(n)
            score += d.total
            wickets += d.dismissal is not None
            legal += d.is_legal
    return np.array(rows), np.array(labels, dtype=float), np.array(groups)


def _loss(xb: np.ndarray, y: np.ndarray, w: np.ndarray) -> float:
    z = xb @ w
    return float(np.mean(np.logaddexp(0, z) - y * z))


def _fit(x: np.ndarray, y: np.ndarray, steps: int = 30) -> np.ndarray:
    """Damped Newton logistic regression, starting from the brief's hand-set constants."""
    xb = np.hstack([np.ones((len(x), 1)), x])
    b = BRIEF_COEFFICIENTS
    w = np.array([b.b0, b.b_pressure, b.b_wickets, b.b_steep, b.b_time])
    for _ in range(steps):
        p = 1 / (1 + np.exp(-np.clip(xb @ w, -30, 30)))
        grad = xb.T @ (p - y)
        hessian = (xb * (p * (1 - p))[:, None]).T @ xb + 1e-3 * np.eye(len(w))
        step = np.linalg.solve(hessian, grad)
        scale = 1.0
        while _loss(xb, y, w - scale * step) > _loss(xb, y, w) and scale > 1e-4:
            scale /= 2
        w = w - scale * step
        if np.abs(scale * step).max() < 1e-7:
            break
    return w


CACHE = RAW_DIR / "chase_states.npz"


def main() -> None:
    if CACHE.exists():
        cached = np.load(CACHE)
        x, y, groups = cached["x"], cached["y"], cached["groups"]
    else:
        x, y, groups = _collect()
        np.savez(CACHE, x=x, y=y, groups=groups)
    print(f"{len(y)} chase states from {len(set(groups))} matches")
    test = groups % 5 == 0  # hold out every fifth match
    w = _fit(x[~test], y[~test])
    coef = ChaseCoefficients(*[round(float(v), 4) for v in w])
    print("Fitted:", coef)

    xb = np.hstack([np.ones((test.sum(), 1)), x[test]])
    p = np.clip(1 / (1 + np.exp(-np.clip(xb @ w, -30, 30))), 0.01, 0.99)
    print("Held-out calibration (predicted bucket -> actual win rate, n):")
    for lo in np.arange(0, 1, 0.1):
        mask = (p >= lo) & (p < lo + 0.1)
        if mask.any():
            print(f"  {lo:.1f}-{lo + 0.1:.1f}: {y[test][mask].mean():.2f}  (n={mask.sum()})")
    print(f"Brier score: {np.mean((p - y[test]) ** 2):.4f}")

    print("Sanity (target, score, wickets, balls bowled -> win prob):")
    for target, score, wkts, legal in [
        (170, 0, 0, 0),
        (120, 0, 0, 0),
        (200, 0, 0, 0),
        (170, 142, 5, 100),
        (170, 160, 5, 108),
        (170, 150, 8, 114),
        (170, 120, 3, 96),
        (170, 85, 1, 60),
        (170, 85, 6, 60),
    ]:
        prob = chase_win_prob(target, score, wkts, legal, coef=coef)
        print(f"  {target}: {score}/{wkts} after {legal} balls -> {prob:.2f}")


if __name__ == "__main__":
    main()
