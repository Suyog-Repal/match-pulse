"""The MatchProvider interface: every data source returns the same normalised models."""

from abc import ABC, abstractmethod
from dataclasses import dataclass

from app.models import (
    BallState,
    Capabilities,
    LiveState,
    MatchInfo,
    MatchStatus,
    MatchSummary,
    Moment,
)


class ProviderError(Exception):
    """A provider could not answer (network, quota, unexpected payload)."""


class MatchNotFound(ProviderError):
    def __init__(self, match_id: str) -> None:
        super().__init__(f"No match with id {match_id!r}")
        self.match_id = match_id


@dataclass(frozen=True)
class PlayerRecord:
    id: str
    name: str
    team: str  # team code
    role: str
    color: str
    photo: str | None


class MatchTimeline:
    """Ball-level history: both innings plus detected moments."""

    def __init__(self, first_innings: list[BallState], chase: list[BallState], moments: list[Moment]) -> None:
        self.first_innings = first_innings
        self.chase = chase
        self.moments = moments

    @property
    def all_balls(self) -> list[BallState]:
        return self.first_innings + self.chase


class MatchProvider(ABC):
    name: str
    capabilities: Capabilities

    @abstractmethod
    def owns(self, match_id: str) -> bool:
        """True if this provider issued the id."""

    @abstractmethod
    async def list_matches(self, status: MatchStatus | None = None) -> list[MatchSummary]: ...

    @abstractmethod
    async def get_match_info(self, match_id: str) -> MatchInfo: ...

    @abstractmethod
    async def get_state(self, match_id: str, ball_index: int | None = None) -> LiveState:
        """Current state; replay providers accept a ball index for the fan's replay position."""

    @abstractmethod
    async def get_timeline(self, match_id: str) -> MatchTimeline | None:
        """Ball-level history, or None when the provider only has score-level data."""

    async def get_players(self, match_id: str) -> list[PlayerRecord]:
        """Squad list with roles and photos; empty when the provider has none."""
        return []
