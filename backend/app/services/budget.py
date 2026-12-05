"""Daily hit budget per live provider, kept in the shared cache (Redis makes it shared across workers)."""

import datetime as dt
from dataclasses import dataclass

from app.providers.base import ProviderError
from app.services.cache import Cache

COUNTER_TTL = 2 * 24 * 3600.0
LOW_BUDGET_SHARE = 0.3  # below this share of the budget, cache lifetimes stretch to last the day


class BudgetExhausted(ProviderError):
    def __init__(self, provider: str) -> None:
        super().__init__(f"Daily hit budget for {provider} is used up")


def _today() -> str:
    return dt.datetime.now(dt.UTC).date().isoformat()


def seconds_left_today() -> float:
    now = dt.datetime.now(dt.UTC)
    midnight = dt.datetime.combine(now.date() + dt.timedelta(days=1), dt.time(), tzinfo=dt.UTC)
    return (midnight - now).total_seconds()


@dataclass
class HitBudget:
    cache: Cache
    provider: str
    daily_limit: int

    @property
    def _key(self) -> str:
        return f"budget:{self.provider}:{_today()}"

    async def used(self) -> int:
        value = await self.cache.get(self._key)
        return int(value) if value is not None else 0

    async def remaining(self) -> int:
        return max(0, self.daily_limit - await self.used())

    async def spend(self) -> None:
        used = await self.used()
        if used >= self.daily_limit:
            raise BudgetExhausted(self.provider)
        await self.cache.set(self._key, used + 1, COUNTER_TTL)

    async def sync(self, hits_today: int) -> None:
        """Adopt the provider's own count when it is higher (other clients may share the key)."""
        if hits_today > await self.used():
            await self.cache.set(self._key, hits_today, COUNTER_TTL)

    async def stretch_ttl(self, ttl: float) -> float:
        """When the budget runs low, spread the remaining hits over the rest of the day."""
        remaining = await self.remaining()
        if remaining > self.daily_limit * LOW_BUDGET_SHARE:
            return ttl
        return max(ttl, seconds_left_today() / max(1, remaining))
