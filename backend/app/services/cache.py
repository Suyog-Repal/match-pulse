"""TTL cache with a stale copy: in-memory by default, Redis (for example Upstash) when REDIS_URL is set.

Every value is also kept as a long-lived "stale" copy so callers can serve old data instead of
failing when a provider is unavailable or its daily budget is spent.
"""

import json
import time
from functools import lru_cache
from typing import Any, Protocol

from cachetools import LRUCache

from app.config import get_settings

STALE_TTL_SECONDS = 24 * 3600


class Cache(Protocol):
    async def get(self, key: str) -> Any | None: ...
    async def get_stale(self, key: str) -> Any | None: ...
    async def set(self, key: str, value: Any, ttl: float) -> None: ...


class MemoryCache:
    def __init__(self, maxsize: int = 4096) -> None:
        self._entries: LRUCache[str, tuple[float, str]] = LRUCache(maxsize=maxsize)

    async def get(self, key: str) -> Any | None:
        entry = self._entries.get(key)
        if entry is None or entry[0] < time.monotonic():
            return None
        return json.loads(entry[1])

    async def get_stale(self, key: str) -> Any | None:
        entry = self._entries.get(key)
        return json.loads(entry[1]) if entry else None

    async def set(self, key: str, value: Any, ttl: float) -> None:
        self._entries[key] = (time.monotonic() + ttl, json.dumps(value))


class RedisCache:
    def __init__(self, url: str) -> None:
        from redis.asyncio import Redis  # optional dependency, imported only when configured

        self._redis = Redis.from_url(url, decode_responses=True)

    async def get(self, key: str) -> Any | None:
        raw = await self._redis.get(f"mp:{key}")
        return json.loads(raw) if raw else None

    async def get_stale(self, key: str) -> Any | None:
        raw = await self._redis.get(f"mp:stale:{key}")
        return json.loads(raw) if raw else None

    async def set(self, key: str, value: Any, ttl: float) -> None:
        raw = json.dumps(value)
        await self._redis.set(f"mp:{key}", raw, ex=max(1, int(ttl)))
        await self._redis.set(f"mp:stale:{key}", raw, ex=STALE_TTL_SECONDS)


@lru_cache
def get_cache() -> Cache:
    url = get_settings().redis_url.strip()
    return RedisCache(url) if url else MemoryCache()
