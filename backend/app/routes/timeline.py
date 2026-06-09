from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.project import Cue, Project, SubtitleTrack
from app.routes.upload import project_to_schema
from app.schemas.timeline import ProjectSchema, TimelineSaveRequest
from app.utils.database import get_db

router = APIRouter(tags=["timeline"])


@router.get("/timeline/{project_id}", response_model=ProjectSchema)
async def get_timeline(project_id: str, db: Session = Depends(get_db)) -> dict:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project_to_schema(project)


@router.post("/save-timeline", response_model=ProjectSchema)
async def save_timeline(payload: TimelineSaveRequest, db: Session = Depends(get_db)) -> dict:
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    existing_tracks = {track.id: track for track in project.tracks}
    for track_payload in payload.tracks:
        track = existing_tracks.get(track_payload.id)
        if not track:
            track = SubtitleTrack(
                id=track_payload.id,
                project_id=project.id,
                name=track_payload.name,
                source_path="",
                position=track_payload.position,
            )
            db.add(track)
        track.name = track_payload.name
        track.position = track_payload.position
        for cue in list(track.cues):
            db.delete(cue)
        db.flush()
        for cue_payload in track_payload.cues:
            if cue_payload.end <= cue_payload.start:
                raise HTTPException(status_code=422, detail=f"Cue {cue_payload.id} has invalid timing")
            db.add(
                Cue(
                    id=cue_payload.id,
                    track_id=track.id,
                    sequence=cue_payload.sequence,
                    start=cue_payload.start,
                    end=cue_payload.end,
                    text=cue_payload.text,
                )
            )

    db.commit()
    db.refresh(project)
    return project_to_schema(project)
