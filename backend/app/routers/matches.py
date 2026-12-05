from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from app.models import LiveState, MatchInfo, MatchStatus, MatchSummary, TimelineResponse
from app.services.matches import MatchService, get_match_service

router = APIRouter(prefix="/matches", tags=["matches"])
Service = Annotated[MatchService, Depends(get_match_service)]


@router.get("", response_model=list[MatchSummary])
async def list_matches(service: Service, status: MatchStatus | None = None) -> list[MatchSummary]:
    """Matches sorted by tension, hottest first."""
    return await service.list_matches(status)


@router.get("/{match_id}", response_model=MatchInfo)
async def match_info(match_id: str, service: Service) -> MatchInfo:
    return await service.get_match_info(match_id)


@router.get("/{match_id}/state", response_model=LiveState)
async def match_state(
    match_id: str, service: Service, ball_index: Annotated[int | None, Query(ge=0)] = None
) -> LiveState:
    return await service.get_state(match_id, ball_index)


@router.get("/{match_id}/timeline", response_model=TimelineResponse)
async def match_timeline(match_id: str, service: Service) -> TimelineResponse:
    timeline = await service.get_timeline_response(match_id)
    if timeline is None:
        raise HTTPException(status_code=404, detail="Ball-by-ball data is not available for this match")
    return timeline
