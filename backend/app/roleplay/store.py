"""Database access for the roleplay and its report.

Messages are persisted per-turn so the conversation survives restarts and can be
replayed when a session is resumed. Each helper opens its own short-lived Session
because the WS handler runs outside the request lifecycle.

``training_session_reports`` holds one row per session (UNIQUE on
``training_session_id``) and is only ever written through ``_write_report_row``'s
single upsert statement — never read-then-write.
"""

import logging
import uuid

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from ..db import SessionLocal
from ..models import TrainingSession, TrainingSessionMessage, TrainingSessionReport

logger = logging.getLogger(__name__)


# ── Messages ──────────────────────────────────────────────────────────────────


def _next_turn_index(db: Session, training_session_id: str) -> int:
    """Monotonic per-session counter, used for ordering messages."""
    last = (
        db.query(TrainingSessionMessage.turn_index)
        .filter(TrainingSessionMessage.training_session_id == training_session_id)
        .order_by(TrainingSessionMessage.turn_index.desc())
        .first()
    )
    return (last[0] + 1) if last else 0


def persist_rows(
    training_session_id: str,
    rows: list[tuple[str, str, str | None, str | None]],
) -> None:
    """Insert ``(role, text, message_type, parent_message_id)`` rows atomically.

    Rows with empty text are skipped; the rest get consecutive turn indices.
    Failures are logged, never raised.
    """
    rows = [r for r in rows if r[1]]
    if not rows:
        return
    db: Session = SessionLocal()
    try:
        base_idx = _next_turn_index(db, training_session_id)
        db.add_all(
            TrainingSessionMessage(
                training_session_id=training_session_id,
                role=role,
                message_type=message_type,
                text=text,
                turn_index=base_idx + i,
                parent_message_id=parent_message_id,
            )
            for i, (role, text, message_type, parent_message_id) in enumerate(rows)
        )
        db.commit()
    except Exception as exc:
        logger.warning(
            "[roleplay:%s] Failed to persist messages: %s",
            training_session_id[:8],
            exc,
        )
        db.rollback()
    finally:
        db.close()


def load_conversation_history(training_session_id: str) -> list[dict]:
    """Reload the turn history for a session: ``role``, ``text`` and ``at``
    (when the turn was saved, which the report uses to place it in time)."""
    db: Session = SessionLocal()
    try:
        rows = (
            db.query(
                TrainingSessionMessage.role,
                TrainingSessionMessage.text,
                TrainingSessionMessage.created_at,
            )
            .filter(
                TrainingSessionMessage.training_session_id == training_session_id,
                TrainingSessionMessage.role.in_(("user", "ai")),
            )
            .order_by(
                TrainingSessionMessage.turn_index.asc(),
                TrainingSessionMessage.created_at.asc(),
            )
            .all()
        )
        return [
            {"role": role, "text": text, "at": at} for role, text, at in rows if text
        ]
    except Exception as exc:
        logger.warning(
            "[roleplay:%s] Failed to load conversation history: %s",
            training_session_id[:8],
            exc,
        )
        return []
    finally:
        db.close()


# ── Report ────────────────────────────────────────────────────────────────────


_EXCLUDED = pg_insert(TrainingSessionReport.__table__).excluded


def _write_report_row(
    training_session_id: str,
    *,
    payload: dict,
    raw_response: str | None,
    generation_version: int,
    set_: dict,
    what: str,
) -> None:
    """Insert or update the one report row for a session. Best-effort.

    One statement, not read-then-write: ``training_session_reports`` is UNIQUE
    on ``training_session_id``, so two concurrent regenerates would both see
    "no row", both INSERT, and the loser would hit a unique violation. Let the
    database settle it. ``set_`` decides what a conflict overwrites — the
    caller's choice, because the failure path must not clobber a good payload.
    Its values come from ``TrainingSessionReport.__table__.excluded``.
    """
    db: Session = SessionLocal()
    try:
        stmt = pg_insert(TrainingSessionReport.__table__).values(
            id=str(uuid.uuid4()),
            training_session_id=training_session_id,
            payload=payload,
            raw_response=raw_response,
            generation_version=generation_version,
        )
        stmt = stmt.on_conflict_do_update(
            index_elements=[TrainingSessionReport.training_session_id],
            set_=set_,
        )
        db.execute(stmt)

        # Flip the parent session to "completed". Done even when generation
        # failed: the conversation is over, only the write-up broke.
        session_row = (
            db.query(TrainingSession)
            .filter(TrainingSession.id == training_session_id)
            .first()
        )
        if session_row is not None and session_row.status != "completed":
            session_row.status = "completed"

        db.commit()
    except Exception as exc:
        logger.warning(
            "[roleplay:%s] Failed to persist %s: %s",
            training_session_id[:8],
            what,
            exc,
        )
        db.rollback()
    finally:
        db.close()


def persist_failed_raw(training_session_id: str, raw_response: str) -> None:
    """Store the raw model output when validation fails.

    Overwrites ``raw_response`` only, so a previously-good ``payload`` survives
    a failed regenerate. ``generated_at`` is not bumped: no new report was
    produced.
    """
    _write_report_row(
        training_session_id,
        # Placeholder on the insert branch: we tried, we have the model text,
        # we could not parse it.
        payload={},
        raw_response=raw_response,
        generation_version=1,
        set_={"raw_response": _EXCLUDED.raw_response},
        what="failed-raw row",
    )


def get_existing_payload(training_session_id: str) -> dict | None:
    db: Session = SessionLocal()
    try:
        row = (
            db.query(TrainingSessionReport)
            .filter(TrainingSessionReport.training_session_id == training_session_id)
            .first()
        )
        if row is None or not row.payload:
            return None
        return row.payload
    except Exception as exc:
        logger.warning(
            "[roleplay:%s] Failed to read existing report: %s",
            training_session_id[:8],
            exc,
        )
        return None
    finally:
        db.close()


def upsert_report(
    training_session_id: str,
    payload: dict,
    *,
    raw_response: str | None = None,
    generation_version: int = 1,
) -> None:
    """Insert or replace the report row for a session. Last writer wins, which
    is the intended semantics for "regenerate this report"."""
    _write_report_row(
        training_session_id,
        payload=payload,
        raw_response=raw_response,
        generation_version=generation_version,
        set_={
            "payload": _EXCLUDED.payload,
            "raw_response": _EXCLUDED.raw_response,
            "generation_version": _EXCLUDED.generation_version,
            # Bump so reports order by the regeneration, not the first run.
            "generated_at": func.now(),
        },
        what="report",
    )
