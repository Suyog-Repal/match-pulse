from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.limiter import ai_limit, limiter
from app.models import AnswerResponse, AskRequest, CatchupRequest, CatchupResponse, ExplainRequest
from app.services.ai import StoryService, get_story_service

router = APIRouter(prefix="/ai", tags=["ai"])
Story = Annotated[StoryService, Depends(get_story_service)]


@router.post("/catchup", response_model=CatchupResponse)
@limiter.limit(ai_limit)
async def catchup(request: Request, body: CatchupRequest, story: Story) -> CatchupResponse:
    return await story.catchup(body)


@router.post("/explain", response_model=AnswerResponse)
@limiter.limit(ai_limit)
async def explain(request: Request, body: ExplainRequest, story: Story) -> AnswerResponse:
    return await story.explain(body)


@router.post("/ask", response_model=AnswerResponse)
@limiter.limit(ai_limit)
async def ask(request: Request, body: AskRequest, story: Story) -> AnswerResponse:
    return await story.ask(body)
