"""CricketData.org (formerly CricAPI) provider: score-level live data on the free plan.

Built only on fields shown in the official docs (cricketdata.org/how-to-use-cricket-data-api.aspx):
  GET https://api.cricapi.com/v1/currentMatches?apikey=...&offset=0
  GET https://api.cricapi.com/v1/match_info?apikey=...&offset=0&id=<guid>
  envelope: {"apikey", "data", "status": "success"|"failure", "info": {"hitsToday", "hitsLimit", ...}}
  match:    {"id", "name", "matchType", "status", "venue", "date", "dateTimeGMT", "teams": [..],
             "score": [{"r", "w", "o", "inning": "<Team> Inning 1"}], "series_id", "fantasyEnabled"}
  match_info adds "tossWinner", "tossChoice", "matchWinner".
Ball-by-ball is a paid add-on, so this provider is score-level: no timeline, no player cards.
One currentMatches hit serves the list and the live state of every match; the shared LiveFetcher
caches it, charges the daily budget and serves a stale copy when the budget or the API runs out.
"""

import dataclasses
from typing import Any

from app.engine.narrative import chase_status_line, first_innings_status_line
from app.engine.scorelevel import ScoreHistory, Snapshot, analyse_score, overs_to_balls
from app.engine.state import completed_overs, overs_label
from app.engine.tension import tension_label
from app.llm.fallback import moment_alert
from app.models import (
    Capabilities,
    FirstInningsSummary,
    LiveState,
    MatchInfo,
    MatchStatus,
    MatchSummary,
    Moment,
    Toss,
)
from app.providers.base import MatchNotFound, MatchProvider, MatchTimeline, ProviderError
from app.services.live_fetch import LiveFetcher
from app.teams import team_for

BASE_URL = "https://api.cricapi.com/v1"
ID_PREFIX = "cd-"
LIST_TTL = 60.0
INFO_TTL = 300.0
HISTORY_TTL = 12 * 3600.0
FINISHED_WORDS = (" won ", "won by", "tied", "no result", "abandoned", "match drawn")


def _check(payload: Any) -> None:
    if not isinstance(payload, dict) or payload.get("status") != "success":
        reason = payload.get("reason", "unknown error") if isinstance(payload, dict) else "bad payload"
        raise ProviderError(f"cricketdata: {reason}")


def _innings_team(inning: str) -> str:
    return inning.rsplit(" Inning", 1)[0].strip()


def _is_finished(match: dict[str, Any]) -> bool:
    status = f" {str(match.get('status', '')).lower()} "
    return bool(match.get("matchWinner")) or any(word in status for word in FINISHED_WORDS)


def _tournament(match: dict[str, Any]) -> str:
    name = str(match.get("name", ""))
    return name.split(", ", 1)[1] if ", " in name else "T20"


class CricketDataProvider(MatchProvider):
    name = "cricketdata"
    capabilities = Capabilities(ball_by_ball=False, live=True)

    def __init__(self, api_key: str, fetcher: LiveFetcher) -> None:
        self._key = api_key
        self._fetcher = fetcher

    def owns(self, match_id: str) -> bool:
        return match_id.startswith(ID_PREFIX)

    async def _get(self, endpoint: str, cache_key: str, ttl: float, **params: Any) -> tuple[Any, bool]:
        result = await self._fetcher.get_json(
            self.name,
            cache_key,
            f"{BASE_URL}/{endpoint}",
            {"apikey": self._key, "offset": 0, **params},
            ttl,
            _check,
        )
        budget = self._fetcher.budget(self.name)
        info = result.data.get("info", {})
        if budget is not None and not result.stale and isinstance(info.get("hitsToday"), int):
            await budget.sync(info["hitsToday"])
        return result.data.get("data"), result.stale

    async def _current(self) -> tuple[list[dict[str, Any]], bool]:
        data, stale = await self._get("currentMatches", "currentMatches", LIST_TTL)
        matches = [m for m in data or [] if str(m.get("matchType", "")).lower() == "t20" and m.get("id")]
        return matches, stale

    async def _find(self, match_id: str) -> tuple[dict[str, Any], bool]:
        guid = match_id.removeprefix(ID_PREFIX)
        current, stale = await self._current()
        for match in current:
            if match["id"] == guid:
                return match, stale
        data, stale = await self._get("match_info", f"match_info:{guid}", INFO_TTL, id=guid)
        if not data:
            raise MatchNotFound(match_id)
        return data, stale

    # --- state -----------------------------------------------------------------------------------

    async def _history(self, match_id: str) -> ScoreHistory:
        raw = await self._fetcher.cache.get_stale(f"history:{match_id}")
        if not raw:
            return ScoreHistory()
        return ScoreHistory(
            snapshots=[Snapshot(**s) for s in raw["snapshots"]],
            last_moment_balls=raw.get("last_moment_balls"),
        )

    async def _save_history(self, match_id: str, history: ScoreHistory, moment: Moment | None) -> None:
        raw = await self._fetcher.cache.get_stale(f"history:{match_id}") or {}
        await self._fetcher.cache.set(
            f"history:{match_id}",
            {
                "snapshots": [dataclasses.asdict(s) for s in history.snapshots],
                "last_moment_balls": history.last_moment_balls,
                "latest_moment": moment.model_dump() if moment else raw.get("latest_moment"),
            },
            HISTORY_TTL,
        )

    async def _state_from(self, match_id: str, match: dict[str, Any], stale: bool) -> LiveState:
        scores = [s for s in match.get("score") or [] if isinstance(s, dict)]
        finished = _is_finished(match)
        if not scores:
            teams = match.get("teams") or ["", ""]
            return LiveState(
                match_id=match_id,
                status="upcoming",
                coverage="score",
                innings=0,
                batting=team_for(teams[0]).code if teams[0] else "",
                score=0,
                wickets=0,
                overs="0.0",
                win_prob=0.5,
                tension=0.0,
                tension_label=tension_label(0),
                status_line=str(match.get("status") or "Yet to start"),
                stale=stale,
            )
        innings = min(len(scores), 2)
        current = scores[innings - 1]
        team_name = _innings_team(str(current.get("inning", "")))
        legal = min(120, overs_to_balls(float(current.get("o", 0))))
        score, wickets = int(current.get("r", 0)), int(current.get("w", 0))
        target = int(scores[0].get("r", 0)) + 1 if innings == 2 else None

        history = await self._history(match_id)
        snap, detected = analyse_score(
            history,
            innings=innings,
            score=score,
            wickets=wickets,
            legal_balls=legal,
            target=target,
            team=team_name,
        )
        new_moment = None
        if detected is not None:
            new_moment = Moment(
                i=detected.i,
                over=detected.over,
                kind=detected.kind,
                tension_before=detected.tension_before,
                tension_after=detected.tension_after,
                win_prob_before=detected.win_prob_before,
                win_prob_after=detected.win_prob_after,
                facts=detected.facts,
                alert=moment_alert(detected),
            )
        await self._save_history(match_id, history, new_moment)
        latest_raw = (await self._fetcher.cache.get_stale(f"history:{match_id}") or {}).get("latest_moment")
        latest = Moment.model_validate(latest_raw) if latest_raw else None

        code = team_for(team_name).code
        needed = max(0, target - score) if target is not None else None
        balls_left = 120 - legal
        if finished:
            line = str(match.get("status", "Match finished"))
        elif needed is not None:
            line = chase_status_line(code, needed, balls_left, wickets)
        else:
            line = first_innings_status_line(code, score, wickets, overs_label(legal), snap.tension)
        crr = round(score / legal * 6, 2) if legal else 0.0
        return LiveState(
            match_id=match_id,
            status="live",
            coverage="score",
            innings=innings,
            batting=code,
            score=score,
            wickets=wickets,
            overs=overs_label(legal),
            target=target,
            needed=needed,
            balls_left=balls_left,
            rrr=round(needed / balls_left * 6, 2) if needed is not None and balls_left else None,
            crr=crr,
            win_prob=snap.win_prob,
            tension=snap.tension,
            tension_label=tension_label(snap.tension),
            status_line=line,
            latest_moment=latest,
            finished=finished,
            stale=stale,
        )

    # --- MatchProvider -------------------------------------------------------------------------------

    async def list_matches(self, status: MatchStatus | None = None) -> list[MatchSummary]:
        if status == "replay":
            return []
        try:
            current, stale = await self._current()
        except ProviderError:
            return []  # no live data and no stale copy: the replays still fill the home screen
        summaries = []
        for match in current:
            if _is_finished(match):
                continue
            match_id = ID_PREFIX + match["id"]
            state = await self._state_from(match_id, match, stale)
            if status is not None and state.status != status:
                continue
            summaries.append(
                MatchSummary(
                    id=match_id,
                    tournament=_tournament(match),
                    status=state.status,
                    teams=[team_for(t) for t in match.get("teams", [])[:2]],
                    status_line=state.status_line,
                    tension=state.tension,
                    tension_label=state.tension_label,
                    coverage="score",
                    starts_at=match.get("dateTimeGMT"),
                    stale=stale,
                )
            )
        return summaries

    async def get_state(self, match_id: str, ball_index: int | None = None) -> LiveState:
        match, stale = await self._find(match_id)
        return await self._state_from(match_id, match, stale)

    async def get_match_info(self, match_id: str) -> MatchInfo:
        guid = match_id.removeprefix(ID_PREFIX)
        data, stale = await self._get("match_info", f"match_info:{guid}", INFO_TTL, id=guid)
        if not data:
            raise MatchNotFound(match_id)
        state = await self.get_state(match_id)
        teams = [team_for(t) for t in data.get("teams", [])[:2]]
        scores = [s for s in data.get("score") or [] if isinstance(s, dict)]
        first = None
        if scores:
            fi = scores[0]
            first = FirstInningsSummary(
                team=team_for(_innings_team(str(fi.get("inning", "")))).code,
                score=int(fi.get("r", 0)),
                wickets=int(fi.get("w", 0)),
                overs=completed_overs(overs_label(min(120, overs_to_balls(float(fi.get("o", 0)))))),
            )
        toss = None
        if data.get("tossWinner"):
            toss = Toss(
                winner=team_for(str(data["tossWinner"])).code, decision=str(data.get("tossChoice", ""))
            )
        return MatchInfo(
            id=match_id,
            tournament=_tournament(data),
            status=state.status,
            teams=teams,
            status_line=state.status_line,
            tension=state.tension,
            tension_label=state.tension_label,
            coverage="score",
            starts_at=data.get("dateTimeGMT"),
            stale=stale or state.stale,
            venue=data.get("venue"),
            toss=toss,
            target=state.target,
            batting_first=first.team if first else None,
            chasing=state.batting if state.innings == 2 else None,
            first_innings=first,
            capabilities=self.capabilities,
        )

    async def get_timeline(self, match_id: str) -> MatchTimeline | None:
        return None
