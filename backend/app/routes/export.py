import asyncio
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.ffmpeg.exporter import has_track_conflicts, run_export
from app.models.project import ExportJob, Project
from app.schemas.timeline import DownloadItem, ExportProgress, ExportRequest, ExportResponse
from app.utils.database import SessionLocal, get_db
from app.websocket.manager import manager

router = APIRouter(tags=["export"])


@router.post("/export", response_model=ExportResponse)
async def export_video(payload: ExportRequest, db: Session = Depends(get_db)) -> ExportResponse:
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if has_track_conflicts(project):
        raise HTTPException(status_code=409, detail="Resolve subtitle overlaps before export")

    job = ExportJob(
        id=str(uuid4()),
        project_id=project.id,
        mode=payload.mode,
        include_voiceover=payload.include_voiceover,
        voice_gender=payload.voice_gender,
        playback_speed=payload.playback_speed,
    )
    db.add(job)
    db.commit()

    async def runner() -> None:
        worker_db = SessionLocal()
        try:
            await run_export(worker_db, job.id)
        except Exception as exc:
            failed_job = worker_db.get(ExportJob, job.id)
            if failed_job:
                failed_job.status = "failed"
                failed_job.error = f"Unexpected export error: {exc}"
                worker_db.commit()
        finally:
            worker_db.close()

    asyncio.create_task(runner())
    return ExportResponse(export_id=job.id, status=job.status)


@router.get("/export-progress/{export_id}", response_model=ExportProgress)
async def export_progress(export_id: str, db: Session = Depends(get_db)) -> ExportProgress:
    job = db.get(ExportJob, export_id)
    if not job:
        raise HTTPException(status_code=404, detail="Export not found")
    return ExportProgress(
        export_id=job.id,
        status=job.status,
        progress=job.progress,
        download_url=f"/download/{job.id}" if job.status == "complete" else None,
        error=job.error,
    )


@router.get("/download/{export_id}")
async def download_export(export_id: str, db: Session = Depends(get_db)) -> FileResponse:
    job = db.get(ExportJob, export_id)
    if not job or not job.output_path:
        raise HTTPException(status_code=404, detail="Export not ready")
    return FileResponse(job.output_path, media_type="video/mp4", filename=f"{export_id}.mp4")


@router.get("/downloads", response_model=list[DownloadItem])
async def list_downloads(db: Session = Depends(get_db)) -> list[DownloadItem]:
    cleanup_expired_downloads(db)
    jobs = (
        db.query(ExportJob)
        .filter(ExportJob.status == "complete", ExportJob.output_path.isnot(None))
        .order_by(ExportJob.created_at.desc())
        .all()
    )
    items: list[DownloadItem] = []
    for job in jobs:
        project = db.get(Project, job.project_id)
        created = job.completed_at or job.created_at
        expires = created + timedelta(days=30)
        items.append(
            DownloadItem(
                export_id=job.id,
                project_id=job.project_id,
                project_name=project.name if project else "Deleted project",
                mode=job.mode,
                include_voiceover=bool(job.include_voiceover),
                voice_gender=job.voice_gender,
                playback_speed=job.playback_speed,
                created_at=created.isoformat(),
                expires_at=expires.isoformat(),
                download_url=f"/download/{job.id}",
            )
        )
    return items


def cleanup_expired_downloads(db: Session) -> None:
    cutoff = datetime.utcnow() - timedelta(days=30)
    jobs = db.query(ExportJob).filter(ExportJob.status == "complete").all()
    changed = False
    for job in jobs:
        created = job.completed_at or job.created_at
        if created > cutoff:
            continue
        if job.output_path and Path(job.output_path).exists():
            Path(job.output_path).unlink()
        job.output_path = None
        job.status = "expired"
        changed = True
    if changed:
        db.commit()


@router.websocket("/ws/export-progress/{export_id}")
async def export_progress_ws(websocket: WebSocket, export_id: str) -> None:
    await manager.connect(export_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(export_id, websocket)
