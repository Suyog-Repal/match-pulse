"""Pydantic schemas shared by the engine, the offline scripts and the API."""

from typing import Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    version: str


class ErrorBody(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorBody


# --- Ball-by-ball input (normalised from any provider) ---------------------------------------


class Dismissal(BaseModel):
    player_out: str
    kind: str
    fielders: list[str] = Field(default_factory=list)


class Delivery(BaseModel):
    """One delivery as bowled, before any analysis."""

    over_no: int  # 0-based over the delivery belongs to
    striker: str
    non_striker: str
    bowler: str
    batter_runs: int = 0
    extras: int = 0
    wides: int = 0
    noballs: int = 0
    dismissal: Dismissal | None = None

    @property
    def total(self) -> int:
        return self.batter_runs + self.extras

    @property
    def is_legal(self) -> bool:
        return self.wides == 0 and self.noballs == 0


# --- Analysed state -------------------------------------------------------------------------------

BallEvent = Literal["W", "4", "6", "dot", "wd", "nb", "1", "2", "3", "5"]


class BatterLine(BaseModel):
    name: str
    runs: int = 0
    balls: int = 0
    fours: int = 0
    sixes: int = 0
    out: bool = False
    on_strike: bool = False


class BowlerLine(BaseModel):
    name: str
    overs: str = "0.0"
    legal_balls: int = 0
    runs: int = 0
    wickets: int = 0


class BallState(BaseModel):
    """Match state straight after one delivery. win_prob is the batting side's chance of winning."""

    i: int
    innings: int
    over: str
    over_no: int
    score: int
    wickets: int
    balls_left: int
    needed: int | None = None
    target: int | None = None
    rrr: float | None = None
    crr: float
    batters: list[BatterLine]
    bowler: BowlerLine
    event: BallEvent
    runs: int
    dismissal: Dismissal | None = None
    win_prob: float
    tension: float


class MomentAlert(BaseModel):
    en: str
    hinglish: str
    hindi: str


MomentKind = Literal["wicket-cluster", "swing", "big-over", "final-over"]


class Moment(BaseModel):
    i: int
    over: str
    kind: MomentKind
    tension_before: float
    tension_after: float
    win_prob_before: float
    win_prob_after: float
    facts: list[str]
    alert: MomentAlert


class KeyDuel(BaseModel):
    batter: str
    bowler: str
    runs: int
    balls: int
    dismissals: int
    insight: str


class PlayerStats(BaseModel):
    runs: int = 0
    balls: int = 0
    fours: int = 0
    sixes: int = 0
    out: bool = False
    legal_balls_bowled: int = 0
    runs_conceded: int = 0
    wickets: int = 0
    stat_line: str = ""


class Team(BaseModel):
    code: str
    name: str
    flag: str | None = None  # flagcdn.com code for nations, None for franchises (monogram badge)
    color: str
