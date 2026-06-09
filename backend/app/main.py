from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.routes import automation, export, project, timeline, transcription, upload
from app.utils.config import settings
from sqlalchemy import text

from app.utils.database import Base, engine

Base.metadata.create_all(bind=engine)


def ensure_sqlite_columns() -> None:
    if not str(engine.url).startswith("sqlite"):
        return
    with engine.begin() as connection:
        columns = {row[1] for row in connection.execute(text("PRAGMA table_info(export_jobs)"))}
        if "include_voiceover" not in columns:
            connection.execute(text("ALTER TABLE export_jobs ADD COLUMN include_voiceover INTEGER DEFAULT 0"))
        if "voice_gender" not in columns:
            connection.execute(text("ALTER TABLE export_jobs ADD COLUMN voice_gender VARCHAR DEFAULT 'female'"))
        if "playback_speed" not in columns:
            connection.execute(text("ALTER TABLE export_jobs ADD COLUMN playback_speed FLOAT DEFAULT 1.0"))
        if "completed_at" not in columns:
            connection.execute(text("ALTER TABLE export_jobs ADD COLUMN completed_at DATETIME"))


ensure_sqlite_columns()

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://localhost:3000", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

settings.storage_dir.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=settings.storage_dir), name="media")

app.include_router(upload.router)
app.include_router(project.router)
app.include_router(timeline.router)
app.include_router(export.router)
app.include_router(automation.router)
app.include_router(transcription.router)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
