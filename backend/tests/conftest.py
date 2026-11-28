"""Shared test fixtures.

The local ``.env`` sets ``PROMPTS_DIR`` to the container path
(``/app/backend/app/prompts``), which doesn't exist on a dev machine. Tests that
read prompt files should use the copies shipped inside the package, so we point
``settings.prompts_dir`` at them for the whole test session.
"""

from __future__ import annotations

from pathlib import Path

import pytest

import app
from app import costs
from app.config import settings


@pytest.fixture(autouse=True, scope="session")
def _use_packaged_prompts():
    original = settings.prompts_dir
    settings.prompts_dir = Path(app.__file__).parent / "prompts"
    yield
    settings.prompts_dir = original


@pytest.fixture(autouse=True)
def _ledger_in_tmp(tmp_path, monkeypatch):
    """Keep test calls out of the real spend ledger."""
    monkeypatch.setattr(costs, "LEDGER", tmp_path / "openai_spend.json")
