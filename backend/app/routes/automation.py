from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.models.project import Project
from app.routes.upload import project_to_schema
from app.schemas.timeline import AutomationApplyRequest, AutomationApplyResponse, AutomationProposal, AutomationProposalRequest
from app.services.automation_service import apply_prompt, build_proposal
from app.utils.database import get_db

router = APIRouter(prefix="/automation", tags=["automation"])


@router.post("/proposal", response_model=AutomationProposal)
async def automation_proposal(payload: AutomationProposalRequest, db: Session = Depends(get_db)) -> AutomationProposal:
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    proposal = build_proposal(project, payload.prompt)
    return AutomationProposal(
        proposal_id=proposal.proposal_id,
        quote=proposal.quote,
        actions=proposal.actions,
        confidence=proposal.confidence,
    )


@router.post("/apply", response_model=AutomationApplyResponse)
async def automation_apply(payload: AutomationApplyRequest, db: Session = Depends(get_db)) -> dict:
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    actions = apply_prompt(project, payload.prompt)
    db.commit()
    db.refresh(project)
    result = project_to_schema(project)
    result["summary"] = "Automation changes applied and preview timeline refreshed."
    result["actions"] = actions
    return result
