"""LLM provider interface plus the Groq implementation (OpenAI-compatible chat completions)."""

from functools import lru_cache
from typing import Literal, Protocol

import httpx

from app.config import Settings, get_settings

Tier = Literal["fast", "smart"]


class LLMUnavailable(Exception):
    """No provider configured, or the call failed or timed out."""


class LLMRateLimited(LLMUnavailable):
    """The provider's rate limit was hit; worth retrying later (offline scripts wait, the API falls back)."""


class LLMBadOutput(ValueError):
    """The provider rejected its own malformed output (for example invalid JSON); a retry may succeed."""


class LLMProvider(Protocol):
    async def complete(
        self, *, system: str, user: str, tier: Tier, json_mode: bool, max_tokens: int
    ) -> str: ...


class DisabledLLM:
    async def complete(self, *, system: str, user: str, tier: Tier, json_mode: bool, max_tokens: int) -> str:
        raise LLMUnavailable("No LLM configured")


def _reasoning_params(model: str) -> dict[str, object]:
    """Keep reasoning models fast and keep their reasoning out of the answer text."""
    if model.startswith("openai/gpt-oss"):
        return {"include_reasoning": False, "reasoning_effort": "low"}
    if model.startswith("qwen/"):
        return {"reasoning_effort": "none"}
    return {}


class GroqLLM:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def _client(self) -> httpx.AsyncClient:
        # A client per call: pooled connections are bound to one event loop, and calls are rare and cached.
        return httpx.AsyncClient(
            base_url=self._settings.groq_base_url,
            headers={"Authorization": f"Bearer {self._settings.groq_api_key}"},
            timeout=self._settings.llm_timeout_seconds,
        )

    async def complete(self, *, system: str, user: str, tier: Tier, json_mode: bool, max_tokens: int) -> str:
        model = self._settings.groq_model_fast if tier == "fast" else self._settings.groq_model_smart
        body: dict[str, object] = {
            "model": model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "temperature": 0.6,
            "max_completion_tokens": max_tokens,
            **_reasoning_params(model),
        }
        if json_mode:
            body["response_format"] = {"type": "json_object"}
        try:
            async with self._client() as client:
                response = await client.post("/chat/completions", json=body)
        except httpx.HTTPError as exc:  # includes timeouts
            raise LLMUnavailable(f"{exc.__class__.__name__} from {model}") from exc
        if response.status_code == 429:
            raise LLMRateLimited(f"rate limited by {model}")
        if response.status_code == 400 and "json_validate_failed" in response.text:
            raise LLMBadOutput(f"{model} produced invalid JSON")
        if response.status_code != 200:
            raise LLMUnavailable(f"HTTP {response.status_code} from {model}: {response.text[:200]}")
        try:
            content = response.json()["choices"][0]["message"]["content"]
        except (KeyError, IndexError, ValueError) as exc:
            raise LLMUnavailable(f"Unexpected payload from {model}") from exc
        if not isinstance(content, str) or not content.strip():
            raise LLMUnavailable(f"Empty answer from {model}")
        return content.strip()


@lru_cache
def get_llm() -> LLMProvider:
    settings = get_settings()
    return GroqLLM(settings) if settings.llm_enabled else DisabledLLM()
