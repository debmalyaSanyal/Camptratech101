from pydantic import BaseModel, Field, field_validator


class CueSchema(BaseModel):
    id: str
    sequence: int
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    text: str

    @field_validator("text")
    @classmethod
    def text_not_empty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Subtitle text cannot be empty")
        return value


class TrackSchema(BaseModel):
    id: str
    name: str
    position: int
    cues: list[CueSchema]


class ProjectSchema(BaseModel):
    id: str
    name: str
    video_name: str
    video_url: str
    duration: float
    tracks: list[TrackSchema]


class TimelineSaveRequest(BaseModel):
    project_id: str
    tracks: list[TrackSchema]


class UploadResponse(ProjectSchema):
    warnings: list[str] = []


class ExportRequest(BaseModel):
    project_id: str
    mode: str = Field(pattern="^(hardcode|soft)$")
    include_voiceover: bool = False
    voice_gender: str = Field(default="female", pattern="^(female|male)$")
    playback_speed: float = Field(default=1.0, ge=0.5, le=2.0)


class ExportResponse(BaseModel):
    export_id: str
    status: str


class ExportProgress(BaseModel):
    export_id: str
    status: str
    progress: float
    download_url: str | None = None
    error: str | None = None


class AutomationProposalRequest(BaseModel):
    project_id: str
    prompt: str


class AutomationApplyRequest(BaseModel):
    project_id: str
    prompt: str
    proposal_id: str | None = None


class AutomationProposal(BaseModel):
    proposal_id: str
    quote: str
    actions: list[str]
    confidence: float


class AutomationApplyResponse(ProjectSchema):
    summary: str
    actions: list[str]


class DownloadItem(BaseModel):
    export_id: str
    project_id: str
    project_name: str
    mode: str
    include_voiceover: bool
    voice_gender: str
    playback_speed: float
    created_at: str
    expires_at: str
    download_url: str


class TranscriptionRequest(BaseModel):
    project_id: str
