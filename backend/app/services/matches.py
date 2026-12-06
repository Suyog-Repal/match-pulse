"""Single entry point for match data: routes ids to providers and merges their lists.

Routers never call providers directly; they come through here.
"""

from functools import lru_cache

from app.config import Settings, get_settings
from app.engine.players import impact_scores, key_duel, player_insight, player_stats
from app.engine.winprob import chase_win_prob, first_innings_win_prob
from app.models import (
    BallState,
    LiveState,
    MatchInfo,
    MatchStatus,
    MatchSummary,
    PlayerCard,
    PlayersResponse,
    PlayerStats,
    TimelineResponse,
)
from app.providers.base import MatchNotFound, MatchProvider, MatchTimeline
from app.providers.cricketdata import CricketDataProvider
from app.providers.replay import ReplayProvider
from app.services.budget import HitBudget
from app.services.cache import Cache, get_cache
from app.services.live_fetch import LiveFetcher


class MatchService:
    def __init__(self, providers: list[MatchProvider]) -> None:
        self._providers = providers

    def _provider(self, match_id: str) -> MatchProvider:
        for provider in self._providers:
            if provider.owns(match_id):
                return provider
        raise MatchNotFound(match_id)

    async def list_matches(self, status: MatchStatus | None = None) -> list[MatchSummary]:
        matches: list[MatchSummary] = []
        for provider in self._providers:
            matches.extend(await provider.list_matches(status))
        return sorted(matches, key=lambda m: m.tension, reverse=True)

    async def get_match_info(self, match_id: str) -> MatchInfo:
        return await self._provider(match_id).get_match_info(match_id)

    async def get_state(self, match_id: str, ball_index: int | None = None) -> LiveState:
        return await self._provider(match_id).get_state(match_id, ball_index)

    async def get_timeline(self, match_id: str) -> MatchTimeline | None:
        return await self._provider(match_id).get_timeline(match_id)

    async def get_timeline_response(self, match_id: str) -> TimelineResponse | None:
        timeline = await self.get_timeline(match_id)
        if timeline is None:
            return None
        return TimelineResponse(
            match_id=match_id,
            balls=timeline.chase,
            moments=timeline.moments,
            first_innings=timeline.first_innings,
        )

    async def get_players(self, match_id: str, ball_index: int | None = None) -> PlayersResponse:
        provider = self._provider(match_id)
        info = await provider.get_match_info(match_id)
        records = await provider.get_players(match_id)
        timeline = await provider.get_timeline(match_id)
        if timeline is None:
            cards = [
                PlayerCard(
                    id=r.id,
                    name=r.name,
                    team=r.team,
                    role=r.role,
                    photo=r.photo,
                    color=r.color,
                    stats=PlayerStats(),
                    impact=0.0,
                    insight="Ball-by-ball detail is not available for this match.",
                )
                for r in records
            ]
            return PlayersResponse(match_id=match_id, coverage="score", players=cards)

        upto = timeline.chase[0].i if ball_index is None else ball_index
        seen = [b for b in timeline.all_balls if b.i <= upto]
        first = [b for b in seen if b.innings == 1]
        chase = [b for b in seen if b.innings == 2]
        target = info.target or 1
        impacts = impact_scores(
            [first, chase], [first_innings_win_prob(0, 0, 0), chase_win_prob(target, 0, 0, 0)]
        )
        stats = player_stats(seen)
        tags = _tags(seen[-1]) if seen else {}
        cards = [
            PlayerCard(
                id=r.id,
                name=r.name,
                team=r.team,
                role=r.role,
                photo=r.photo,
                color=r.color,
                stats=stats.get(r.name, PlayerStats()),
                impact=impacts.get(r.name, 0.0),
                insight=player_insight(stats.get(r.name), impacts.get(r.name, 0.0), tags.get(r.name)),
                tag=tags.get(r.name),
            )
            for r in records
        ]
        cards.sort(key=lambda c: (c.tag is None, -c.impact))
        return PlayersResponse(match_id=match_id, coverage="ball", key_duel=key_duel(seen), players=cards)


def _tags(ball: BallState) -> dict[str, str]:
    tags: dict[str, str] = {ball.bowler.name: "Bowling"}
    for b in ball.batters:
        if not b.out:
            tags[b.name] = "On strike" if b.on_strike else "Non-striker"
    return tags


def build_providers(settings: Settings, cache: Cache) -> list[MatchProvider]:
    """Replay is always on; live providers join when their key is set."""
    providers: list[MatchProvider] = [ReplayProvider()]
    budgets: dict[str, HitBudget] = {}
    if settings.cricketdata_api_key.strip():
        budgets["cricketdata"] = HitBudget(cache, "cricketdata", settings.cricketdata_daily_budget)
    fetcher = LiveFetcher(cache, budgets)
    if "cricketdata" in budgets:
        providers.append(CricketDataProvider(settings.cricketdata_api_key.strip(), fetcher))
    return providers


@lru_cache
def get_match_service() -> MatchService:
    return MatchService(build_providers(get_settings(), get_cache()))
