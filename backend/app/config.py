from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = Field(validation_alias="DATABASE_URL")
    secret_key: str = Field(validation_alias="SECRET_KEY", min_length=32)
    access_token_expire_minutes: int = Field(
        default=60, validation_alias="ACCESS_TOKEN_EXPIRE_MINUTES", gt=0
    )
    cors_origins: str = Field(
        default="http://localhost:5173", validation_alias="CORS_ORIGINS"
    )
    media_dir: str = Field(default="~/.coral/media", validation_alias="MEDIA_DIR")
    max_upload_size_mb: int = Field(
        default=10, validation_alias="MAX_UPLOAD_SIZE_MB", gt=0
    )

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
