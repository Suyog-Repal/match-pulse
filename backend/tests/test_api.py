"""Smoke tests for every endpoint using the committed replay data and no API keys."""

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from tests.conftest import DULL, THRILLER


def test_list_matches_sorted_hottest_first(client: TestClient) -> None:
    matches = client.get("/v1/matches").json()
    assert len(matches) >= 3
    tensions = [m["tension"] for m in matches]
    assert tensions == sorted(tensions, reverse=True)
    assert all(m["status"] == "replay" and m["coverage"] == "ball" for m in matches)
    dull = next(m for m in matches if m["id"] == DULL)
    assert dull["status_line"] == "Quiet one. Safe to skip"
    assert client.get("/v1/matches", params={"status": "live"}).json() == []
    assert client.get("/v1/matches", params={"status": "nonsense"}).status_code == 422


def test_match_info(client: TestClient) -> None:
    info = client.get(f"/v1/matches/{THRILLER}").json()
    assert info["capabilities"] == {"ball_by_ball": True, "live": False}
    assert info["target"] == 160
    assert info["first_innings"]["overs"] == "20"
    assert info["first_ball_index"] < info["last_ball_index"]
    assert [t["code"] for t in info["teams"]] == ["NZ", "ENG"]


def test_unknown_match_is_404_with_error_shape(client: TestClient) -> None:
    for path in ["", "/state", "/timeline", "/players"]:
        response = client.get(f"/v1/matches/replay-0{path}")
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "match_not_found"


def test_state_follows_ball_index(client: TestClient) -> None:
    info = client.get(f"/v1/matches/{THRILLER}").json()
    start = client.get(f"/v1/matches/{THRILLER}/state").json()
    assert start["ball"]["i"] == info["first_ball_index"]
    late = client.get(f"/v1/matches/{THRILLER}/state", params={"ball_index": 230}).json()
    assert late["innings"] == 2 and late["batting"] == "ENG"
    assert late["status_line"] == f"Need {late['needed']} off {late['balls_left']}"
    assert late["latest_moment"]["i"] <= 230
    end = client.get(f"/v1/matches/{THRILLER}/state", params={"ball_index": info["last_ball_index"]}).json()
    assert end["finished"] and end["needed"] == 0
    assert client.get(f"/v1/matches/{THRILLER}/state", params={"ball_index": -1}).status_code == 422


def test_timeline(client: TestClient) -> None:
    timeline = client.get(f"/v1/matches/{THRILLER}/timeline").json()
    assert len(timeline["balls"]) > 100
    assert {m["kind"] for m in timeline["moments"]} >= {"swing", "final-over"}
    assert all(m["alert"]["hindi"] for m in timeline["moments"])
    first = timeline["first_innings"]
    assert {b["innings"] for b in first} == {1} and first[-1]["i"] < timeline["balls"][0]["i"]


def test_players(client: TestClient) -> None:
    body = client.get(f"/v1/matches/{THRILLER}/players", params={"ball_index": 230}).json()
    assert body["coverage"] == "ball"
    assert body["key_duel"]["batter"] and body["key_duel"]["insight"]
    tags = [p["tag"] for p in body["players"] if p["tag"]]
    assert sorted(tags) == ["Bowling", "Non-striker", "On strike"]
    assert len(body["players"]) == 22
    assert max(p["impact"] for p in body["players"]) == 100.0
    assert all(p["insight"] for p in body["players"])
    assert all(p["photo"] is None or p["photo"].startswith("https://") for p in body["players"])


@pytest.mark.parametrize("language", ["english", "hinglish", "hindi"])
@pytest.mark.parametrize("tone", ["hype", "calm", "beginner"])
def test_catchup_without_llm_uses_templates(client: TestClient, language: str, tone: str) -> None:
    body = {"match_id": THRILLER, "ball_index": 230, "language": language, "tone": tone}
    response = client.post("/v1/ai/catchup", json=body)
    assert response.status_code == 200
    data = response.json()
    assert data["source"] == "template"
    assert data["started"] and data["turning_point"] and data["watch_for"]


def test_explain_and_ask_without_llm(client: TestClient) -> None:
    explain = client.post(
        "/v1/ai/explain", json={"match_id": THRILLER, "ball_index": 230, "term": "Powerplay"}
    )
    assert explain.status_code == 200 and "6 overs" in explain.json()["answer"]
    for question, expected in [
        ("Should I start watching?", "Tension"),
        ("Who is winning this?", "%"),
        ("What just changed?", "Over"),
        ("What did the captain eat?", "I do not have that yet"),
    ]:
        answer = client.post(
            "/v1/ai/ask", json={"match_id": THRILLER, "ball_index": 230, "question": question}
        )
        assert answer.status_code == 200
        assert expected in answer.json()["answer"], question


def test_ai_input_validation(client: TestClient) -> None:
    too_long = client.post("/v1/ai/ask", json={"match_id": THRILLER, "question": "x" * 201})
    assert too_long.status_code == 422
    assert too_long.json()["error"]["code"] == "invalid_request"
    bad_language = client.post("/v1/ai/catchup", json={"match_id": THRILLER, "language": "klingon"})
    assert bad_language.status_code == 422
    missing = client.post("/v1/ai/ask", json={"match_id": "replay-0", "question": "hi"})
    assert missing.status_code == 404


def test_ai_rate_limit(client: TestClient) -> None:
    get_settings().ai_rate_limit = "2/minute"
    body = {"match_id": THRILLER, "question": "Who is winning this?"}
    codes = [client.post("/v1/ai/ask", json=body).status_code for _ in range(3)]
    assert codes == [200, 200, 429]
    assert client.post("/v1/ai/ask", json=body).json()["error"]["code"] == "rate_limited"
