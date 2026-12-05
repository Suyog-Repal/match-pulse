import pytest

from app.llm.guard import GuardRejected, check, check_language, clean, guarded
from app.services.cache import MemoryCache

FACTS = '{"score": "131/6", "needed": 29, "balls_left": 22, "required_rate": 7.91, "win": "48%"}'


def test_numbers_must_come_from_facts() -> None:
    check("29 needed off 22 at 7.91 an over, score 131/6, 48% chance", FACTS)
    check("Required rate about 7.9", FACTS)  # rounding is fine
    check("2 wickets in 7 balls", FACTS)  # small counts are always allowed
    with pytest.raises(GuardRejected):
        check("They need 35 off 22", FACTS)
    with pytest.raises(GuardRejected):
        check("२५ रन चाहिए", FACTS)  # Devanagari digits are checked too


def test_banned_language() -> None:
    for text in ["Great odds here", "Pick him for your fantasy team", "Place a bet"]:
        with pytest.raises(GuardRejected):
            check(text, FACTS)


def test_clean_strips_emojis_hashtags_and_trims() -> None:
    assert clean("Big over! \U0001f525 #INDvAUS", 20) == "Big over!"
    long = "One two three. " * 20
    assert len(clean(long, 10).split()) <= 10


def test_language_checks() -> None:
    check_language("England need 29 off 22.", "english")
    check_language("England ko 22 balls mein 29 chahiye.", "hinglish")
    check_language("इंग्लैंड को 22 गेंदों में 29 रन चाहिए।", "hindi")
    with pytest.raises(GuardRejected):
        check_language("England need 29 off 22.", "hinglish")
    with pytest.raises(GuardRejected):
        check_language("England need 29 off 22.", "hindi")
    with pytest.raises(GuardRejected):
        guarded("", FACTS, 10)


@pytest.mark.anyio
async def test_memory_cache_keeps_a_stale_copy() -> None:
    cache = MemoryCache()
    await cache.set("k", {"v": 1}, ttl=-1)  # already expired
    assert await cache.get("k") is None
    assert await cache.get_stale("k") == {"v": 1}
    await cache.set("k", {"v": 2}, ttl=60)
    assert await cache.get("k") == {"v": 2}


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"
