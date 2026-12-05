"""The committed replay files are valid and tell the story we picked them for."""

import json
from pathlib import Path
from typing import Any

from app.models import BallState, Moment

PROCESSED = Path(__file__).resolve().parent.parent / "data" / "processed"


def _matches() -> dict[str, dict[str, Any]]:
    index = json.loads((PROCESSED / "index.json").read_text(encoding="utf-8"))
    return {
        e["category"]: json.loads((PROCESSED / f"{e['id']}.json").read_text(encoding="utf-8")) for e in index
    }


def test_files_parse_into_models() -> None:
    for match in _matches().values():
        states = [BallState.model_validate(s) for s in match["timeline"]]
        assert states and all(s.innings == 2 for s in states)
        assert [s.i for s in states] == list(range(states[0].i, states[0].i + len(states)))
        for m in match["moments"]:
            moment = Moment.model_validate(m)
            assert moment.alert.en and moment.alert.hinglish and moment.alert.hindi
            assert moment.facts


def test_thriller_beats_dull() -> None:
    matches = _matches()
    thriller, dull = matches["thriller"], matches["dull"]
    assert len(thriller["moments"]) >= 4
    assert len(dull["moments"]) == 0
    assert max(s["tension"] for s in thriller["timeline"]) >= 70
    assert max(s["tension"] for s in dull["timeline"]) < 40
