"""One schema-constrained text-model call with a retry, for the live helpers
(progress and examinations). The report has its own in ``feedback.py``."""

import logging

from google import genai
from openai import AsyncOpenAI
from pydantic import BaseModel

from ..config import settings
from ..genai_utils import coerce_json, generate_json, generate_json_openai

logger = logging.getLogger(__name__)

_MAX_OUTPUT_TOKENS = 1500
# First attempt, then one retry.
_TEMPERATURES = (0.1, 0.5)


async def call_json(
    provider: str,
    label: str,
    contents: str,
    schema: type[BaseModel],
    thinking_budget: int = 0,
    extra_instructions: str = "",
    max_output_tokens: int = _MAX_OUTPUT_TOKENS,
):
    """One call to the prompt ``prompts/<label>.md`` with one retry.

    Returns the parsed ``schema``; raises if both attempts fail.
    ``thinking_budget`` only applies to Gemini; 0 is fastest.
    ``extra_instructions`` is appended to the prompt, e.g. the output format.
    """
    prompt = (settings.prompts_dir / f"{label}.md").read_text()
    if extra_instructions:
        prompt = f"{prompt}\n\n{extra_instructions}"
    for temperature in _TEMPERATURES:
        common = dict(
            system_instruction=prompt,
            contents=contents,
            schema=schema,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
        )
        if provider == "openai":
            client = AsyncOpenAI(api_key=settings.openai_api_key)
            raw = await generate_json_openai(client, label, **common)
        else:
            raw = await generate_json(
                genai.Client(api_key=settings.gemini_api_key),
                label,
                **common,
                thinking_budget=thinking_budget,
            )
        try:
            return schema.model_validate(coerce_json(raw))
        except Exception as exc:
            if temperature == _TEMPERATURES[-1]:
                raise
            logger.warning("[%s] invalid model output, retrying: %s", label, exc)
    raise AssertionError("unreachable")
