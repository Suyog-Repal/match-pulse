"""The compact, fact-only payload the storyteller sees. Never the whole timeline."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from app.engine.moments import pct
from app.models import BallState, LiveState, MatchInfo, Moment

RECENT_BALLS = 12
MAX_MOMENTS = 5


def when_line(starts_at: str | None) -> str | None:
    """ "2019-05-07" -> "7 May 2019"; a provider timestamp also gets its GMT start time."""
    if not starts_at:
        return None
    try:
        moment = datetime.fromisoformat(starts_at.removesuffix("Z"))
    except ValueError:
        return None
    day = f"{moment.day} {moment:%B %Y}"
    return day if len(starts_at) <= 10 else f"{day}, {moment:%H:%M} GMT"


def where_line(venue: str | None, city: str | None) -> str | None:
    """The ground with its city, unless the ground's name already carries it."""
    if venue and city and city.lower() not in venue.lower():
        return f"{venue}, {city}"
    return venue or city


@dataclass(frozen=True)
class StoryContext:
    info: MatchInfo
    state: LiveState
    recent: list[BallState] = field(default_factory=list)
    moments: list[Moment] = field(default_factory=list)

    def team_name(self, code: str | None) -> str:
        return next((t.name for t in self.info.teams if t.code == code), code or "")

    @property
    def batting_name(self) -> str:
        return self.team_name(self.state.batting)

    @property
    def first_innings_line(self) -> str | None:
        fi = self.info.first_innings
        if fi is None:
            return None
        line = f"{self.team_name(fi.team)} made {fi.score}/{fi.wickets} in {fi.overs} overs"
        tops = [f"{b.name} {b.line}" for b in fi.top_batters[:2]] + [
            f"{b.name} {b.line}" for b in fi.top_bowlers[:1]
        ]
        return f"{line} ({'; '.join(tops)})" if tops else line

    @property
    def result_line(self) -> str | None:
        s = self.state
        if not s.finished or s.needed is None:
            return None
        chasing = self.batting_name
        if s.needed <= 0:
            return f"{chasing} won by {10 - s.wickets} wickets"
        if s.needed == 1:
            return "The match was tied"
        defending = self.team_name(self.info.batting_first)
        return f"{defending} won by {s.needed - 1} runs"

    def facts(self) -> dict[str, Any]:
        s = self.state
        now: dict[str, Any] = {
            "batting": self.batting_name,
            "innings": (
                f"second innings: {self.batting_name} are chasing"
                if s.innings == 2
                else f"first innings: {self.batting_name} are batting first and setting a target; "
                "there is no chase yet"
            ),
            "score": f"{s.score}/{s.wickets}",
            "overs": s.overs,
            "win_probability_batting_side": pct(s.win_prob),
            "tension": f"{round(s.tension)} out of 100 ({s.tension_label})",
        }
        if s.target is not None:
            now.update({"target": s.target, "needed": s.needed, "balls_left": s.balls_left})
        if s.rrr is not None:
            now["required_rate"] = s.rrr
        if s.crr is not None:
            now["current_rate"] = s.crr
        if s.ball is not None:
            now["batters"] = [
                f"{b.name} {b.runs}{'' if b.out else '*'} ({b.balls}){' on strike' if b.on_strike else ''}"
                for b in s.ball.batters
                if not b.out
            ]
            bw = s.ball.bowler
            now["bowler"] = f"{bw.name} {bw.overs}-{bw.runs}-{bw.wickets}"

        info = self.info
        facts: dict[str, Any] = {
            "match": f"{info.teams[0].name} vs {info.teams[1].name}, {info.tournament}",
            "coverage": "ball by ball" if s.coverage == "ball" else "score updates only",
            "now": now,
        }
        for key, value in (("date", when_line(info.starts_at)), ("venue", where_line(info.venue, info.city))):
            if value:
                facts[key] = value
        if info.toss is not None:
            choice = "bat" if info.toss.decision.lower().startswith("bat") else "bowl"
            facts["toss"] = f"{self.team_name(info.toss.winner)} won the toss and chose to {choice}"
        if self.first_innings_line and s.innings == 2:
            facts["first_innings"] = self.first_innings_line
        if self.recent:
            facts["recent_balls"] = " ".join(f"{b.over}:{b.event}" for b in self.recent[-RECENT_BALLS:])
        if self.moments:
            facts["key_moments_so_far"] = [
                {"over": m.over, "what": m.alert.en, "facts": m.facts[:3]}
                for m in self.moments[-MAX_MOMENTS:]
            ]
        if self.result_line:
            facts["result"] = self.result_line
        return facts
