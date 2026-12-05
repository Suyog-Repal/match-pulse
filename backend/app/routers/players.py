from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.models import PlayersResponse
from app.services.matches import MatchService, get_match_service

router = APIRouter(prefix="/matches", tags=["players"])


@router.get("/{match_id}/players", response_model=PlayersResponse)
async def match_players(
    match_id: str,
    service: Annotated[MatchService, Depends(get_match_service)],
    ball_index: Annotated[int | None, Query(ge=0)] = None,
) -> PlayersResponse:
    """Player cards as of the given ball: stats, impact, key duel and photo."""
    return await service.get_players(match_id, ball_index)
