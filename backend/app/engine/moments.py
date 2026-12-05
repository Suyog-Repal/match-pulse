"""Moment detector: spots the deliveries that change a chase, with plain-text facts for the storyteller.

Rules (6-ball cooldown between moments):
  final-over      first ball of the last over while tension >= 50
  wicket-cluster  2+ wickets in the last 8 balls, fired on the wicket, while tension >= 60
  swing           win probability moved 15+ points within the last 6 balls (from the third over)
  big-over        an over that cost 15+ runs, fired on its last ball
When several rules fire on the same ball the first listed names the moment and all facts are kept.
The final-over marker is exempt from the cooldown: it is a fixed point in the match, not a reaction
to play, so it cannot cause alert spam, and close chases swing on almost every late ball, which
would otherwise hide it. Every other moment waits for the cooldown.
"""

from dataclasses import dataclass, field

from app.models import BallState, MomentKind

COOLDOWN_BALLS = 6
CLUSTER_WINDOW = 8
CLUSTER_MIN_TENSION = 60
SWING_WINDOW = 6
SWING_MIN = 0.15
SWING_MIN_LEGAL_BALLS = 12  # no swing alerts in the first two overs: too early to mean much
BIG_OVER_RUNS = 15
FINAL_OVER_MIN_TENSION = 50


@dataclass(frozen=True)
class DetectedMoment:
    i: int
    over: str
    kind: MomentKind
    tension_before: float
    tension_after: float
    win_prob_before: float
    win_prob_after: float
    facts: list[str]
    team: str
    needed: int
    balls_left: int
    wickets_in_window: int = 0
    window_balls: int = 0
    over_runs: int = 0


def pct(prob: float) -> str:
    return f"{round(prob * 100)}%"


def situation_facts(team: str, s: BallState) -> list[str]:
    facts = [f"{team} are {s.score}/{s.wickets} after {s.over} overs, chasing {s.target}"]
    if s.needed is not None:
        facts.append(f"{s.needed} needed off {s.balls_left} balls")
    if s.rrr is not None:
        facts.append(f"required rate {s.rrr:.2f}, current rate {s.crr:.2f}")
    striker = next((b for b in s.batters if b.on_strike and not b.out), None)
    if striker:
        facts.append(f"{striker.name} on strike with {striker.runs} off {striker.balls}")
    facts.append(f"{team} win probability {pct(s.win_prob)}")
    return facts


@dataclass
class MomentDetector:
    team: str
    max_balls: int = 120
    history: list[BallState] = field(default_factory=list)
    _last_fired: int | None = None

    def push(self, state: BallState) -> DetectedMoment | None:
        """Add the next chase state; return a moment if this ball creates one."""
        self.history.append(state)
        k = len(self.history) - 1
        if state.needed is None or state.needed <= 0 or state.balls_left == 0 or state.wickets >= 10:
            return None
        last_over = self.max_balls // 6 - 1
        final_over = (
            state.over_no == last_over
            and all(s.over_no != last_over for s in self.history[:-1])
            and state.tension >= FINAL_OVER_MIN_TENSION
        )
        cooling = self._last_fired is not None and k - self._last_fired < COOLDOWN_BALLS
        if cooling and not final_over:
            return None

        kinds: list[MomentKind] = []
        facts: list[str] = []
        if final_over:
            kinds.append("final-over")
            facts.append("the final over has started")
        window_start = self.history[max(0, k - SWING_WINDOW)]
        wp_before = window_start.win_prob
        wickets_in_window = window_balls = over_runs = 0

        if cooling:  # only the final-over marker may break the cooldown
            return self._emit(k, state, kinds, facts, window_start.tension, wp_before)

        recent = self.history[max(0, k - CLUSTER_WINDOW + 1) : k + 1]
        wicket_positions = [n for n, s in enumerate(recent) if s.event == "W"]
        if state.event == "W" and len(wicket_positions) >= 2 and state.tension >= CLUSTER_MIN_TENSION:
            wickets_in_window = len(wicket_positions)
            window_balls = len(recent) - wicket_positions[0]
            kinds.append("wicket-cluster")
            facts.append(f"{wickets_in_window} wickets in {window_balls} balls")
            if state.dismissal:
                facts.append(
                    f"{state.dismissal.player_out} out, {state.dismissal.kind}, bowler {state.bowler.name}"
                )

        swing_from = max(
            self.history[max(0, k - SWING_WINDOW) : k],
            key=lambda s: abs(state.win_prob - s.win_prob),
            default=None,
        )
        settled = (self.max_balls - state.balls_left) >= SWING_MIN_LEGAL_BALLS
        if settled and swing_from is not None and abs(state.win_prob - swing_from.win_prob) >= SWING_MIN:
            wp_before = swing_from.win_prob
            kinds.append("swing")
            direction = "rose" if state.win_prob > wp_before else "fell"
            facts.append(
                f"{self.team} win probability {direction} from {pct(wp_before)} to {pct(state.win_prob)}"
            )

        if state.over.endswith(".6"):
            over_runs = sum(s.runs for s in self.history if s.over_no == state.over_no)
            if over_runs >= BIG_OVER_RUNS:
                kinds.append("big-over")
                facts.append(
                    f"{over_runs} runs came off over {state.over_no + 1}, bowled by {state.bowler.name}"
                )

        if not kinds:
            return None
        return self._emit(
            k,
            state,
            kinds,
            facts,
            window_start.tension,
            wp_before,
            wickets_in_window=wickets_in_window,
            window_balls=window_balls,
            over_runs=over_runs,
        )

    def _emit(
        self,
        k: int,
        state: BallState,
        kinds: list[MomentKind],
        facts: list[str],
        tension_before: float,
        wp_before: float,
        *,
        wickets_in_window: int = 0,
        window_balls: int = 0,
        over_runs: int = 0,
    ) -> DetectedMoment:
        assert state.needed is not None
        self._last_fired = k
        return DetectedMoment(
            i=state.i,
            over=state.over,
            kind=kinds[0],
            tension_before=tension_before,
            tension_after=state.tension,
            win_prob_before=round(wp_before, 3),
            win_prob_after=round(state.win_prob, 3),
            facts=facts + situation_facts(self.team, state),
            team=self.team,
            needed=state.needed,
            balls_left=state.balls_left,
            wickets_in_window=wickets_in_window,
            window_balls=window_balls,
            over_runs=over_runs,
        )
