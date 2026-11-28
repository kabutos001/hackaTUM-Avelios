"""Estimated OpenAI spend, for keeping an eye on limited credits.

An estimate: token counts come from the API, prices are typed in by hand. Check
them at https://openai.com/api/pricing when a model changes. The billing
dashboard has the real number.

The running total across sessions and restarts is kept in ``LEDGER``. Delete
the file to start counting from zero.
"""

import json
import logging
from pathlib import Path

logger = logging.getLogger(__name__)

# backend/openai_spend.json: inside the bind mount, so the container and local
# scripts add to the same file and it survives container rebuilds.
LEDGER = Path(__file__).resolve().parent.parent / "openai_spend.json"
BUDGET_USD = 30.0

# USD per 1M tokens.
PRICES: dict[str, dict[str, float]] = {
    "gpt-realtime": {
        "text_in": 4.00,
        "cached_text_in": 0.40,
        "audio_in": 32.00,
        "cached_audio_in": 0.40,
        "text_out": 16.00,
        "audio_out": 64.00,
    },
    "gpt-realtime-2.1": {
        "text_in": 4.00,
        "cached_text_in": 0.40,
        "audio_in": 32.00,
        "cached_audio_in": 0.40,
        "text_out": 24.00,
        "audio_out": 64.00,
    },
    "gpt-realtime-2.1-mini": {
        "text_in": 0.60,
        "cached_text_in": 0.06,
        "audio_in": 10.00,
        "cached_audio_in": 0.30,
        "text_out": 2.40,
        "audio_out": 20.00,
    },
    "gpt-4o-mini-transcribe": {"text_in": 1.25, "audio_in": 3.00, "text_out": 5.00},
    "gpt-4.1-mini": {"text_in": 0.40, "cached_text_in": 0.10, "text_out": 1.60},
}


def cost(model: str, tokens: dict[str, int]) -> float:
    """USD for ``tokens`` (keys as in ``PRICES``). An unknown model counts as 0
    and logs a warning, so a model switch can't silently stop the count."""
    prices = PRICES.get(model)
    if prices is None:
        logger.warning("[cost] no prices for %r: add it to app/costs.py", model)
        return 0.0
    return sum(prices.get(kind, 0.0) * n for kind, n in tokens.items()) / 1e6


def realtime_tokens(usage) -> dict[str, int]:
    """Split a Realtime ``response.done`` usage into priced buckets. Cached
    tokens are a subset of the input counts, so they are taken out of them."""
    i, o = usage.input_token_details, usage.output_token_details
    c = getattr(i, "cached_tokens_details", None)
    return {
        "text_in": n(i, "text_tokens") - n(c, "text_tokens"),
        "cached_text_in": n(c, "text_tokens"),
        "audio_in": n(i, "audio_tokens") - n(c, "audio_tokens"),
        "cached_audio_in": n(c, "audio_tokens"),
        "text_out": n(o, "text_tokens"),
        "audio_out": n(o, "audio_tokens"),
    }


def n(obj, attr: str) -> int:
    """A token count that may be missing at any level."""
    return getattr(obj, attr, None) or 0


def log_call(
    label: str, model: str, tokens: dict[str, int], running: float | None = None
) -> float:
    """Log one call's estimated cost and return it. ``running`` is the session's
    total before this call, when the call belongs to one."""
    usd = cost(model, tokens)
    so_far = "" if running is None else f" (session so far ${running + usd:.4f})"
    total = _add_to_ledger(usd)
    of_budget = "" if total is None else f" | total ${total:.4f} of ${BUDGET_USD:.0f}"
    nonzero = {k: v for k, v in tokens.items() if v}
    logger.info("[cost] %s: $%.4f%s%s %s", label, usd, so_far, of_budget, nonzero)
    return usd


def _add_to_ledger(usd: float) -> float | None:
    """Add to the on-disk total and return it, or None if the file can't be
    used. Never raises: bookkeeping must not break a conversation."""
    # ponytail: read-modify-write without a lock. Fine with one worker (no await
    # in between); two processes writing at once can lose an increment.
    try:
        total = json.loads(LEDGER.read_text())["total_usd"] if LEDGER.exists() else 0.0
        total += usd
        tmp = LEDGER.with_suffix(".tmp")
        tmp.write_text(json.dumps({"total_usd": total}))
        tmp.replace(LEDGER)  # atomic: a crash mid-write can't corrupt the total
        return total
    except Exception as exc:
        logger.warning("[cost] could not update %s: %s", LEDGER, exc)
        return None
