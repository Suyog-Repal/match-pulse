"""Application settings, read from environment variables (and backend/.env when present)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    llm_provider: str = "groq"
    groq_api_key: str = ""
    groq_model_fast: str = ""
    groq_model_smart: str = ""

    cricketdata_api_key: str = ""
    cricketdata_daily_budget: int = 90
    sportmonks_api_key: str = ""

    redis_url: str = ""
    wikimedia_contact: str = ""  # offline scripts only: contact for Wikimedia's User-Agent policy
    allowed_origins: str = "*"
    port: int = 7860

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
