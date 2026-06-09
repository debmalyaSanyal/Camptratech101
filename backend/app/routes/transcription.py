import importlib.util
import subprocess
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.project import Cue, Project, SubtitleTrack
from app.routes.upload import project_to_schema
from app.schemas.timeline import ProjectSchema, TranscriptionRequest
from app.services.srt_parser import compose_srt
from app.utils.config import settings
from app.utils.database import get_db

router = APIRouter(prefix="/transcription", tags=["transcription"])


def _speech_to_text_available() -> bool:
    return bool(importlib.util.find_spec("faster_whisper") or importlib.util.find_spec("whisper"))


def _extract_audio(project: Project) -> str:
    folder = settings.storage_dir / project.id / "transcription"
    folder.mkdir(parents=True, exist_ok=True)
    audio_path = folder / "audio.wav"
    command = [
        settings.ffmpeg_bin,
        "-y",
        "-i",
        project.video_path,
        "-vn",
        "-ar",
        "16000",
        "-ac",
        "1",
        str(audio_path),
    ]
    completed = subprocess.run(command, capture_output=True, text=True, check=False)
    if completed.returncode != 0 or not audio_path.exists():
        raise HTTPException(status_code=422, detail="Could not read speech audio from this video.")
    return str(audio_path)


def _transcribe_with_faster_whisper(audio_path: str) -> list[dict]:
    from faster_whisper import WhisperModel

    model = WhisperModel(settings.transcription_model_size, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(audio_path, vad_filter=True)
    return [
        {"start": float(segment.start), "end": float(segment.end), "text": segment.text.strip()}
        for segment in segments
        if segment.text.strip() and segment.end > segment.start
    ]


def _transcribe_with_openai_whisper(audio_path: str) -> list[dict]:
    import whisper

    model = whisper.load_model(settings.transcription_model_size)
    result = model.transcribe(audio_path)
    return [
        {"start": float(segment["start"]), "end": float(segment["end"]), "text": segment["text"].strip()}
        for segment in result.get("segments", [])
        if segment.get("text", "").strip() and float(segment["end"]) > float(segment["start"])
    ]


def _transcribe(audio_path: str) -> list[dict]:
    if importlib.util.find_spec("faster_whisper"):
        return _transcribe_with_faster_whisper(audio_path)
    if importlib.util.find_spec("whisper"):
        return _transcribe_with_openai_whisper(audio_path)
    raise HTTPException(
        status_code=503,
        detail="Automatic SRT generation is not available yet. Please upload an SRT file for now.",
    )


def _replace_generated_track(db: Session, project: Project, cues: list[dict]) -> None:
    for track in list(project.tracks):
        if track.name == "Generated captions":
            db.delete(track)
    db.flush()

    source_path = settings.storage_dir / project.id / "generated-captions.srt"
    source_path.write_text(compose_srt(cues), encoding="utf-8")
    track = SubtitleTrack(
        id=str(uuid4()),
        project_id=project.id,
        name="Generated captions",
        source_path=str(source_path),
        position=len(project.tracks),
    )
    db.add(track)
    db.flush()
    for sequence, cue in enumerate(cues, start=1):
        db.add(
            Cue(
                id=str(uuid4()),
                track_id=track.id,
                sequence=sequence,
                start=round(float(cue["start"]), 3),
                end=round(max(float(cue["start"]) + 0.1, float(cue["end"])), 3),
                text=cue["text"].strip(),
            )
        )


@router.post("/generate-srt", response_model=ProjectSchema)
async def generate_srt_from_audio(payload: TranscriptionRequest, db: Session = Depends(get_db)) -> dict:
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    if not _speech_to_text_available():
        raise HTTPException(
            status_code=503,
            detail="Automatic SRT generation is not available yet. Please upload an SRT file for now.",
        )

    audio_path = _extract_audio(project)
    cues = _transcribe(audio_path)
    if not cues:
        raise HTTPException(status_code=422, detail="No clear speech was found in this video.")

    _replace_generated_track(db, project, cues)
    db.commit()
    db.refresh(project)
    return project_to_schema(project)
