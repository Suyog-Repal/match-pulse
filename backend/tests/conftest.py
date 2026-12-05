"""Tests never call a real LLM or live provider: env vars override backend/.env."""

import os

os.environ["GROQ_API_KEY"] = ""
os.environ["CRICKETDATA_API_KEY"] = ""
os.environ["SPORTMONKS_API_KEY"] = ""
os.environ["REDIS_URL"] = ""
os.environ["AI_RATE_LIMIT"] = "1000/minute"

from collections.abc import Iterator  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.limiter import limiter  # noqa: E402
from app.main import app  # noqa: E402

THRILLER = "replay-1512767"
DULL = "replay-1444653"


@pytest.fixture
def client() -> Iterator[TestClient]:
    get_settings.cache_clear()
    limiter.reset()
    with TestClient(app) as test_client:
        yield test_client
