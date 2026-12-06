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
    alert_source: Literal["ai", "template"] = "template"


class KeyDuel(BaseModel):
    batter: str
    bowler: str
    runs: int
    balls: int
    dismissals: int
    insight: str


class PlayerStats(BaseModel):
    batted: bool = False
    runs: int = 0
    balls: int = 0
    fours: int = 0
    sixes: int = 0
    out: bool = False
    how_out: str | None = None  # plain words, e.g. "Caught by X off Y"
    legal_balls_bowled: int = 0
    maidens: int = 0
    runs_conceded: int = 0
    wickets: int = 0
    stat_line: str = ""


class Team(BaseModel):
    code: str
    name: str
    flag: str | None = None  # flagcdn.com code for nations, None for franchises (monogram badge)
    color: str


# --- API ------------------------------------------------------------------------------------------

MatchStatus = Literal["live", "upcoming", "replay"]
Coverage = Literal["ball", "score"]
Language = Literal["english", "hinglish", "hindi"]
Tone = Literal["hype", "calm", "beginner"]
TextSource = Literal["ai", "template"]


class Capabilities(BaseModel):
    ball_by_ball: bool
    live: bool


class MatchSummary(BaseModel):
    id: str
    tournament: str
    status: MatchStatus
    teams: list[Team]
    status_line: str
    tension: float
    tension_label: str
    coverage: Coverage
    starts_at: str | None = None
    stale: bool = False


class InningsLine(BaseModel):
    name: str
    line: str


class FirstInningsSummary(BaseModel):
    team: str
    score: int
    wickets: int
    overs: str
    top_batters: list[InningsLine] = Field(default_factory=list)
    top_bowlers: list[InningsLine] = Field(default_factory=list)


class Toss(BaseModel):
    winner: str
    decision: str


class MatchInfo(MatchSummary):
    venue: str | None = None
    city: str | None = None
    format: str = "T20"
    toss: Toss | None = None
    series: str | None = None
    target: int | None = None
    batting_first: str | None = None
    chasing: str | None = None
    first_innings: FirstInningsSummary | None = None
    capabilities: Capabilities
    first_ball_index: int | None = None  # replay: index of the first chase ball
    last_ball_index: int | None = None


class LiveState(BaseModel):
    """Current match state. `ball` is present only when ball-level data exists."""

    match_id: str
    status: MatchStatus
    coverage: Coverage
    innings: int
    batting: str
    score: int
    wickets: int
    overs: str
    target: int | None = None
    needed: int | None = None
    balls_left: int | None = None
    rrr: float | None = None
    crr: float | None = None
    win_prob: float
    tension: float
    tension_label: str
    status_line: str
    ball: BallState | None = None
    latest_moment: Moment | None = None
    finished: bool = False
    stale: bool = False


class TimelineResponse(BaseModel):
    match_id: str
    balls: list[BallState]  # the chase
    moments: list[Moment]
    first_innings: list[BallState] = Field(default_factory=list)  # complete before the chase starts


class PlayerCard(BaseModel):
    id: str
    name: str
    team: str
    role: str
    photo: str | None = None
    color: str
    stats: PlayerStats
    impact: float
    insight: str
    tag: Literal["On strike", "Non-striker", "Bowling"] | None = None


class PlayersResponse(BaseModel):
    match_id: str
    coverage: Coverage
    key_duel: KeyDuel | None = None
    players: list[PlayerCard]


class CatchupRequest(BaseModel):
    match_id: str = Field(min_length=1, max_length=64)
    ball_index: int | None = Field(default=None, ge=0)
    language: Language = "english"
    tone: Tone = "calm"


class CatchupResponse(BaseModel):
    started: str
    turning_point: str
    watch_for: str
    source: TextSource


class ExplainRequest(BaseModel):
    match_id: str = Field(min_length=1, max_length=64)
    ball_index: int | None = Field(default=None, ge=0)
    term: str = Field(min_length=1, max_length=60)
    language: Language = "english"
    tone: Tone = "beginner"


class AskRequest(BaseModel):
    match_id: str = Field(min_length=1, max_length=64)
    ball_index: int | None = Field(default=None, ge=0)
    question: str = Field(min_length=1, max_length=200)
    language: Language = "english"
    tone: Tone = "calm"


class AnswerResponse(BaseModel):
    answer: str
    source: TextSource
