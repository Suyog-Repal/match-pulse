"""Score tracker: folds deliveries into running innings state (score, rates, batters, bowler)."""

from dataclasses import dataclass, field

from app.models import BallEvent, BatterLine, BowlerLine, Delivery

# Dismissals not credited to the bowler.
NON_BOWLER_DISMISSALS = frozenset(
    {"run out", "retired hurt", "retired out", "retired not out", "obstructing the field"}
)

_RUN_EVENTS: dict[int, BallEvent] = {0: "dot", 1: "1", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6"}


def overs_label(legal_balls: int) -> str:
    """Scorecard over notation: 0.0, 0.1 ... 0.6 ends an over and shows as 0.6, not 1.0."""
    if legal_balls == 0:
        return "0.0"
    completed, rest = divmod(legal_balls, 6)
    if rest == 0:
        return f"{completed - 1}.6"
    return f"{completed}.{rest}"


def completed_overs(label: str) -> str:
    """'19.6' -> '20', '17.3' stays: how a finished innings is written on a scorecard."""
    whole, _, balls = label.partition(".")
    return str(int(whole) + 1) if balls == "6" else label


def bowler_overs(legal_balls: int) -> str:
    completed, rest = divmod(legal_balls, 6)
    return f"{completed}.{rest}" if rest else str(completed)


def ball_event(d: Delivery) -> BallEvent:
    if d.dismissal is not None:
        return "W"
    if d.wides:
        return "wd"
    if d.noballs:
        return "nb"
    if d.batter_runs == 6:
        return "6"
    if d.batter_runs == 4:
        return "4"
    return _RUN_EVENTS[min(d.total, 6)]


@dataclass(frozen=True)
class Snapshot:
    """Score state after one delivery, before win probability and tension are applied."""

    over: str
    over_no: int
    score: int
    wickets: int
    legal_balls: int
    balls_left: int
    needed: int | None
    rrr: float | None
    crr: float
    batters: list[BatterLine]
    bowler: BowlerLine
    event: BallEvent


@dataclass
class InningsTracker:
    max_balls: int = 120
    target: int | None = None
    score: int = 0
    wickets: int = 0
    legal_balls: int = 0
    batters: dict[str, BatterLine] = field(default_factory=dict)
    bowlers: dict[str, BowlerLine] = field(default_factory=dict)

    def _batter(self, name: str) -> BatterLine:
        if name not in self.batters:
            self.batters[name] = BatterLine(name=name)
        return self.batters[name]

    def _bowler(self, name: str) -> BowlerLine:
        if name not in self.bowlers:
            self.bowlers[name] = BowlerLine(name=name)
        return self.bowlers[name]

    def add(self, d: Delivery) -> Snapshot:
        striker = self._batter(d.striker)
        non_striker = self._batter(d.non_striker)
        bowler = self._bowler(d.bowler)

        self.score += d.total
        striker.runs += d.batter_runs
        if d.batter_runs == 4:
            striker.fours += 1
        elif d.batter_runs == 6:
            striker.sixes += 1
        if not d.wides:
            striker.balls += 1
        if d.is_legal:
            self.legal_balls += 1
            bowler.legal_balls += 1
            bowler.overs = bowler_overs(bowler.legal_balls)
        # Byes and leg byes are not charged to the bowler.
        bowler.runs += d.batter_runs + d.wides + d.noballs

        if d.dismissal is not None:
            self.wickets += 1
            self._batter(d.dismissal.player_out).out = True
            if d.dismissal.kind not in NON_BOWLER_DISMISSALS:
                bowler.wickets += 1

        balls_left = max(0, self.max_balls - self.legal_balls)
        crr = round(self.score / self.legal_balls * 6, 2) if self.legal_balls else 0.0
        needed: int | None = None
        rrr: float | None = None
        if self.target is not None:
            needed = max(0, self.target - self.score)
            rrr = round(needed / balls_left * 6, 2) if balls_left else None

        pair = [
            striker.model_copy(update={"on_strike": True}),
            non_striker.model_copy(update={"on_strike": False}),
        ]
        return Snapshot(
            over=overs_label(self.legal_balls),
            over_no=d.over_no,
            score=self.score,
            wickets=self.wickets,
            legal_balls=self.legal_balls,
            balls_left=balls_left,
            needed=needed,
            rrr=rrr,
            crr=crr,
            batters=pair,
            bowler=bowler.model_copy(),
            event=ball_event(d),
        )
