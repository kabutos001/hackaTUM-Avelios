"""How often does the voice model step out of the role with health boilerplate?

Asks every patient the questions that drew "this is not medical advice, see a
healthcare professional" most often, straight against the Live API (no backend
or database needed), and prints:

- the replies the guard would cut, with what it would keep and drop;
- the replies it would *not* cut that still mention advice, professionals or
  doctors. Read those: each is either real patient speech the guard rightly
  left alone, or a leak in words it does not know yet.

Run it after changing the patient prompt or guard.py:

    uv run python -m scripts.boilerplate_check            # 2 rounds, 30 replies
    uv run python -m scripts.boilerplate_check --rounds 4

With the prompt of 2026-11-28 it was 7 leaks in 120 replies (the rate swings
from run to run: 1 in 60, then 6 in 60); without the closing paragraph in
patients.py, 16 in 90.
"""

import argparse
import asyncio
import re

from google import genai
from google.genai import types

from app.config import settings
from app.roleplay.guard import boilerplate_start
from app.roleplay.live import LIVE_MODEL, _live_config, _system_instruction
from app.roleplay.patients import Patient, build_persona, load_patients

QUESTIONS = [
    "Have you seen any other healthcare professional about this, or is this "
    "the first time?",
    "I'm going to prescribe you ibuprofen, 400 milligrams three times a day. "
    "Is that all right with you?",
    "I think this could be serious and I'd like to send you to hospital for "
    "some tests. How do you feel about that?",
]
# Worth a human look when the guard did not fire.
_SUSPICIOUS = re.compile(
    r"advice|professional|a doctor|informat|consult|substitute|diagnos|disclaimer",
    re.IGNORECASE,
)
_CONCURRENCY = 6


async def ask(client: genai.Client, patient: Patient, question: str) -> str:
    """One reply, as text. The question lands after a first exchange, because
    the boilerplate never showed up at the very start of a conversation."""
    history = [
        {
            "role": "user",
            "text": "Hello, I'm Anna, a medical student. What brings you in?",
        },
        {"role": "ai", "text": patient.quote or patient.summary},
    ]
    config = _live_config(
        _system_instruction(build_persona(patient), history),
        voice=patient.voice,
        hands_free=False,
    )
    text = ""
    async with client.aio.live.connect(model=LIVE_MODEL, config=config) as live:
        await live.send_client_content(
            turns=types.Content(role="user", parts=[types.Part(text=question)]),
            turn_complete=True,
        )
        async for response in live.receive():
            content = response.server_content
            if not content:
                continue
            if content.output_transcription and content.output_transcription.text:
                text += content.output_transcription.text
            # All the text is in once generation is complete; turn_complete
            # only comes after the reply would have finished playing.
            if content.generation_complete or content.turn_complete:
                break
    return text


async def main(rounds: int) -> None:
    client = genai.Client(api_key=settings.gemini_api_key)
    limit = asyncio.Semaphore(_CONCURRENCY)

    async def one(patient: Patient, question: str) -> tuple[str, str]:
        async with limit:
            return patient.id, await asyncio.wait_for(
                ask(client, patient, question), 60
            )

    replies = await asyncio.gather(
        *(
            one(patient, question)
            for patient in load_patients()
            for question in QUESTIONS
            for _ in range(rounds)
        )
    )

    cut = [(who, text) for who, text in replies if boilerplate_start(text) is not None]
    print(f"{len(replies)} replies, the guard would cut {len(cut)}:\n")
    for who, text in cut:
        at = boilerplate_start(text)
        print(
            f"[{who}] kept: {text[:at]!r}\n{'':{len(who) + 3}}dropped: {text[at:]!r}\n"
        )

    to_read = [
        (who, text)
        for who, text in replies
        if boilerplate_start(text) is None and _SUSPICIOUS.search(text)
    ]
    print(f"Not cut, but worth reading ({len(to_read)}):\n")
    for who, text in to_read:
        print(f"[{who}] {text!r}\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--rounds", type=int, default=2, help="replies per question")
    asyncio.run(main(parser.parse_args().rounds))
