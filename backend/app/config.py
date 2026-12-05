"""Application settings, read from environment variables (and backend/.env when present)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    llm_provider: str = "groq"
    groq_api_key: str = ""
    groq_base_url: str = "https://api.groq.com/openai/v1"
    # Defaults checked against Groq's live model list (Dec 2026); override with env vars.
    groq_model_fast: str = "openai/gpt-oss-20b"
    groq_model_smart: str = "openai/gpt-oss-120b"
    llm_timeout_seconds: float = 6.0
    ai_rate_limit: str = "20/minute"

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

    @property
    def llm_enabled(self) -> bool:
        return self.llm_provider == "groq" and bool(self.groq_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    # Empty env values mean "use the default model".
    if not settings.groq_model_fast.strip():
        settings.groq_model_fast = Settings.model_fields["groq_model_fast"].default
    if not settings.groq_model_smart.strip():
        settings.groq_model_smart = Settings.model_fields["groq_model_smart"].default
    return settings
