"""Application settings using Pydantic BaseSettings."""

from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


_BACKEND_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(_BACKEND_ENV, ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = "development"
    database_url: Optional[str] = None
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    sqlite_path: Path = Path(__file__).resolve().parents[2] / "qbd_doe.db"
    enable_model_validation_gate: bool = False

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, v: Optional[str]) -> Optional[str]:
        if not v:
            return v
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        return v

    def get_sqlalchemy_url(self) -> str:
        if self.database_url:
            url = self.database_url
            if self.environment.lower() == "production" and url.startswith("postgresql://") and "sslmode=" not in url:
                sep = "&" if "?" in url else "?"
                url = f"{url}{sep}sslmode=require"
            return url
        return f"sqlite:///{self.sqlite_path}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
