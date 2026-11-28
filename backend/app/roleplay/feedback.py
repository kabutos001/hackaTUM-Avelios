"""Feedback after the conversation: what the student found, what they missed,
whether their suspected diagnosis fits, and how they conducted the conversation.

One model call. The model only judges what needs judgment (which facts came
out, the diagnosis, the conduct); which facts were *missed* is computed here
from the patient file, so the lists can never disagree with the case.
"""

import logging
from typing import Literal

from google import genai
from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from ..config import settings
from ..genai_utils import coerce_json, generate_json, generate_json_openai
from .patients import Patient

logger = logging.getLogger(__name__)

_MAX_OUTPUT_TOKENS = 3000
_THINKING_BUDGET = 512
# First attempt, then one retry.
_TEMPERATURES = (0.2, 0.6)


class FeedbackGen(BaseModel):
    found_fact_numbers: list[int]
    diagnosis_verdict: Literal["correct", "partly", "incorrect"]
    diagnosis_comment: str
    went_well: list[str] = Field(max_length=3)
    to_improve: list[str] = Field(max_length=3)


def _contents(patient: Patient, conversation: list[dict], suspected: str) -> str:
    facts = "\n".join(
        f"{i}. {'KEY ' if f.key else ''}{f.topic}: {f.fact}"
        for i, f in enumerate(patient.facts, start=1)
    )
    transcript = "\n".join(
        f"{'Student' if turn['role'] == 'user' else 'Patient'}: {turn['text']}"
        for turn in conversation
    )
    return (
        f"## Patient facts\n\n{facts}\n\n"
        f"## Actual diagnosis\n\n{patient.diagnosis}\n\n"
        f"## Student's suspected diagnosis\n\n{suspected}\n\n"
        f"## Transcript\n\n{transcript}\n"
    )


def build_payload(patient: Patient, suspected: str, gen: FeedbackGen) -> dict:
    """The stored and displayed feedback. Pure, so it can be tested offline."""
    found_numbers = set(gen.found_fact_numbers)
    found: list[dict] = []
    missed: list[dict] = []
    for i, fact in enumerate(patient.facts, start=1):
        entry = {"topic": fact.topic, "fact": fact.fact, "key": fact.key}
        (found if i in found_numbers else missed).append(entry)
    return {
        "suspectedDiagnosis": suspected,
        "actualDiagnosis": patient.diagnosis,
        "diagnosisVerdict": gen.diagnosis_verdict,
        "diagnosisComment": gen.diagnosis_comment,
        "found": found,
        "missed": missed,
        "wentWell": gen.went_well,
        "toImprove": gen.to_improve,
    }


async def _generate(provider: str, prompt: str, contents: str, temperature: float):
    common = dict(
        system_instruction=prompt,
        contents=contents,
        schema=FeedbackGen,
        temperature=temperature,
        max_output_tokens=_MAX_OUTPUT_TOKENS,
    )
    if provider == "openai":
        client = AsyncOpenAI(api_key=settings.openai_api_key)
        return await generate_json_openai(client, "feedback", **common)
    return await generate_json(
        genai.Client(api_key=settings.gemini_api_key),
        "feedback",
        **common,
        # The audience is waiting on this call; unbounded reasoning took 9 s
        # and ate the output budget.
        thinking_budget=_THINKING_BUDGET,
    )


async def generate_feedback(
    patient: Patient, conversation: list[dict], suspected: str, provider: str
) -> tuple[dict, str]:
    """Return ``(payload, raw_model_output)``. Raises if both attempts fail."""
    prompt = (settings.prompts_dir / "feedback.md").read_text()
    contents = _contents(patient, conversation, suspected)
    for temperature in _TEMPERATURES:
        raw = await _generate(provider, prompt, contents, temperature)
        try:
            gen = FeedbackGen.model_validate(coerce_json(raw))
        except Exception as exc:
            if temperature == _TEMPERATURES[-1]:
                raise
            logger.warning("[feedback] invalid model output, retrying: %s", exc)
            continue
        return build_payload(patient, suspected, gen), raw
    raise AssertionError("unreachable")
