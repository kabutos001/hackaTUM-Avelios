from datetime import datetime, timezone
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")


class ApiResponse(BaseModel, Generic[T]):
    data: T
    message: str | None = None


class ApiErrorResponse(BaseModel):
    error: str
    message: str


def to_iso_utc(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


# ── Patients ──────────────────────────────────────────────────────────────────


class PatientCard(BaseModel):
    """What the student may see of a patient before talking to them."""

    id: str
    name: str
    age: int
    occupation: str
    summary: str
    quote: str | None = None
    trait: str | None = None
    difficulty: Literal["easy", "medium", "hard"] | None = None
    image: str | None = None
    history: list[str] = []


# ── Training sessions ─────────────────────────────────────────────────────────


Provider = Literal["gemini", "openai"]


class CreateTrainingSessionRequest(BaseModel):
    patientId: str
    name: str | None = None
    provider: Provider = "gemini"


class UpdateTrainingSessionRequest(BaseModel):
    name: str | None = None
    status: str | None = None


class TrainingSessionResponse(BaseModel):
    id: str
    name: str | None
    patient: PatientCard | None
    suspectedDiagnosis: str | None
    status: str
    provider: str
    createdAt: str
    updatedAt: str


class FeedbackRequest(BaseModel):
    suspectedDiagnosis: str = Field(min_length=1, max_length=500)


class ExaminationRequest(BaseModel):
    exam: str = Field(min_length=1, max_length=40)
    # What the doctor asked for, as the progress call returned it.
    request: str = Field(default="", max_length=300)


class ExaminationCatalogItem(BaseModel):
    id: str
    label: str


class ExaminationFinding(BaseModel):
    label: str
    value: str
    flag: Literal["normal", "high", "low", "abnormal"]


class ExaminationImage(BaseModel):
    # What the student sees; the image's description stays on the server.
    url: str
    author: str
    license: str
    source: str


class ExaminationResponse(BaseModel):
    exam: str
    label: str
    request: str
    findings: list[ExaminationFinding]
    # The ECG trace, vitals monitor or lab sheet; see roleplay/raw_results.py.
    raw: dict | None = None
    image: ExaminationImage | None = None
    createdAt: str


class ExaminationsResponse(BaseModel):
    catalog: list[ExaminationCatalogItem]
    requested: list[ExaminationResponse]


class TrainingSessionMessageResponse(BaseModel):
    id: str
    role: str  # "user" | "ai" | "system"
    messageType: str | None  # "reply" | None
    text: str
    turnIndex: int
    parentMessageId: str | None
    createdAt: str


class TrainingSessionReportResponse(BaseModel):
    id: str
    payload: dict
    generationVersion: int
    generatedAt: str


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    patient_id: str = Field(alias="patientId")
