import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import TrainingSession, TrainingSessionMessage, TrainingSessionReport
from ..roleplay.feedback import generate_feedback
from ..roleplay.patients import get_patient
from ..roleplay.store import load_conversation_history, upsert_report
from ..schemas import (
    ApiResponse,
    CreateTrainingSessionRequest,
    FeedbackRequest,
    PatientCard,
    TrainingSessionMessageResponse,
    TrainingSessionReportResponse,
    TrainingSessionResponse,
    UpdateTrainingSessionRequest,
    to_iso_utc,
)

logger = logging.getLogger(__name__)

router = APIRouter()


def _session_to_response(session: TrainingSession) -> TrainingSessionResponse:
    patient = get_patient(session.patient_id)
    return TrainingSessionResponse(
        id=session.id,
        name=session.name,
        patient=PatientCard(**patient.model_dump()) if patient else None,
        suspectedDiagnosis=session.suspected_diagnosis,
        status=session.status,
        provider=session.provider,
        createdAt=to_iso_utc(session.created_at),
        updatedAt=to_iso_utc(session.updated_at),
    )


def _get_session_or_404(session_id: str, db: Session) -> TrainingSession:
    session = db.get(TrainingSession, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Training session not found")
    return session


@router.post("/", response_model=ApiResponse[TrainingSessionResponse], status_code=201)
def create_training_session(
    body: CreateTrainingSessionRequest, db: Session = Depends(get_db)
):
    if get_patient(body.patientId) is None:
        raise HTTPException(status_code=400, detail="Unknown patientId")
    session = TrainingSession(
        name=body.name,
        patient_id=body.patientId,
        status="draft",
        provider=body.provider,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {"data": _session_to_response(session)}


@router.get("/", response_model=ApiResponse[list[TrainingSessionResponse]])
def list_training_sessions(db: Session = Depends(get_db)):
    sessions = (
        db.query(TrainingSession).order_by(TrainingSession.created_at.desc()).all()
    )
    return {"data": [_session_to_response(s) for s in sessions]}


@router.get("/{session_id}", response_model=ApiResponse[TrainingSessionResponse])
def get_training_session(session_id: str, db: Session = Depends(get_db)):
    return {"data": _session_to_response(_get_session_or_404(session_id, db))}


@router.patch("/{session_id}", response_model=ApiResponse[TrainingSessionResponse])
def update_training_session(
    session_id: str,
    body: UpdateTrainingSessionRequest,
    db: Session = Depends(get_db),
):
    session = _get_session_or_404(session_id, db)
    if body.name is not None:
        session.name = body.name
    if body.status is not None:
        session.status = body.status
    db.commit()
    db.refresh(session)
    return {"data": _session_to_response(session)}


@router.get(
    "/{session_id}/messages",
    response_model=ApiResponse[list[TrainingSessionMessageResponse]],
)
def get_training_session_messages(session_id: str, db: Session = Depends(get_db)):
    """Return persisted conversation history for a session, oldest first."""
    _get_session_or_404(session_id, db)
    rows = (
        db.query(TrainingSessionMessage)
        .filter(TrainingSessionMessage.training_session_id == session_id)
        .order_by(
            TrainingSessionMessage.turn_index.asc(),
            TrainingSessionMessage.created_at.asc(),
        )
        .all()
    )
    return {
        "data": [
            TrainingSessionMessageResponse(
                id=m.id,
                role=m.role,
                messageType=m.message_type,
                text=m.text,
                turnIndex=m.turn_index,
                parentMessageId=m.parent_message_id,
                createdAt=to_iso_utc(m.created_at),
            )
            for m in rows
        ]
    }


@router.get(
    "/{session_id}/report",
    response_model=ApiResponse[TrainingSessionReportResponse | None],
)
def get_training_session_report(session_id: str, db: Session = Depends(get_db)):
    """Return the persisted report for a session, or null if none yet."""
    _get_session_or_404(session_id, db)
    report = (
        db.query(TrainingSessionReport)
        .filter(TrainingSessionReport.training_session_id == session_id)
        .first()
    )
    # An empty payload is the placeholder left by a failed generation.
    if not report or not report.payload:
        return {"data": None}
    return {
        "data": TrainingSessionReportResponse(
            id=report.id,
            payload=report.payload,
            generationVersion=report.generation_version,
            generatedAt=to_iso_utc(report.generated_at),
        )
    }


@router.post("/{session_id}/feedback", response_model=ApiResponse[dict])
async def create_feedback(
    session_id: str, body: FeedbackRequest, db: Session = Depends(get_db)
):
    """Store the student's suspected diagnosis and generate the feedback.

    Calling it again regenerates the feedback with the new diagnosis.
    """
    session = _get_session_or_404(session_id, db)
    patient = get_patient(session.patient_id)
    if patient is None:
        raise HTTPException(status_code=400, detail="Session has no patient")
    if not settings.api_key(session.provider):
        raise HTTPException(
            status_code=500, detail=f"{session.provider} API key not configured"
        )
    conversation = load_conversation_history(session_id)
    if not conversation:
        raise HTTPException(
            status_code=400, detail="There is no conversation to give feedback on."
        )

    suspected = body.suspectedDiagnosis.strip()
    session.suspected_diagnosis = suspected
    db.commit()

    try:
        payload, raw = await generate_feedback(
            patient, conversation, suspected, session.provider, session.created_at
        )
    except Exception as exc:
        logger.error("[feedback] generation failed: %s", exc)
        raise HTTPException(
            status_code=502, detail="Could not generate feedback. Please try again."
        ) from exc

    upsert_report(session_id, payload, raw_response=raw)
    return {"data": payload}
