from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import __version__
from app.config import get_settings
from app.limiter import limiter
from app.models import ErrorBody, ErrorResponse
from app.providers.base import MatchNotFound, ProviderError
from app.routers import ai, health, matches, players


def _error(status_code: int, code: str, message: str) -> JSONResponse:
    body = ErrorResponse(error=ErrorBody(code=code, message=message))
    return JSONResponse(status_code=status_code, content=body.model_dump())


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Match Pulse API", version=__version__)
    app.state.limiter = limiter

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = "not_found" if exc.status_code == 404 else f"http_{exc.status_code}"
        return _error(exc.status_code, code, str(exc.detail))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = exc.errors()
        first = errors[0] if errors else {}
        field = ".".join(str(p) for p in first.get("loc", [])[1:])
        message = str(first.get("msg", "Invalid request"))
        return _error(422, "invalid_request", f"{field}: {message}" if field else message)

    @app.exception_handler(MatchNotFound)
    async def match_not_found(_: Request, exc: MatchNotFound) -> JSONResponse:
        return _error(404, "match_not_found", str(exc))

    @app.exception_handler(ProviderError)
    async def provider_error(_: Request, exc: ProviderError) -> JSONResponse:
        return _error(
            503, "provider_unavailable", "Match data is temporarily unavailable. Try again shortly."
        )

    @app.exception_handler(RateLimitExceeded)
    async def rate_limited(_: Request, exc: RateLimitExceeded) -> JSONResponse:
        return _error(429, "rate_limited", f"Too many requests ({exc.detail}). Try again in a minute.")

    for router in (health.router, matches.router, players.router, ai.router):
        app.include_router(router, prefix="/v1")
    return app


app = create_app()
