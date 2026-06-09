from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.project import Project
from app.routes.upload import project_to_schema
from app.schemas.timeline import ProjectSchema
from app.utils.database import get_db

router = APIRouter(tags=["project"])


@router.get("/project/{project_id}", response_model=ProjectSchema)
async def get_project(project_id: str, db: Session = Depends(get_db)) -> dict:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project_to_schema(project)
