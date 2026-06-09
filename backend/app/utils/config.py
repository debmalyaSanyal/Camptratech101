from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Subtitle Timeline Studio"
    database_url: str = "sqlite:///./subtitle_studio.db"
    storage_dir: Path = Path("./data")
    frontend_origin: str = "http://localhost:5173"
    max_video_mb: int = 2048
    ffmpeg_bin: str = "ffmpeg"
    ffprobe_bin: str = "ffprobe"
    transcription_model_size: str = "base"


settings = Settings()
