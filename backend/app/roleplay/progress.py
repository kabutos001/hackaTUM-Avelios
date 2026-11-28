"""Which examinations the doctor has asked for so far, and what exactly.

One quick text-model call, made after every patient reply. Nothing is unlocked
at the start. An examination unlocks only when the student explicitly says they
want to do it ("let me take your blood pressure", "we'll do an ECG"), and the
call also returns what exactly they asked for, so the findings can cover just
that. The model is given neither the patient's facts nor the diagnosis.
"""

from pydantic import BaseModel

from .examinations import CATALOG
from .feedback import _transcript
from .model_calls import call_json


class RequestedExam(BaseModel):
    exam: str
    request: str


class ProgressGen(BaseModel):
    requested_exams: list[RequestedExam]


def _progress_contents(conversation: list[dict]) -> str:
    exams = "\n".join(
        f"- `{exam_id}`: {exam.label} ({exam.covers})"
        for exam_id, exam in CATALOG.items()
    )
    return (
        f"## Examinations\n\n{exams}\n\n"
        f"## Conversation so far\n\n{_transcript(conversation)}\n"
    )


def build_progress(gen: ProgressGen) -> dict:
    """The payload for the screen. Pure, so it can be tested offline.

    Unknown exam ids are dropped; several requests for one exam are joined.
    Exams come in catalogue order.
    """
    requests: dict[str, list[str]] = {}
    for item in gen.requested_exams:
        if item.exam in CATALOG and item.request.strip():
            requests.setdefault(item.exam, []).append(item.request.strip())
    return {
        "unlockedExams": [
            {"exam": exam_id, "request": "; ".join(dict.fromkeys(requests[exam_id]))}
            for exam_id in CATALOG
            if exam_id in requests
        ],
    }


async def generate_progress(conversation: list[dict], provider: str) -> dict:
    """The examinations asked for in the conversation so far."""
    if not conversation:
        return build_progress(ProgressGen(requested_exams=[]))
    gen = await call_json(
        provider, "progress", _progress_contents(conversation), ProgressGen
    )
    return build_progress(gen)
