"""The interview report: what the student found and missed, whether their
suspected diagnosis fits, and how they conducted the conversation.

Two model calls, run side by side:

- the *case* call compares the transcript with the patient's facts;
- the *conduct* call looks at how the conversation was run.

The models only judge. They point at moments by turn number and never count or
tell the time: every list, count and timestamp in the report is computed here
from the patient file and the saved turns, so the report cannot disagree with
the case or with itself.
"""

import asyncio
import json
import logging
import re
from datetime import datetime
from typing import Literal

from google import genai
from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from ..config import settings
from ..genai_utils import coerce_json, generate_json, generate_json_openai
from .patients import Patient

logger = logging.getLogger(__name__)

_MAX_OUTPUT_TOKENS = 4000
_THINKING_BUDGET = 512
# First attempt, then one retry.
_TEMPERATURES = (0.2, 0.6)

# The scheme the history of the main complaint is checked against. Every
# current case is a pain case; make this a patient field when one is not.
CHECKLIST_TITLE = "Pain history · SOCRATES"
# (label on the report, what it means to the model)
CHECKLIST = [
    ("Site", "where it is"),
    ("Onset", "when and how it started"),
    ("Character", "what it feels like"),
    ("Radiation", "whether it spreads anywhere"),
    ("Associated", "other symptoms that come with it"),
    ("Time course", "how long it lasts and how it has changed"),
    ("Exacerbating", "what makes it worse or better"),
    ("Severity", "how bad it is"),
]

# More cues than this crowd the report's timeline; the prompt asks for the clearest.
_MAX_CUES = 5


# ── What the models return ────────────────────────────────────────────────────
#
# No defaults and no optional fields: these classes are also the response
# schema, and a required field is one the model cannot leave out.


class MissedHint(BaseModel):
    fact_number: int
    note: str
    try_question: str
    hinted_at_turns: list[int]


class ChecklistMark(BaseModel):
    item_number: int
    status: Literal["covered", "partly", "missed"]
    note: str


class FoundFact(BaseModel):
    # The evidence comes first, so the model has to find it before it can
    # claim the fact; the code checks it against the transcript.
    turn: int
    quote: str
    fact_number: int


class CaseGen(BaseModel):
    found_facts: list[FoundFact]
    diagnosis_verdict: Literal["correct", "partly", "incorrect"]
    diagnosis_comment: str
    missed_hints: list[MissedHint]
    checklist: list[ChecklistMark]


class QuestionKind(BaseModel):
    turn: int
    kind: Literal["open", "closed"]


class Cue(BaseModel):
    turn: int
    label: str
    # The student's turn that picked the cue up; 0 when none did. Asking for
    # the turn, not a yes/no, keeps the verdict tied to the transcript.
    followed_up_turn: int


class BestMoment(BaseModel):
    turn: int
    text: str


class Phase(BaseModel):
    label: str
    first_turn: int
    last_turn: int
    tone: Literal["neutral", "good", "warn"]
    note: str


class ConductGen(BaseModel):
    went_well: list[str] = Field(max_length=3)
    to_improve: list[str] = Field(max_length=3)
    questions: list[QuestionKind]
    open_questions_comment: str
    cues: list[Cue]
    cues_comment: str
    best_moment: BestMoment
    phases: list[Phase]
    timeline_comment: str


# ── What the models are given ─────────────────────────────────────────────────


def _transcript(conversation: list[dict]) -> str:
    """Numbered turns. The numbers are how the models point at a moment."""
    return "\n".join(
        f"[{i}] {'Student' if turn['role'] == 'user' else 'Patient'}: {turn['text']}"
        for i, turn in enumerate(conversation, start=1)
    )


def _case_contents(patient: Patient, conversation: list[dict], suspected: str) -> str:
    facts = "\n".join(
        f"{i}. {'KEY ' if f.key else ''}{f.topic}: {f.fact}"
        for i, f in enumerate(patient.facts, start=1)
    )
    checklist = "\n".join(
        f"{i}. {label}: {meaning}"
        for i, (label, meaning) in enumerate(CHECKLIST, start=1)
    )
    return (
        f"## Patient facts\n\n{facts}\n\n"
        f"## Actual diagnosis\n\n{patient.diagnosis}\n\n"
        f"## Student's suspected diagnosis\n\n{suspected}\n\n"
        f"## Checklist\n\n{checklist}\n\n"
        f"## Transcript\n\n{_transcript(conversation)}\n"
    )


def _conduct_contents(patient: Patient, conversation: list[dict]) -> str:
    guarded = "\n".join(
        f"- {f.topic}: {f.fact}" for f in patient.facts if f.disclosure == "guarded"
    )
    return (
        f"## What this patient holds back\n\n{guarded or '(nothing in particular)'}\n\n"
        f"## Transcript\n\n{_transcript(conversation)}\n"
    )


# ── The report ────────────────────────────────────────────────────────────────


def _clock(seconds: float) -> str:
    whole = max(0, int(seconds))
    return f"{whole // 60:02d}:{whole % 60:02d}"


def _turn_seconds(conversation: list[dict], started_at: datetime | None) -> list[float]:
    """Seconds from the start of the session to each turn.

    A turn's time is when it was saved, which is when the exchange it belongs
    to finished: a question and its answer share one time. Turns without a
    time (or with no session start to measure from) count as 0.
    """
    seconds: list[float] = []
    for turn in conversation:
        at = turn.get("at")
        elapsed = (at - started_at).total_seconds() if at and started_at else 0.0
        # Never run backwards, whatever the clocks say.
        seconds.append(max(elapsed, seconds[-1] if seconds else 0.0))
    return seconds


def _words(text: str) -> str:
    return " ".join(re.findall(r"\w+", text.lower()))


def _found_numbers(case: CaseGen, conversation: list[dict]) -> set[int]:
    """The facts the model marked found *and* backed with the patient's words.

    A claim without a quote that is really in the patient turn it names is
    dropped: the model is not trusted to have read the transcript.
    """
    found: set[int] = set()
    for claim in case.found_facts:
        if not 1 <= claim.turn <= len(conversation):
            continue
        turn = conversation[claim.turn - 1]
        quote = _words(claim.quote)
        if turn["role"] == "ai" and quote and quote in _words(turn["text"]):
            found.add(claim.fact_number)
    return found


def _facts(
    patient: Patient, found_numbers: set[int], case: CaseGen, hint_time
) -> tuple[list[dict], list[dict]]:
    """``hint_time(turn)``: seconds for one of the patient's turns, else None."""
    hints = {hint.fact_number: hint for hint in case.missed_hints}
    found: list[dict] = []
    missed: list[dict] = []
    for i, fact in enumerate(patient.facts, start=1):
        entry = {"topic": fact.topic, "fact": fact.fact, "key": fact.key}
        if i in found_numbers:
            found.append(entry)
            continue
        if hint := hints.get(i):
            note = hint.note.strip()
            # A question and its answer share a time: say each time once.
            times = dict.fromkeys(
                _clock(at)
                for turn in hint.hinted_at_turns
                if (at := hint_time(turn)) is not None
            )
            if times:
                note = f"{note} Hinted at {' and '.join(times)}."
            entry["note"] = note
            entry["tryQuestion"] = hint.try_question.strip().strip('"“”')
        missed.append(entry)
    return found, missed


def _checklist(case: CaseGen) -> dict | None:
    marks = {mark.item_number: mark for mark in case.checklist}
    if not marks:
        return None
    items = []
    for i, (label, _) in enumerate(CHECKLIST, start=1):
        mark = marks.get(i)
        items.append(
            {
                "label": label,
                "status": mark.status if mark else "missed",
                "note": mark.note if mark else "Not asked",
            }
        )
    return {"title": CHECKLIST_TITLE, "items": items}


def _timeline(
    conduct: ConductGen, cues: list[tuple[int, bool]], when, turn_count: int
) -> dict | None:
    phases = []
    start = 0.0
    for phase in sorted(conduct.phases, key=lambda p: p.first_turn):
        end = when(min(max(phase.last_turn, 1), turn_count))
        # A stretch that ends where the last one did has no width to draw.
        if end is None or end <= start:
            continue
        entry = {
            "label": phase.label,
            "startSeconds": start,
            "endSeconds": end,
            "tone": phase.tone,
        }
        if phase.note.strip():
            entry["note"] = phase.note.strip()
        phases.append(entry)
        start = end
    if not phases:
        return None

    # `cues`: a patient turn, and whether the student followed it up.
    markers = [
        {
            "atSeconds": when(turn),
            "kind": "good" if followed_up else "missed",
            "label": "Cue followed up" if followed_up else "Missed cue",
        }
        for turn, followed_up in cues
    ]
    best = conduct.best_moment
    if (at := when(best.turn)) is not None and best.text.strip():
        markers.append({"atSeconds": at, "kind": "good", "label": "Best moment"})
    markers.sort(key=lambda m: m["atSeconds"])
    return {"phases": phases, "markers": markers, "comment": conduct.timeline_comment}


def build_payload(
    patient: Patient,
    suspected: str,
    case: CaseGen,
    conduct: ConductGen,
    conversation: list[dict],
    started_at: datetime | None = None,
) -> dict:
    """The stored and displayed report. Pure, so it can be tested offline.

    Optional blocks are left out when there is nothing to show; the report
    screen draws a block only when its field is present.
    """
    seconds = _turn_seconds(conversation, started_at)

    def when(turn: int) -> float | None:
        """Seconds into the session for a turn number, or None if no such turn."""
        return seconds[turn - 1] if 1 <= turn <= len(seconds) else None

    def said_by(turn: int, role: str) -> bool:
        return when(turn) is not None and conversation[turn - 1]["role"] == role

    found, missed = _facts(
        patient,
        _found_numbers(case, conversation),
        case,
        lambda turn: when(turn) if said_by(turn, "ai") else None,
    )
    payload: dict = {
        "suspectedDiagnosis": suspected,
        "actualDiagnosis": patient.diagnosis,
        "diagnosisVerdict": case.diagnosis_verdict,
        "diagnosisComment": case.diagnosis_comment,
        "found": found,
        "missed": missed,
        "wentWell": conduct.went_well,
        "toImprove": conduct.to_improve,
    }

    # One verdict per student turn; the counts are ours, not the model's.
    kinds = {q.turn: q.kind for q in conduct.questions if said_by(q.turn, "user")}
    if kinds:
        payload["openQuestions"] = {
            "count": sum(kind == "open" for kind in kinds.values()),
            "total": len(kinds),
            "comment": conduct.open_questions_comment,
        }

    # A cue is the patient's, and it is followed up by something the student
    # says afterwards. One turn can hold several cues.
    cues = [
        (
            cue.turn,
            cue.turn < cue.followed_up_turn and said_by(cue.followed_up_turn, "user"),
        )
        for cue in conduct.cues
        if said_by(cue.turn, "ai")
    ][:_MAX_CUES]
    if cues:
        payload["cuesFollowedUp"] = {
            "count": sum(followed_up for _, followed_up in cues),
            "total": len(cues),
            "comment": conduct.cues_comment,
        }

    if checklist := _checklist(case):
        payload["checklist"] = checklist

    # A best moment is something the student said.
    best = conduct.best_moment
    if said_by(best.turn, "user") and best.text.strip():
        payload["bestMoment"] = {"atSeconds": when(best.turn), "text": best.text}

    if timeline := _timeline(conduct, cues, when, len(conversation)):
        payload["timeline"] = timeline

    return payload


# ── The calls ─────────────────────────────────────────────────────────────────


async def _generate(
    provider: str,
    label: str,
    prompt: str,
    contents: str,
    schema: type,
    temperature: float,
) -> str:
    common = dict(
        system_instruction=prompt,
        contents=contents,
        schema=schema,
        temperature=temperature,
        max_output_tokens=_MAX_OUTPUT_TOKENS,
    )
    if provider == "openai":
        client = AsyncOpenAI(api_key=settings.openai_api_key)
        return await generate_json_openai(client, label, **common)
    return await generate_json(
        genai.Client(api_key=settings.gemini_api_key),
        label,
        **common,
        # The audience is waiting on this; unbounded reasoning took 9 s and
        # ate the output budget.
        thinking_budget=_THINKING_BUDGET,
    )


async def _call(provider: str, label: str, contents: str, schema: type[BaseModel]):
    """One call with one retry. Returns ``(parsed, raw)``; raises if both fail."""
    prompt = (settings.prompts_dir / f"{label}.md").read_text()
    for temperature in _TEMPERATURES:
        raw = await _generate(provider, label, prompt, contents, schema, temperature)
        try:
            return schema.model_validate(coerce_json(raw)), raw
        except Exception as exc:
            if temperature == _TEMPERATURES[-1]:
                raise
            logger.warning("[%s] invalid model output, retrying: %s", label, exc)
    raise AssertionError("unreachable")


async def generate_feedback(
    patient: Patient,
    conversation: list[dict],
    suspected: str,
    provider: str,
    started_at: datetime | None = None,
) -> tuple[dict, str]:
    """Return ``(payload, raw_model_output)``. Raises if either call fails.

    ``conversation`` is the saved turns in order, each with ``role``, ``text``
    and ``at`` (when it was saved); ``started_at`` is when the session began.
    """
    (case, case_raw), (conduct, conduct_raw) = await asyncio.gather(
        _call(
            provider,
            "feedback_case",
            _case_contents(patient, conversation, suspected),
            CaseGen,
        ),
        _call(
            provider,
            "feedback_conduct",
            _conduct_contents(patient, conversation),
            ConductGen,
        ),
    )
    payload = build_payload(patient, suspected, case, conduct, conversation, started_at)
    return payload, json.dumps({"case": case_raw, "conduct": conduct_raw})
