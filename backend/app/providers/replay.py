"""Replay provider: serves the processed Cricsheet matches in data/processed. Always available."""

import json
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path
from typing import Any

from app.engine.narrative import ball_status_line, replay_teaser
from app.engine.tension import tension_label
from app.models import (
    BallState,
    Capabilities,
    FirstInningsSummary,
    LiveState,
    MatchInfo,
    MatchStatus,
    MatchSummary,
    Moment,
    Team,
    Toss,
)
from app.providers.base import MatchNotFound, MatchProvider, MatchTimeline, PlayerRecord

DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "processed"


@dataclass
class ReplayMatch:
    raw: dict[str, Any]

    @property
    def id(self) -> str:
        return str(self.raw["id"])

    @cached_property
    def teams(self) -> list[Team]:
        return [Team.model_validate(t) for t in self.raw["teams"]]

    @cached_property
    def timeline(self) -> MatchTimeline:
        return MatchTimeline(
            first_innings=[BallState.model_validate(b) for b in self.raw["first_innings_balls"]],
            chase=[BallState.model_validate(b) for b in self.raw["timeline"]],
            moments=[Moment.model_validate(m) for m in self.raw["moments"]],
        )

    def ball_at(self, ball_index: int | None) -> BallState:
        balls = self.timeline.all_balls
        if ball_index is None:
            return self.timeline.chase[0]
        return balls[max(0, min(ball_index, len(balls) - 1))]


class ReplayProvider(MatchProvider):
    name = "replay"
    capabilities = Capabilities(ball_by_ball=True, live=False)

    def __init__(self, data_dir: Path = DATA_DIR) -> None:
        self._data_dir = data_dir

    @cached_property
    def _matches(self) -> dict[str, ReplayMatch]:
        index = json.loads((self._data_dir / "index.json").read_text(encoding="utf-8"))
        matches = {}
        for entry in index:
            raw = json.loads((self._data_dir / f"{entry['id']}.json").read_text(encoding="utf-8"))
            matches[entry["id"]] = ReplayMatch(raw)
        return matches

    @cached_property
    def _photos(self) -> dict[str, str | None]:
        path = self._data_dir / "players.json"
        if not path.exists():
            return {}
        return {pid: p.get("photo") for pid, p in json.loads(path.read_text(encoding="utf-8")).items()}

    def owns(self, match_id: str) -> bool:
        return match_id in self._matches

    def _match(self, match_id: str) -> ReplayMatch:
        try:
            return self._matches[match_id]
        except KeyError:
            raise MatchNotFound(match_id) from None

    async def get_players(self, match_id: str) -> list[PlayerRecord]:
        return [
            PlayerRecord(
                id=p["id"],
                name=p["name"],
                team=p["team"],
                role=p["role"],
                color=p["color"],
                photo=self._photos.get(p["id"]),
            )
            for p in self._match(match_id).raw["players"]
        ]

    def _summary(self, m: ReplayMatch) -> MatchSummary:
        chase = m.timeline.chase
        peak = max(chase, key=lambda b: b.tension)
        return MatchSummary(
            id=m.id,
            tournament=m.raw["tournament"],
            status="replay",
            teams=m.teams,
            status_line=replay_teaser(peak.tension, peak.over, len(m.timeline.moments)),
            tension=peak.tension,
            tension_label=tension_label(peak.tension),
            coverage="ball",
            starts_at=m.raw["date"],
        )

    async def list_matches(self, status: MatchStatus | None = None) -> list[MatchSummary]:
        if status not in (None, "replay"):
            return []
        return [self._summary(m) for m in self._matches.values()]

    async def get_match_info(self, match_id: str) -> MatchInfo:
        m = self._match(match_id)
        raw = m.raw
        summary = self._summary(m)
        return MatchInfo(
            **summary.model_dump(),
            venue=raw.get("venue"),
            city=raw.get("city"),
            format=raw.get("format", "T20"),
            toss=Toss.model_validate(raw["toss"]),
            series=raw.get("season") or None,
            target=raw["target"],
            batting_first=raw["batting_first"],
            chasing=raw["chasing"],
            first_innings=FirstInningsSummary.model_validate(raw["first_innings"]),
            capabilities=self.capabilities,
            first_ball_index=m.timeline.chase[0].i,
            last_ball_index=m.timeline.chase[-1].i,
        )

    async def get_state(self, match_id: str, ball_index: int | None = None) -> LiveState:
        m = self._match(match_id)
        ball = m.ball_at(ball_index)
        batting = m.raw["chasing"] if ball.innings == 2 else m.raw["batting_first"]
        latest = next((mo for mo in reversed(m.timeline.moments) if mo.i <= ball.i), None)
        return LiveState(
            match_id=match_id,
            status="replay",
            coverage="ball",
            innings=ball.innings,
            batting=batting,
            score=ball.score,
            wickets=ball.wickets,
            overs=ball.over,
            target=ball.target,
            needed=ball.needed,
            balls_left=ball.balls_left,
            rrr=ball.rrr,
            crr=ball.crr,
            win_prob=ball.win_prob,
            tension=ball.tension,
            tension_label=tension_label(ball.tension),
            status_line=ball_status_line(ball, batting),
            ball=ball,
            latest_moment=latest,
            finished=ball.i == m.timeline.chase[-1].i,
        )

    async def get_timeline(self, match_id: str) -> MatchTimeline:
        return self._match(match_id).timeline
