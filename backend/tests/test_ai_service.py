"""The story service with a scripted fake LLM: guard, retry, fallback and caching."""

import json

import pytest

from app.llm.client import LLMUnavailable, Tier
from app.llm.context import when_line
from app.llm.prompts import catchup_prompt
from app.models import AskRequest, CatchupRequest
from app.services.ai import StoryService
from app.services.cache import MemoryCache
from app.services.matches import get_match_service
from tests.conftest import THRILLER


class FakeLLM:
    def __init__(self, replies: list[str | Exception]) -> None:
        self.replies = replies
        self.calls = 0

    async def complete(self, *, system: str, user: str, tier: Tier, json_mode: bool, max_tokens: int) -> str:
        self.calls += 1
        reply = self.replies[min(self.calls - 1, len(self.replies) - 1)]
        if isinstance(reply, Exception):
            raise reply
        return reply


def _service(llm: FakeLLM) -> StoryService:
    return StoryService(get_match_service(), llm, MemoryCache())


GOOD = json.dumps(
    {
        "started": "New Zealand made 159/7. England need 160.",
        "turning_point": "England jumped from 3% to 29% in over 17.6.",
        "watch_for": "21 needed off 12.",
    }
)


@pytest.mark.anyio
async def test_good_answer_is_used_and_cached() -> None:
    llm = FakeLLM([GOOD])
    service = _service(llm)
    first = await service.catchup(CatchupRequest(match_id=THRILLER, ball_index=230))
    assert first.source == "ai" and first.watch_for == "21 needed off 12."
    # Same 6-ball bucket: served from cache, no second call.
    again = await service.catchup(CatchupRequest(match_id=THRILLER, ball_index=231))
    assert again == first and llm.calls == 1


@pytest.mark.anyio
async def test_invented_number_falls_back_after_retry() -> None:
    invented = json.dumps({"started": "England need 999 runs.", "turning_point": "x", "watch_for": "y"})
    llm = FakeLLM([invented])
    result = await _service(llm).catchup(CatchupRequest(match_id=THRILLER, ball_index=230))
    assert result.source == "template" and llm.calls == 2


@pytest.mark.anyio
async def test_bad_json_then_good_json_retries() -> None:
    llm = FakeLLM(["not json", GOOD])
    result = await _service(llm).catchup(CatchupRequest(match_id=THRILLER, ball_index=230))
    assert result.source == "ai" and llm.calls == 2


@pytest.mark.anyio
async def test_wrong_language_is_rejected() -> None:
    llm = FakeLLM([GOOD])
    result = await _service(llm).catchup(CatchupRequest(match_id=THRILLER, ball_index=230, language="hindi"))
    assert result.source == "template"
    assert any("ऀ" <= ch <= "ॿ" for ch in result.started)


@pytest.mark.anyio
async def test_llm_outage_falls_back_without_retry() -> None:
    llm = FakeLLM([LLMUnavailable("down")])
    result = await _service(llm).ask(
        AskRequest(match_id=THRILLER, ball_index=230, question="Who is winning this?")
    )
    assert result.source == "template" and "29%" in result.answer
    assert llm.calls == 1


@pytest.mark.anyio
async def test_betting_talk_is_rejected() -> None:
    llm = FakeLLM(["The odds favour New Zealand."])
    result = await _service(llm).ask(
        AskRequest(match_id=THRILLER, ball_index=230, question="Who is winning this?")
    )
    assert result.source == "template"


@pytest.mark.anyio
async def test_context_never_runs_ahead_of_the_fan() -> None:
    service = _service(FakeLLM([GOOD]))
    for index in (200, 203, 205, 230, 233):
        ctx, position = await service.context(THRILLER, index)
        assert int(position) <= index
        assert ctx.state.ball is not None and ctx.state.ball.i == int(position)
        assert all(m.i <= index for m in ctx.moments)
    # A moment the fan has just seen pulls the position forward to include it.
    timeline = await get_match_service().get_timeline(THRILLER)
    assert timeline is not None
    moment_i = timeline.moments[-2].i
    _, position = await service.context(THRILLER, moment_i)
    assert int(position) == moment_i


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.mark.anyio
async def test_position_never_rounds_back_into_the_first_innings() -> None:
    service = _service(FakeLLM([GOOD]))
    timeline = await get_match_service().get_timeline(THRILLER)
    assert timeline is not None
    start = timeline.chase[0].i
    assert start % 6 != 0  # the bug only shows when the chase does not start on a bucket edge
    ctx, position = await service.context(THRILLER, start)
    assert int(position) >= start and ctx.state.innings == 2


@pytest.mark.anyio
async def test_final_ball_is_not_rounded_and_the_brief_tells_how_it_ended() -> None:
    service = _service(FakeLLM([GOOD]))
    timeline = await get_match_service().get_timeline(THRILLER)
    assert timeline is not None
    end = timeline.chase[-1].i
    ctx, position = await service.context(THRILLER, end)
    assert int(position) == end and ctx.state.finished
    facts = ctx.facts()
    assert "result" in facts
    assert "past tense" in catchup_prompt(facts) and "from here" not in catchup_prompt(facts)
    mid, _ = await service.context(THRILLER, timeline.chase[0].i)
    assert "from here" in catchup_prompt(mid.facts())


@pytest.mark.anyio
async def test_facts_say_when_and_where_and_the_template_answers_it() -> None:
    ctx, _ = await _service(FakeLLM([GOOD])).context(THRILLER, 230)
    facts = ctx.facts()
    assert facts["date"] == "27 February 2026"
    assert facts["venue"] == "R Premadasa Stadium, Colombo"  # the city is already in the ground's name
    assert facts["toss"] == "New Zealand won the toss and chose to bat"
    ipl, _ = await _service(FakeLLM([GOOD])).context("replay-1181764", 230)
    assert ipl.facts()["venue"] == "MA Chidambaram Stadium, Chennai"

    llm = FakeLLM([LLMUnavailable("down")])
    result = await _service(llm).ask(
        AskRequest(match_id=THRILLER, ball_index=230, question="When was this match?")
    )
    assert result.answer == "This match was played at R Premadasa Stadium, Colombo on 27 February 2026."


def test_when_line_reads_dates_and_provider_timestamps() -> None:
    assert when_line("2019-05-07") == "7 May 2019"
    assert when_line("2026-12-06T14:00:00") == "6 December 2026, 14:00 GMT"
    assert when_line(None) is None and when_line("soon") is None
