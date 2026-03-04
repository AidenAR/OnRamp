from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = (
        "postgresql+asyncpg://postgres:postgres@db:5432/inventory"
    )
    echo_sql: bool = False

    model_config = {"env_prefix": "APP_"}


settings = Settings()
