"""The one door to live providers' HTTP APIs: TTL cache per endpoint, daily budget, stale fallback.

A fresh cached copy is returned without a hit. Otherwise the budget is charged and the provider called;
if that fails for any reason (budget used up, network, provider error) the last good copy is served
with stale=True. Only when there has never been a good copy does the error reach the caller.
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

import httpx

from app.providers.base import ProviderError
from app.services.budget import HitBudget
from app.services.cache import Cache

log = logging.getLogger("matchpulse.live")
HTTP_TIMEOUT_SECONDS = 8.0


@dataclass(frozen=True)
class FetchResult:
    data: Any
    stale: bool


def default_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS, headers={"User-Agent": "MatchPulse/0.1"})


class LiveFetcher:
    def __init__(
        self,
        cache: Cache,
        budgets: dict[str, HitBudget],
        client_factory: Callable[[], httpx.AsyncClient] = default_client,
    ) -> None:
        self.cache = cache
        self._budgets = budgets
        self._client_factory = client_factory

    def budget(self, provider: str) -> HitBudget | None:
        return self._budgets.get(provider)

    async def get_json(
        self,
        provider: str,
        cache_key: str,
        url: str,
        params: dict[str, Any],
        ttl: float,
        validate: Callable[[Any], None],
    ) -> FetchResult:
        """`validate` raises ProviderError when the payload reports a failure (bad key, quota...)."""
        key = f"live:{provider}:{cache_key}"
        fresh = await self.cache.get(key)
        if fresh is not None:
            return FetchResult(fresh, stale=False)
        budget = self._budgets.get(provider)
        try:
            if budget is not None:
                await budget.spend()
                ttl = await budget.stretch_ttl(ttl)
            data = await self._request(provider, url, params)
            validate(data)
        except ProviderError as exc:
            stale = await self.cache.get_stale(key)
            if stale is not None:
                log.info("%s %s: serving stale copy (%s)", provider, cache_key, exc)
                return FetchResult(stale, stale=True)
            raise
        await self.cache.set(key, data, ttl)
        return FetchResult(data, stale=False)

    async def _request(self, provider: str, url: str, params: dict[str, Any]) -> Any:
        try:
            async with self._client_factory() as client:
                response = await client.get(url, params=params)
        except httpx.HTTPError as exc:
            raise ProviderError(f"{provider} unreachable: {exc.__class__.__name__}") from exc
        if response.status_code != 200:
            raise ProviderError(f"{provider} returned HTTP {response.status_code}")
        try:
            return response.json()
        except ValueError as exc:
            raise ProviderError(f"{provider} returned invalid JSON") from exc
