"""Reads Cricsheet JSON (format 1.x, https://cricsheet.org/format/json/) into normalised deliveries."""

import json
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.models import Delivery, Dismissal

RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"
ARCHIVES = ("t20s", "ipl", "it20s")


@dataclass(frozen=True)
class Innings:
    team: str
    deliveries: list[Delivery]
    target_runs: int | None
    target_balls: int | None


@dataclass(frozen=True)
class CricsheetMatch:
    match_id: str
    archive: str
    info: dict[str, Any]
    innings: list[Innings]

    @property
    def is_clean_t20(self) -> bool:
        """Two full 20-over innings, a winner, no D/L method, no super over."""
        outcome = self.info.get("outcome", {})
        return (
            self.info.get("overs") == 20
            and self.info.get("balls_per_over", 6) == 6
            and len(self.innings) == 2
            and "winner" in outcome
            and "method" not in outcome
            and "eliminator" not in outcome
            and self.innings[1].target_runs is not None
            and self.innings[1].target_balls == 120
        )


def _delivery(over_no: int, raw: dict[str, Any]) -> Delivery:
    extras = raw.get("extras", {})
    dismissal = None
    wickets = raw.get("wickets") or []
    if wickets:
        w = wickets[0]
        dismissal = Dismissal(
            player_out=w["player_out"],
            kind=w["kind"],
            fielders=[f["name"] for f in w.get("fielders", []) if "name" in f],
        )
    return Delivery(
        over_no=over_no,
        striker=raw["batter"],
        non_striker=raw["non_striker"],
        bowler=raw["bowler"],
        batter_runs=raw["runs"]["batter"],
        extras=raw["runs"]["extras"],
        wides=extras.get("wides", 0),
        noballs=extras.get("noballs", 0),
        dismissal=dismissal,
    )


def load_match(path: Path, archive: str) -> CricsheetMatch:
    data = json.loads(path.read_text(encoding="utf-8"))
    innings: list[Innings] = []
    for inn in data.get("innings", []):
        if inn.get("super_over"):
            continue
        deliveries = [
            _delivery(over["over"], raw) for over in inn.get("overs", []) for raw in over["deliveries"]
        ]
        target = inn.get("target")
        innings.append(
            Innings(
                team=inn["team"],
                deliveries=deliveries,
                target_runs=target.get("runs") if target else None,
                target_balls=int(target["overs"] * 6) if target and "overs" in target else None,
            )
        )
    # Older files omit "target": derive it from the first innings.
    if len(innings) == 2 and innings[1].target_runs is None and data["info"].get("overs") == 20:
        first_total = sum(d.total for d in innings[0].deliveries)
        innings[1] = Innings(innings[1].team, innings[1].deliveries, first_total + 1, 120)
    return CricsheetMatch(path.stem, archive, data["info"], innings)


def iter_matches(archives: tuple[str, ...] = ARCHIVES) -> Iterator[CricsheetMatch]:
    for archive in archives:
        folder = RAW_DIR / archive
        for path in sorted(folder.glob("*.json")):
            yield load_match(path, archive)


def find_match(match_id: str) -> CricsheetMatch:
    for archive in ARCHIVES:
        path = RAW_DIR / archive / f"{match_id}.json"
        if path.exists():
            return load_match(path, archive)
    raise FileNotFoundError(
        f"Match {match_id} not found. Download and unzip the Cricsheet archives into "
        f"{RAW_DIR}/<archive>/ (archives: {', '.join(ARCHIVES)})."
    )
