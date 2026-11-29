import uuid
from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base
from .id_utils import PREFIX_TRAINING_SESSION, make_id

# Width budget for prefixed IDs: 3-char prefix + "_" + 8 hex chars = 12 chars,
# with comfortable headroom for future prefix changes. Used everywhere a
# prefixed entity is referenced as a PK or FK.
PREFIXED_ID_LEN = 40


class TrainingSession(Base):
    __tablename__ = "training_sessions"

    id: Mapped[str] = mapped_column(
        String(PREFIXED_ID_LEN),
        primary_key=True,
        default=lambda: make_id(PREFIX_TRAINING_SESSION),
    )
    name: Mapped[str | None] = mapped_column(Text, nullable=True)
    # File stem of the patient under ``app/patients/``. Nullable only so the
    # column could be added to existing rows; the API always sets it.
    patient_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # What the student thinks is wrong, entered after the conversation.
    suspected_diagnosis: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")
    # Which models run the session: "gemini" or "openai".
    provider: Mapped[str] = mapped_column(
        String(20), nullable=False, default="gemini", server_default="gemini"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class TrainingSessionMessage(Base):
    """One message in a training session's conversation history.

    Persisted incrementally as turns happen so the conversation survives
    server restarts and can be replayed when a session is resumed. Audio is
    intentionally not stored — it's regeneratable from text and would
    otherwise dominate table size.
    """

    __tablename__ = "training_session_messages"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    training_session_id: Mapped[str] = mapped_column(
        String(PREFIXED_ID_LEN),
        ForeignKey("training_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # 'user' (the trainee), 'ai' (the simulated counterpart), or 'system'
    # (programmatic notes / scaffolding).
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    # Orthogonal to role: 'reply' for normal conversation turns. Nullable for
    # system messages where it doesn't apply.
    message_type: Mapped[str | None] = mapped_column(String(16), nullable=True)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    # Monotonic per session, used for chronological ordering.
    turn_index: Mapped[int] = mapped_column(Integer, nullable=False)
    parent_message_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("training_session_messages.id", ondelete="SET NULL"),
        nullable=True,
    )
    # Free-form metadata: latency, model used, token counts, etc. Opt-in
    # extras without schema churn.
    meta: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class TrainingSessionReport(Base):
    """Final report generated for a training session.

    One report per session. Stored as JSONB so the structure can evolve with
    the report generator without schema migrations.
    """

    __tablename__ = "training_session_reports"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    training_session_id: Mapped[str] = mapped_column(
        String(PREFIXED_ID_LEN),
        ForeignKey("training_sessions.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    # Bump when the report generator changes shape, so the frontend can detect
    # stale rows instead of crashing on them.
    generation_version: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default="1"
    )
    # The raw model output, kept even when JSON parsing fails downstream.
    raw_response: Mapped[str | None] = mapped_column(Text, nullable=True)
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class TrainingSessionExamination(Base):
    """An examination the student requested during the interview, with its
    findings. Generated once and kept, so a result never changes on reload."""

    __tablename__ = "training_session_examinations"
    __table_args__ = (
        UniqueConstraint(
            "training_session_id", "exam", name="uq_examination_session_exam"
        ),
    )

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    training_session_id: Mapped[str] = mapped_column(
        String(PREFIXED_ID_LEN),
        ForeignKey("training_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # An id from the catalogue in roleplay/examinations.py, e.g. "ecg".
    exam: Mapped[str] = mapped_column(String(40), nullable=False)
    # What the doctor asked for in their own words, e.g. "blood pressure".
    # The findings cover only this.
    request: Mapped[str] = mapped_column(Text, nullable=False, server_default="")
    # What the screen shows: [{"label", "value", "flag"}].
    findings: Mapped[list] = mapped_column(JSONB, nullable=False)
    # What the instrument shows, for the student to read themselves:
    # {"kind": "ecg", "trace": {...}}, {"kind": "vitals", "vitals": {...}} or
    # {"kind": "labs", "labs": [...]}. None for exams reported in words only.
    raw: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
