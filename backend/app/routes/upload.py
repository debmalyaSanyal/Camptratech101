from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.ffmpeg.preview import generate_browser_preview
from app.ffmpeg.probe import probe_duration
from app.models.project import Cue, Project, SubtitleTrack
from app.schemas.timeline import UploadResponse
from app.services.srt_parser import SrtValidationError, parse_srt
from app.services.storage_service import project_dir, save_upload, validate_srt, validate_video
from app.utils.config import settings
from app.utils.database import get_db

router = APIRouter(tags=["upload"])


@router.post("/upload", response_model=UploadResponse)
async def upload_project(
    video: UploadFile = File(...),
    subtitles: list[UploadFile] = File(default=[]),
    name: str | None = Form(None),
    db: Session = Depends(get_db),
) -> UploadResponse:
    try:
        validate_video(video)
        for subtitle in subtitles or []:
            validate_srt(subtitle)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if video.size and video.size > settings.max_video_mb * 1024 * 1024:
        limit = f"{settings.max_video_mb // 1024} GB" if settings.max_video_mb >= 1024 else f"{settings.max_video_mb} MB"
        raise HTTPException(status_code=413, detail=f"Video max size is {limit}")

    project_id = str(uuid4())
    folder = project_dir(project_id)
    video_path = await save_upload(video, folder)
    video_url = f"/media/{project_id}/{video_path.name}"
    try:
        preview_path = generate_browser_preview(video_path, folder)
        video_url = f"/media/{project_id}/{preview_path.name}"
    except Exception:
        pass
    project = Project(
        id=project_id,
        name=name or video.filename or "Untitled project",
        video_path=str(video_path),
        video_name=video.filename or video_path.name,
        video_url=video_url,
        duration=probe_duration(video_path),
    )
    db.add(project)

    warnings: list[str] = []
    for position, subtitle in enumerate(subtitles or []):
        content = (await subtitle.read()).decode("utf-8-sig", errors="replace")
        try:
            parsed, track_warnings = parse_srt(content)
        except SrtValidationError as exc:
            raise HTTPException(status_code=422, detail=f"{subtitle.filename}: {exc}") from exc
        source_path = folder / f"{uuid4()}.srt"
        source_path.write_text(content, encoding="utf-8")
        track = SubtitleTrack(
            id=str(uuid4()),
            project_id=project_id,
            name=subtitle.filename or f"Track {position + 1}",
            source_path=str(source_path),
            position=position,
        )
        db.add(track)
        db.flush()
        for parsed_cue in parsed:
            db.add(
                Cue(
                    id=parsed_cue.id,
                    track_id=track.id,
                    sequence=parsed_cue.sequence,
                    start=parsed_cue.start,
                    end=parsed_cue.end,
                    text=parsed_cue.text,
                )
            )
        warnings.extend([f"{subtitle.filename}: {warning}" for warning in track_warnings])

    db.commit()
    db.refresh(project)
    return UploadResponse.model_validate(project_to_schema(project, warnings), from_attributes=False)


def project_to_schema(project: Project, warnings: list[str] | None = None) -> dict:
    return {
        "id": project.id,
        "name": project.name,
        "video_name": project.video_name,
        "video_url": project.video_url,
        "duration": project.duration,
        "warnings": warnings or [],
        "tracks": [
            {
                "id": track.id,
                "name": track.name,
                "position": track.position,
                "cues": [
                    {
                        "id": cue.id,
                        "sequence": cue.sequence,
                        "start": cue.start,
                        "end": cue.end,
                        "text": cue.text,
                    }
                    for cue in sorted(track.cues, key=lambda c: c.start)
                ],
            }
            for track in sorted(project.tracks, key=lambda t: t.position)
        ],
    }
