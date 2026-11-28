"""Examinations the student can request during the interview.

None is available at the start: each unlocks once the doctor explicitly asks
for it, and its findings cover only what they asked for (see ``progress.py``).

The findings are written by a text model from the patient's facts, the
diagnosis, the conversation so far and the earlier findings. They have to read
like a real result: values and observations only, no interpretation, and never
the diagnosis. A finding points somewhere only together with the history.
"""

import re
from typing import Literal, NamedTuple

from pydantic import BaseModel

from .feedback import _transcript
from .model_calls import call_json
from .patients import Patient

# Entries that interpret rather than report; dropped if the model adds them.
_INTERPRETATION = re.compile(
    r"impression|summary|conclusion|interpretation|assessment", re.IGNORECASE
)

# Some reasoning keeps the values consistent with each other and the case.
_THINKING_BUDGET = 512


class Exam(NamedTuple):
    label: str
    # What the result covers, for the models.
    covers: str


CATALOG: dict[str, Exam] = {
    "vitals": Exam(
        "Vital signs",
        "blood pressure, heart rate, respiratory rate, oxygen saturation, temperature",
    ),
    "physical": Exam(
        "Physical examination",
        "general appearance, heart and lung auscultation, abdomen, and the "
        "regions relevant to the complaint",
    ),
    "ecg": Exam("ECG", "a 12-lead resting ECG: rhythm, rate, axis, intervals, ST/T"),
    "small_blood_count": Exam(
        "Small blood count",
        "haemoglobin, haematocrit, white cells, platelets, red cell indices",
    ),
    "large_blood_count": Exam(
        "Large blood count",
        "full blood count with differential, plus electrolytes, creatinine, "
        "glucose, liver enzymes, CRP and other markers a clinician would order "
        "for this presentation",
    ),
    "ultrasound": Exam(
        "Ultrasound", "bedside ultrasound of the region relevant to the complaint"
    ),
    "chest_xray": Exam("Chest X-ray", "a PA chest radiograph"),
    "ct": Exam("CT scan", "a CT of the region relevant to the complaint"),
}


class Finding(BaseModel):
    label: str
    value: str
    flag: Literal["normal", "high", "low", "abnormal"]


class ExamGen(BaseModel):
    findings: list[Finding]


def catalog() -> list[dict]:
    return [{"id": exam_id, "label": exam.label} for exam_id, exam in CATALOG.items()]


def _contents(
    patient: Patient,
    conversation: list[dict],
    exam_id: str,
    request: str,
    earlier: list[tuple[str, list[dict]]],
) -> str:
    label, covers = CATALOG[exam_id]
    facts = "\n".join(f"- {f.topic}: {f.fact}" for f in patient.facts)
    earlier_text = (
        "\n\n".join(
            f"### {CATALOG[e].label if e in CATALOG else e}\n"
            + "\n".join(f"- {f['label']}: {f['value']} ({f['flag']})" for f in found)
            for e, found in earlier
        )
        or "(none)"
    )
    return (
        f"## Patient\n\n{patient.name}, {patient.age}, {patient.occupation}.\n\n"
        f"## Patient facts (ground truth)\n\n{facts}\n\n"
        f"## Actual diagnosis (never name it)\n\n{patient.diagnosis}\n\n"
        f"## Earlier examination results (stay consistent with them)\n\n"
        f"{earlier_text}\n\n"
        f"## Conversation so far\n\n{_transcript(conversation) or '(nothing yet)'}\n\n"
        f"## Examination\n\n{label} (in full: {covers})\n\n"
        f"## What the doctor asked for (report only this)\n\n{request or label}\n"
    )


async def generate_findings(
    patient: Patient,
    conversation: list[dict],
    exam_id: str,
    request: str,
    earlier: list[tuple[str, list[dict]]],
    provider: str,
) -> list[dict]:
    """The findings for one examination, as ``[{label, value, flag}]``."""
    gen = await call_json(
        provider,
        "examination",
        _contents(patient, conversation, exam_id, request, earlier),
        ExamGen,
        thinking_budget=_THINKING_BUDGET,
    )
    return [
        f.model_dump()
        for f in gen.findings
        if f.label.strip() and not _INTERPRETATION.search(f.label)
    ]
