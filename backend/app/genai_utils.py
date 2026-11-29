"""Shared helpers for the text-model calls (Gemini and OpenAI)."""

import json
import logging
import re
import time

from google import genai
from google.genai import types
from openai import AsyncOpenAI

from . import costs

logger = logging.getLogger(__name__)

TEXT_MODEL = "gemini-2.5-flash"
OPENAI_TEXT_MODEL = "gpt-4.1-mini"

_JSON_BLOCK_RE = re.compile(r"\{.*\}", re.DOTALL)


def coerce_json(raw: str):
    """Parse the model's JSON, tolerating markdown fences or prose around it.

    Raises ``json.JSONDecodeError`` when no JSON object can be recovered.
    """
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        match = _JSON_BLOCK_RE.search(raw)
        if not match:
            raise
        return json.loads(match.group(0))


async def generate_json(
    client: genai.Client,
    label: str,
    *,
    system_instruction: str | list[types.Part],
    contents: str,
    schema: type,
    temperature: float,
    max_output_tokens: int,
    thinking_budget: int | None = None,
) -> str:
    """One schema-constrained JSON call. Returns the raw text; the caller
    validates it with ``schema.model_validate(coerce_json(raw))`` and decides
    whether to retry.

    Logs timing and token usage, and warns when the output hits the token cap —
    in practice that means the decoder degenerated, not that the answer was long.

    ``thinking_budget`` caps the model's hidden reasoning tokens, which count
    against ``max_output_tokens``; 0 switches reasoning off for a fast answer.
    """
    started = time.monotonic()
    response = await client.aio.models.generate_content(
        model=TEXT_MODEL,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            response_mime_type="application/json",
            response_schema=schema,
            thinking_config=(
                None
                if thinking_budget is None
                else types.ThinkingConfig(thinking_budget=thinking_budget)
            ),
        ),
    )
    elapsed = time.monotonic() - started
    usage = getattr(response, "usage_metadata", None)
    raw_text = (response.text or "").strip()
    # Reasoning tokens count against the cap too.
    output_tokens = (getattr(usage, "candidates_token_count", None) or 0) + (
        getattr(usage, "thoughts_token_count", None) or 0
    )
    logger.info(
        "[genai] %s call — %.1fs, temp=%.2f, prompt_tokens=%s, output_tokens=%s, "
        "raw_chars=%d",
        label,
        elapsed,
        temperature,
        getattr(usage, "prompt_token_count", None),
        output_tokens,
        len(raw_text),
    )
    if output_tokens >= max_output_tokens:
        logger.warning(
            "[genai] %s hit the %d-token output cap — likely decoder degeneration",
            label,
            max_output_tokens,
        )
    return raw_text


async def generate_json_openai(
    client: AsyncOpenAI,
    label: str,
    *,
    system_instruction: str,
    contents: str,
    schema: type,
    temperature: float,
    max_output_tokens: int,
) -> str:
    """``generate_json`` for OpenAI. Same contract: returns the raw text."""
    started = time.monotonic()
    response = await client.chat.completions.create(
        model=OPENAI_TEXT_MODEL,
        messages=[
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": contents},
        ],
        temperature=temperature,
        max_completion_tokens=max_output_tokens,
        response_format={
            "type": "json_schema",
            "json_schema": {"name": label, "schema": schema.model_json_schema()},
        },
    )
    raw_text = (response.choices[0].message.content or "").strip()
    logger.info(
        "[openai] %s call — %.1fs, temp=%.2f, raw_chars=%d",
        label,
        time.monotonic() - started,
        temperature,
        len(raw_text),
    )
    usage = response.usage
    if usage:
        cached = costs.n(usage.prompt_tokens_details, "cached_tokens")
        costs.log_call(
            label,
            OPENAI_TEXT_MODEL,
            {
                "text_in": usage.prompt_tokens - cached,
                "cached_text_in": cached,
                "text_out": usage.completion_tokens,
            },
        )
    return raw_text
