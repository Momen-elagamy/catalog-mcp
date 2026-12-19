from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from environment variables or a .env file."""

    app_name: str = "Catalog MCP"
    database_url: str = "sqlite:///./catalog.db"
    redis_url: str = "redis://localhost:6379/0"
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 24
    demo_email: str = "demo@catalog.dev"
    demo_password: str = "demo1234"
    cors_origins: str = "*"
    celery_broker_url: str = ""
    celery_result_backend: str = ""
    celery_eager: bool = False
    # Serverless mode: no worker, no broker, no WebSocket. The API still serves
    # everything; the dashboard polls instead of holding a socket.
    realtime: bool = True
    inline_tasks: bool = False
    auto_seed: bool = True

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def broker_url(self) -> str:
        return self.celery_broker_url or self.redis_url

    @property
    def result_backend(self) -> str:
        return self.celery_result_backend or self.redis_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
