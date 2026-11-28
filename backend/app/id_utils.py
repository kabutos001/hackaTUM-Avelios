"""Readable, prefixed primary-key generation.

Top-level entities use IDs of the shape ``{prefix}_{8-hex-chars}``, e.g.
``ses_a3f8b2c4`` for a training session. The prefix makes IDs self-describing
in logs and URLs; 8 hex chars (~4.3B values per type) give negligible collision
risk at any scale this app will reach.

Internal-only tables (message rows, etc.) keep raw UUIDs — the prefixed format
costs schema width and gains nothing when humans never see the IDs.
"""

from __future__ import annotations

import secrets

# Prefixes are short (3 chars) so the full ID stays compact in URLs.
PREFIX_TRAINING_SESSION = "ses"


def make_id(prefix: str) -> str:
    """Return a fresh ID of the form ``{prefix}_{8 hex chars}``."""
    return f"{prefix}_{secrets.token_hex(4)}"
