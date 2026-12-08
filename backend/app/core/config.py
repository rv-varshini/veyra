import os
from pathlib import Path

# Always the same file no matter which folder the server is started from
_DEFAULT_DB = (Path(__file__).resolve().parents[3] / "hrms.db").as_posix()
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "MillCore HRMS"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "millcore-spinning-hrms-secret-key-super-secure-2026")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    ALGORITHM: str = "HS256"
    
    # Database config: default to local SQLite with thread safety, configurable to PostgreSQL
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{_DEFAULT_DB}")
    
    # Mill Operations Defaults (Configurable Shift Standards)
    DEFAULT_REGULAR_SHIFT_HOURS: float = 8.0
    DEFAULT_GRACE_PERIOD_MINUTES: int = 15
    DEFAULT_OVERTIME_RATE_MULTIPLIER: float = 1.5
    DEFAULT_ATTENDANCE_BONUS: float = 1500.0

    class Config:
        case_sensitive = True

settings = Settings()

