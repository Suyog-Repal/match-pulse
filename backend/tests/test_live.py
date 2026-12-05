"""Live provider tests against a mock CricketData.org API.

Shapes follow the official docs plus what real responses showed: lowercase innings labels, the second
innings labelled "<A>,<B> Inning 1", matchStarted/matchEnded flags, 25-row pages, and matchType "t20"
on matches that are not 20-over games.
"""

from collections.abc import Iterator
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.engine.winprob import chase_win_prob
from app.llm.client import DisabledLLM
from app.main import app
from app.models import CatchupRequest
from app.providers import cricketdata
from app.providers.cricketdata import CricketDataProvider
from app.providers.replay import ReplayProvider
from app.services.ai import StoryService
from app.services.budget import HitBudget
from app.services.cache import MemoryCache
from app.services.live_fetch import LiveFetcher
from app.services.matches import MatchService, build_providers, get_match_service

CHASE_ID = "11111111-1111-1111-1111-111111111111"
UPCOMING_ID = "22222222-2222-2222-2222-222222222222"


def _match(
    guid: str,
    score: list[dict[str, Any]],
    status: str,
    match_type: str = "t20",
    name: str = "Nepal vs Oman, 3rd Match, Gelephu Mens T20I Series, 2026",
    started: bool = True,
    ended: bool = False,
) -> dict[str, Any]:
    return {
        "id": guid,
        "name": name,
        "matchType": match_type,
        "matchStarted": started,
        "matchEnded": ended,
        "status": status,
        "venue": "Tribhuvan University Ground, Kirtipur",
        "date": "2026-12-06",
        "dateTimeGMT": "2026-12-06T09:15:00",
        "teams": ["Nepal", "Oman"],
        "score": score,
        "series_id": "ff5aa3f3-7164-4766-be90-3b64783257a0",
        "fantasyEnabled": False,
    }


def _envelope(data: Any, hits: int = 3, total: int | None = None) -> dict[str, Any]:
    info: dict[str, Any] = {"hitsToday": hits, "hitsLimit": 100, "credits": 0, "server": 18, "queryTime": 10}
    if total is not None:
        info |= {"offsetRows": 0, "totalRows": total}
    return {"apikey": "test", "data": data, "status": "success", "info": info}


class FakeCricketData:
    """Serves currentMatches and match_info; the chase state can be changed between polls."""

    def __init__(self) -> None:
        self.chase = {"r": 120, "w": 4, "o": 16.0}
        self.calls = 0
        self.fail: Exception | dict[str, Any] | None = None
        self.hits_today = 3

    def current(self) -> list[dict[str, Any]]:
        live = _match(
            CHASE_ID,
            [
                {"r": 158, "w": 6, "o": 20, "inning": "nepal Inning 1"},
                {**self.chase, "inning": "Nepal,Oman Inning 1"},
            ],
            "Oman need 39 runs",
        )
        upcoming = _match(UPCOMING_ID, [], "Match starts at Dec 07, 09:15 GMT", started=False)
        odi = _match(
            "33333333-3333-3333-3333-333333333333",
            [{"r": 10, "w": 0, "o": 2, "inning": "X Inning 1"}],
            "",
            "odi",
        )
        fifty_over = _match(
            "55555555-5555-5555-5555-555555555555",
            [{"r": 172, "w": 10, "o": 48, "inning": "Canada Inning 1"}],
            "Kuwait need 173 runs",
            name="Kuwait vs Canada, 4th Match, ICC Cricket World Cup Qualifier Play-off 2026",
        )
        softball = _match(
            "66666666-6666-6666-6666-666666666666",
            [{"r": 59, "w": 9, "o": 9, "inning": "Assam Rhinos Inning 1"}],
            "Assam Rhinos opt to bat",
            name="Chola Kings vs Assam Rhinos, 41st Match, Indian Softball Cricket League 2026",
        )
        finished = _match(
            "44444444-4444-4444-4444-444444444444",
            [{"r": 154, "w": 8, "o": 20, "inning": "nepal Inning 1"}],
            "Nepal won by 5 runs",
            ended=True,
        )
        # the live chase sits on the second page, as the real live match did
        return [odi, fifty_over, softball, finished] + [finished] * 21 + [live, upcoming]

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.calls += 1
        if isinstance(self.fail, Exception):
            raise self.fail
        if isinstance(self.fail, dict):
            return httpx.Response(200, json=self.fail)
        assert request.url.params["apikey"] == "test-key"
        if request.url.path.endswith("/currentMatches"):
            rows = self.current()
            offset = int(request.url.params["offset"])
            page = rows[offset : offset + 25]
            hits = self.hits_today + self.calls  # the real counter includes this call
            return httpx.Response(200, json=_envelope(page, hits, total=len(rows)))
        if request.url.path.endswith("/match_info"):
            match = next((m for m in self.current() if m["id"] == request.url.params["id"]), None)
            if match is None:
                return httpx.Response(200, json=_envelope(None))
            return httpx.Response(
                200, json=_envelope({**match, "tossWinner": "Oman", "tossChoice": "bowl"}, self.hits_today)
            )
        return httpx.Response(404)


@pytest.fixture
def fake() -> FakeCricketData:
    return FakeCricketData()


@pytest.fixture
def no_cache_ttl(monkeypatch: pytest.MonkeyPatch) -> None:
    """Every request misses the fresh cache, so each one is a real (mock) hit."""
    monkeypatch.setattr(cricketdata, "LIST_TTL", -1.0)
    monkeypatch.setattr(cricketdata, "INFO_TTL", -1.0)


def _service(fake: FakeCricketData, budget: int = 90) -> tuple[MatchService, HitBudget]:
    cache = MemoryCache()
    hit_budget = HitBudget(cache, "cricketdata", budget)

    def factory() -> httpx.AsyncClient:
        return httpx.AsyncClient(transport=httpx.MockTransport(fake.handler))

    fetcher = LiveFetcher(cache, {"cricketdata": hit_budget}, client_factory=factory)
    return MatchService([ReplayProvider(), CricketDataProvider("test-key", fetcher)]), hit_budget


@pytest.fixture
def live_client(fake: FakeCricketData) -> Iterator[TestClient]:
    service, _ = _service(fake)
    app.dependency_overrides[get_match_service] = lambda: service
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


def test_no_keys_means_replay_only() -> None:
    providers = build_providers(Settings(cricketdata_api_key="", sportmonks_api_key=""), MemoryCache())
    assert [p.name for p in providers] == ["replay"]
    with_key = build_providers(Settings(cricketdata_api_key="k"), MemoryCache())
    assert [p.name for p in with_key] == ["replay", "cricketdata"]


def test_list_merges_live_and_replays(live_client: TestClient, fake: FakeCricketData) -> None:
    matches = live_client.get("/v1/matches").json()
    ids = [m["id"] for m in matches]
    assert f"cd-{CHASE_ID}" in ids and f"cd-{UPCOMING_ID}" in ids
    dropped = ("cd-3333", "cd-4444", "cd-5555", "cd-6666")  # ODI, finished, 50-over and 9-over games
    assert not any(i.startswith(dropped) for i in ids)
    assert [m["tension"] for m in matches] == sorted((m["tension"] for m in matches), reverse=True)
    live = next(m for m in matches if m["id"] == f"cd-{CHASE_ID}")
    assert live["status"] == "live" and live["coverage"] == "score"
    assert live["status_line"] == "Need 39 off 24"
    assert [m["id"] for m in live_client.get("/v1/matches", params={"status": "upcoming"}).json()] == [
        f"cd-{UPCOMING_ID}"
    ]
    assert fake.calls == 2  # two pages served the whole list, and the filtered list was then cached


def test_score_level_state_info_and_graceful_gaps(live_client: TestClient) -> None:
    state = live_client.get(f"/v1/matches/cd-{CHASE_ID}/state").json()
    assert (state["score"], state["wickets"], state["overs"], state["target"]) == (120, 4, "15.6", 159)
    assert state["needed"] == 39 and state["balls_left"] == 24 and state["rrr"] == 9.75
    assert state["win_prob"] == round(chase_win_prob(159, 120, 4, 96), 3)
    assert 0 <= state["tension"] <= 100 and state["ball"] is None

    info = live_client.get(f"/v1/matches/cd-{CHASE_ID}").json()
    assert info["capabilities"] == {"ball_by_ball": False, "live": True}
    assert info["toss"] == {"winner": "OMA", "decision": "bowl"}
    assert state["batting"] == "OMA"  # from the "Nepal,Oman Inning 1" label
    assert info["first_innings"]["score"] == 158 and info["first_innings"]["overs"] == "20"
    assert info["teams"][0]["flag"] == "np"

    timeline = live_client.get(f"/v1/matches/cd-{CHASE_ID}/timeline")
    assert timeline.status_code == 404
    players = live_client.get(f"/v1/matches/cd-{CHASE_ID}/players").json()
    assert players["coverage"] == "score" and players["key_duel"] is None


@pytest.mark.anyio
async def test_low_budget_stretches_cache_lifetime(fake: FakeCricketData, no_cache_ttl: None) -> None:
    service, budget = _service(fake, budget=10)
    fake.hits_today = 0
    await budget.sync(7)
    await service.get_state(f"cd-{CHASE_ID}")  # two pages, two hits: 1 left, so the copy must last the day
    await service.get_state(f"cd-{CHASE_ID}")
    assert fake.calls == 2 and await budget.remaining() == 1


@pytest.mark.anyio
async def test_budget_guard_serves_stale_instead_of_failing(
    fake: FakeCricketData, no_cache_ttl: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def keep_ttl(self: HitBudget, ttl: float) -> float:
        return ttl

    monkeypatch.setattr(HitBudget, "stretch_ttl", keep_ttl)  # isolate exhaustion from stretching
    fake.hits_today = 0  # the provider's own counter would otherwise use up this tiny budget at once
    service, budget = _service(fake, budget=2)
    first = await service.get_state(f"cd-{CHASE_ID}")
    assert not first.stale
    await service.get_state(f"cd-{CHASE_ID}")
    assert fake.calls == 2 and await budget.remaining() == 0
    fake.chase = {"r": 150, "w": 4, "o": 18.0}  # the provider moved on, but we must not spend more hits
    third = await service.get_state(f"cd-{CHASE_ID}")
    assert third.stale and third.score == 120
    assert fake.calls == 2
    listed = await service.list_matches("live")
    assert listed and all(m.stale for m in listed)


@pytest.mark.anyio
async def test_provider_failures_fall_back_to_stale(fake: FakeCricketData, no_cache_ttl: None) -> None:
    service, _ = _service(fake)
    await service.get_state(f"cd-{CHASE_ID}")
    fake.fail = httpx.ConnectError("offline")
    assert (await service.get_state(f"cd-{CHASE_ID}")).stale
    fake.fail = {"status": "failure", "reason": "Invalid API Key"}
    assert (await service.get_state(f"cd-{CHASE_ID}")).stale


def test_failure_without_any_copy(fake: FakeCricketData) -> None:
    fake.fail = {"status": "failure", "reason": "Invalid API Key"}
    service, _ = _service(fake)
    app.dependency_overrides[get_match_service] = lambda: service
    try:
        with TestClient(app) as client:
            assert all(m["status"] == "replay" for m in client.get("/v1/matches").json())
            response = client.get(f"/v1/matches/cd-{CHASE_ID}/state")
            assert response.status_code == 503
            assert response.json()["error"]["code"] == "provider_unavailable"
    finally:
        app.dependency_overrides.clear()


@pytest.mark.anyio
async def test_budget_adopts_providers_hit_count(fake: FakeCricketData) -> None:
    fake.hits_today = 85
    service, budget = _service(fake)
    await service.list_matches()
    assert await budget.used() == 85 + fake.calls


@pytest.mark.anyio
async def test_score_level_moments_between_polls(fake: FakeCricketData, no_cache_ttl: None) -> None:
    service, _ = _service(fake)
    fake.chase = {"r": 120, "w": 3, "o": 16.0}
    calm = await service.get_state(f"cd-{CHASE_ID}")
    assert calm.latest_moment is None
    fake.chase = {"r": 124, "w": 6, "o": 17.0}  # three wickets in an over
    hit = await service.get_state(f"cd-{CHASE_ID}")
    assert hit.latest_moment is not None
    assert hit.latest_moment.kind in ("wicket-cluster", "swing")
    assert hit.latest_moment.alert.en and hit.latest_moment.alert.hindi
    assert hit.win_prob < calm.win_prob


@pytest.mark.anyio
async def test_ai_works_on_score_level_matches(fake: FakeCricketData) -> None:
    service, _ = _service(fake)
    story = StoryService(service, DisabledLLM(), MemoryCache())
    brief = await story.catchup(CatchupRequest(match_id=f"cd-{CHASE_ID}", language="hinglish"))
    assert brief.source == "template"
    assert "159" in brief.started and "39" in brief.watch_for


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"
