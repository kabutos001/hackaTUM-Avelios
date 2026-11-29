"""Examinations the student can request during the interview.

None is available at the start: each unlocks once the doctor explicitly asks
for it, and its findings cover only what they asked for (see ``progress.py``).

The findings are written by a text model from the patient's facts, the
diagnosis, the conversation so far and the earlier findings. They have to read
like a real result: values and observations only, no interpretation, and never
the diagnosis. A finding points somewhere only together with the history.
"""

import re
from typing import NamedTuple

from pydantic import BaseModel

from ..config import settings
from .exam_images import image_for
from .feedback import _transcript
from .model_calls import call_json
from .patients import Patient
from .raw_results import (
    GEN_SCHEMA,
    RAW_KIND,
    EcgGen,
    Finding,
    LabsGen,
    VitalsGen,
    ecg_findings,
    labs_findings,
    vitals_findings,
)

# Entries that interpret rather than report; dropped if the model adds them.
_INTERPRETATION = re.compile(
    r"impression|summary|conclusion|interpretation|assessment", re.IGNORECASE
)

# Some reasoning keeps the values consistent with each other and the case.
_THINKING_BUDGET = 512
# Gemini counts the reasoning against the output cap, and a full lab sheet of
# 25 values is about 1000 tokens: at 1500 it was cut off mid-JSON (2026-11-29).
_MAX_OUTPUT_TOKENS = 3000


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
        "glucose, liver enzymes, CRP and the specific markers a clinician would "
        "order for this presentation (for example cardiac troponin and CK for "
        "chest, arm or upper abdominal discomfort, lipase for upper abdominal "
        "pain); never leave those out",
    ),
    "ultrasound": Exam(
        "Ultrasound", "bedside ultrasound of the region relevant to the complaint"
    ),
    "chest_xray": Exam("Chest X-ray", "a PA chest radiograph"),
    "ct": Exam("CT scan", "a CT of the region relevant to the complaint"),
}


class ExamGen(BaseModel):
    findings: list[Finding]


def catalog() -> list[dict]:
    return [{"id": exam_id, "label": exam.label} for exam_id, exam in CATALOG.items()]


def _trace_lines(raw: dict | None) -> str:
    """What an earlier ECG showed beyond its printed numbers."""
    if not raw or raw.get("kind") != "ecg":
        return ""
    trace = raw["trace"]
    shifts = ", ".join(f"{s['lead']} {s['mm']:+g} mm" for s in trace["st_shift"])
    return (
        f"\n- Rhythm: {trace['rhythm']}"
        f"\n- ST deviation: {shifts or 'none'}"
        f"\n- Inverted T: {', '.join(trace['t_inverted']) or 'none'}"
        f"\n- Pathological Q: {', '.join(trace['q_waves']) or 'none'}"
    )


def _contents(
    patient: Patient,
    conversation: list[dict],
    exam_id: str,
    request: str,
    earlier: list[tuple[str, list[dict], dict | None]],
    image: str | None = None,
) -> str:
    label, covers = CATALOG[exam_id]
    facts = "\n".join(f"- {f.topic}: {f.fact}" for f in patient.facts)
    earlier_text = (
        "\n\n".join(
            f"### {CATALOG[e].label if e in CATALOG else e}\n"
            + "\n".join(f"- {f['label']}: {f['value']} ({f['flag']})" for f in found)
            + _trace_lines(raw)
            for e, found, raw in earlier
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
        + (
            f"\n## The image shown with this result (match it exactly)\n\n{image}\n"
            if image
            else ""
        )
    )


def _clean(findings: list[Finding]) -> list[dict]:
    return [
        f.model_dump()
        for f in findings
        if f.label.strip() and not _INTERPRETATION.search(f.label)
    ]


async def generate_findings(
    patient: Patient,
    conversation: list[dict],
    exam_id: str,
    request: str,
    earlier: list[tuple[str, list[dict], dict | None]],
    provider: str,
) -> tuple[list[dict], dict | None]:
    """The findings for one examination, as ``[{label, value, flag}]``, and
    for an ECG, the vital signs or labs also the raw result (see
    ``raw_results.py``), or ``None``."""
    image = image_for(patient.id, exam_id)
    kind = RAW_KIND.get(exam_id)
    output = (settings.prompts_dir / f"examination_{kind or 'findings'}.md").read_text()
    gen = await call_json(
        provider,
        "examination",
        _contents(
            patient,
            conversation,
            exam_id,
            request,
            earlier,
            image.description if image else None,
        ),
        GEN_SCHEMA[kind] if kind else ExamGen,
        thinking_budget=_THINKING_BUDGET,
        extra_instructions=output,
        max_output_tokens=_MAX_OUTPUT_TOKENS,
    )
    if isinstance(gen, EcgGen):
        found = [f for f in ecg_findings(gen) if not _INTERPRETATION.search(f["label"])]
        return found, {"kind": "ecg", "trace": gen.trace.model_dump()}
    if isinstance(gen, VitalsGen):
        vitals = gen.vitals.model_dump()
        if all(v is None for v in vitals.values()):
            raise ValueError("The vital signs came back empty")
        return vitals_findings(gen.vitals), {"kind": "vitals", "vitals": vitals}
    if isinstance(gen, LabsGen):
        findings = labs_findings(gen.labs)
        if not findings:
            raise ValueError("The lab sheet came back empty")
        labs = [lab.model_dump() for lab in gen.labs if lab.name.strip()]
        return findings, {"kind": "labs", "labs": labs}
    return _clean(gen.findings), None
