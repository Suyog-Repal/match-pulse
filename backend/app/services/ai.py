"""AI storytelling: fact payload, guarded LLM call, cache, and template fallback."""

import hashlib
import json
import logging
from collections.abc import Awaitable, Callable
from functools import lru_cache
from typing import Any, TypeVar

from app.llm.client import LLMBadOutput, LLMProvider, LLMUnavailable, Tier, get_llm
from app.llm.context import StoryContext
from app.llm.fallback import ask_fallback, catchup_fallback, explain_fallback, glossary_definition
from app.llm.guard import GuardRejected, guarded
from app.llm.prompts import ask_prompt, catchup_prompt, explain_prompt, system_prompt, with_language
from app.models import (
    AnswerResponse,
    AskRequest,
    CatchupRequest,
    CatchupResponse,
    ExplainRequest,
    Language,
    Tone,
)
from app.services.cache import Cache, get_cache
from app.services.matches import MatchService, get_match_service

log = logging.getLogger("matchpulse.ai")

CACHE_BUCKET_BALLS = 6
REPLAY_TTL = 24 * 3600.0
LIVE_TTL = 90.0
FALLBACK_TTL = 30.0  # retry the LLM soon after a failure
CATCHUP_WORDS, ANSWER_WORDS = 40, 70

ResponseT = TypeVar("ResponseT", CatchupResponse, AnswerResponse)


class StoryService:
    def __init__(self, matches: MatchService, llm: LLMProvider, cache: Cache) -> None:
        self._matches = matches
        self._llm = llm
        self._cache = cache

    async def context(self, match_id: str, ball_index: int | None) -> tuple[StoryContext, str]:
        """Fact context at the fan's position, plus the position part of the cache key.

        The position is rounded down to a 6-ball bucket (never forward, so no spoilers), then moved up to
        the latest moment the fan has already seen, so "what just changed" is never out of date.
        """
        info = await self._matches.get_match_info(match_id)
        timeline = await self._matches.get_timeline(match_id)
        if timeline is None:
            state = await self._matches.get_state(match_id)
            moments = [state.latest_moment] if state.latest_moment else []
            score_key = f"{state.innings}:{state.score}/{state.wickets}:{state.overs}"
            return StoryContext(info=info, state=state, moments=moments), score_key

        if ball_index is None:
            current = (await self._matches.get_state(match_id)).ball
            ball_index = current.i if current else timeline.chase[-1].i
        # Buckets count from the chase's first ball, so rounding down never lands in the first innings.
        # The last ball is never rounded: once the match is over, the result is no spoiler.
        start, end = timeline.chase[0].i, timeline.chase[-1].i
        if ball_index >= end:
            bucket = end
        else:
            bucket = start + max(ball_index - start, 0) // CACHE_BUCKET_BALLS * CACHE_BUCKET_BALLS
        seen_moments = [m.i for m in timeline.moments if m.i <= ball_index]
        position = max([bucket, *seen_moments])
        state = await self._matches.get_state(match_id, position)
        recent = [b for b in timeline.all_balls if b.i <= position]
        moments = [m for m in timeline.moments if m.i <= position]
        return StoryContext(info=info, state=state, recent=recent, moments=moments), str(position)

    async def _cached(
        self,
        key_parts: list[Any],
        live: bool,
        produce: Callable[[], Awaitable[ResponseT]],
        model: type[ResponseT],
    ) -> ResponseT:
        key = "ai:" + hashlib.sha1(json.dumps(key_parts, ensure_ascii=False).encode()).hexdigest()
        hit = await self._cache.get(key)
        if hit is not None:
            return model.model_validate(hit)
        result = await produce()
        ttl = FALLBACK_TTL if result.source == "template" else (LIVE_TTL if live else REPLAY_TTL)
        await self._cache.set(key, result.model_dump(), ttl)
        return result

    async def _complete_text(
        self,
        system: str,
        user: str,
        tier: Tier,
        facts_text: str,
        max_words: int,
        language: Language,
        attempts: int = 2,
    ) -> str:
        for attempt in range(attempts):
            raw = await self._llm.complete(
                system=system, user=user, tier=tier, json_mode=False, max_tokens=400
            )
            try:
                return guarded(raw, facts_text, max_words, language)
            except GuardRejected as exc:
                log.info("guard rejected answer (attempt %d): %s", attempt + 1, exc)
                if attempt == attempts - 1:
                    raise
        raise GuardRejected("no attempts")

    async def catchup(self, req: CatchupRequest) -> CatchupResponse:
        ctx, position = await self.context(req.match_id, req.ball_index)

        async def produce() -> CatchupResponse:
            facts = ctx.facts()
            facts_text = json.dumps(facts, ensure_ascii=False)
            system = system_prompt(req.language, req.tone, CATCHUP_WORDS * 3)
            for _ in range(2):  # one retry for malformed JSON or a guard rejection
                try:
                    raw = await self._llm.complete(
                        system=system,
                        user=with_language(catchup_prompt(facts), req.language),
                        tier="smart",
                        json_mode=True,
                        max_tokens=700,
                    )
                    data = json.loads(raw)
                    lang = req.language
                    return CatchupResponse(
                        started=guarded(str(data["started"]), facts_text, CATCHUP_WORDS, lang),
                        turning_point=guarded(str(data["turning_point"]), facts_text, CATCHUP_WORDS, lang),
                        watch_for=guarded(str(data["watch_for"]), facts_text, CATCHUP_WORDS, lang),
                        source="ai",
                    )
                except LLMUnavailable as exc:
                    log.warning("LLM unavailable for catch-up: %s", exc)
                    break
                except (
                    ValueError,
                    KeyError,
                    TypeError,
                ) as exc:  # JSON errors and GuardRejected are ValueErrors
                    log.info("catch-up answer rejected: %s", exc)
                    continue
            return catchup_fallback(ctx, req.language)

        return await self._cached(
            ["catchup", req.match_id, position, req.language, req.tone, ""],
            ctx.state.status == "live",
            produce,
            CatchupResponse,
        )

    async def _answer(
        self,
        route: str,
        match_id: str,
        ball_index: int | None,
        language: Language,
        tone: Tone,
        text: str,
        tier: Tier,
        build_user: Callable[[dict[str, Any]], str],
        extra_facts: str,
        fallback: Callable[[StoryContext], AnswerResponse],
    ) -> AnswerResponse:
        ctx, position = await self.context(match_id, ball_index)

        async def produce() -> AnswerResponse:
            facts = ctx.facts()
            facts_text = json.dumps(facts, ensure_ascii=False) + extra_facts
            try:
                answer = await self._complete_text(
                    system_prompt(language, tone, ANSWER_WORDS),
                    with_language(build_user(facts), language),
                    tier,
                    facts_text,
                    ANSWER_WORDS,
                    language,
                )
                return AnswerResponse(answer=answer, source="ai")
            except (LLMUnavailable, LLMBadOutput, GuardRejected) as exc:
                log.info("%s fell back to template: %s", route, exc)
                return fallback(ctx)

        return await self._cached(
            [route, match_id, position, language, tone, text.strip().lower()],
            ctx.state.status == "live",
            produce,
            AnswerResponse,
        )

    async def explain(self, req: ExplainRequest) -> AnswerResponse:
        definition = glossary_definition(req.term)
        return await self._answer(
            "explain",
            req.match_id,
            req.ball_index,
            req.language,
            req.tone,
            req.term,
            "fast",
            lambda facts: explain_prompt(facts, req.term, definition),
            f" {req.term} {definition or ''}",
            lambda ctx: explain_fallback(req.term, ctx, req.language),
        )

    async def ask(self, req: AskRequest) -> AnswerResponse:
        return await self._answer(
            "ask",
            req.match_id,
            req.ball_index,
            req.language,
            req.tone,
            req.question,
            "smart",
            lambda facts: ask_prompt(facts, req.question),
            f" {req.question}",
            lambda ctx: ask_fallback(req.question, ctx, req.language),
        )


@lru_cache
def get_story_service() -> StoryService:
    return StoryService(get_match_service(), get_llm(), get_cache())
