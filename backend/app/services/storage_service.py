from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile

from app.utils.config import settings

VIDEO_EXTS = {".mp4", ".mov", ".webm"}
SRT_EXTS = {".srt"}


def project_dir(project_id: str) -> Path:
    path = settings.storage_dir / project_id
    path.mkdir(parents=True, exist_ok=True)
    return path


async def save_upload(file: UploadFile, folder: Path) -> Path:
    suffix = Path(file.filename or "").suffix.lower()
    target = folder / f"{uuid4()}{suffix}"
    with target.open("wb") as handle:
        while chunk := await file.read(1024 * 1024):
            handle.write(chunk)
    return target


def validate_video(file: UploadFile) -> None:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in VIDEO_EXTS:
        raise ValueError("Video must be MP4, MOV, or WebM")


def validate_srt(file: UploadFile) -> None:
    if Path(file.filename or "").suffix.lower() not in SRT_EXTS:
        raise ValueError("Subtitle files must be SRT")
