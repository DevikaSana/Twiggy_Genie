from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    mongodb_uri: str = "mongodb://localhost:27017"
    database_name: str = "twiggy_genie"
    google_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    mcp_url: str = ""
    confirm_ttl: int = 600
    step_seconds: int = 30
    high_value_threshold: float = 2000.0
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:8000,http://127.0.0.1:8000"
    )
    allowed_hosts: str = "*"
    enable_bonus_weather: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
