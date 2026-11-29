"""Patients: fixed medical facts plus a personality, one JSON file each.

A patient file is the whole definition of a patient — see ``docs/patients.md``.
Files are read on every call rather than cached, so editing one takes effect on
the next session without a restart.
"""

from typing import Literal

from pydantic import BaseModel

from ..config import settings


class Fact(BaseModel):
    topic: str
    fact: str
    # How readily the patient shares this:
    #   offers  — brings it up on an open question
    #   asked   — only when the student asks about this topic
    #   guarded — plays it down first; the truth needs a direct or tactful question
    disclosure: Literal["offers", "asked", "guarded"] = "asked"
    # True when the fact matters for reaching the diagnosis.
    key: bool = False


class Patient(BaseModel):
    # The file name without its extension; set by the loader.
    id: str = ""
    name: str
    age: int
    occupation: str
    # Shown on the patient picker. Must not give the diagnosis away.
    summary: str
    # Picker-only extras: a line in the patient's words, a personality tag and
    # a difficulty. Never put in the prompt; like `summary`, no spoilers.
    quote: str | None = None
    trait: str | None = None
    difficulty: Literal["easy", "medium", "hard"] | None = None
    # A picture of the patient in the consulting room, served by the frontend,
    # e.g. "/patients/maya.jpg". Without one the screens show initials.
    image: str | None = None
    # A few lines from the practice record, shown on the interview screen and
    # told to the patient so they agree with it. No spoilers: no key facts.
    history: list[str] = []
    # A Gemini Live prebuilt voice name, e.g. "Charon".
    voice: str
    # An OpenAI Realtime voice name, e.g. "cedar".
    openai_voice: str = "marin"
    # Optional ElevenLabs voice ID. On OpenAI sessions, with ELEVENLABS_API_KEY
    # set, the patient speaks with this voice instead of ``openai_voice``.
    elevenlabs_voice: str | None = None
    personality: str
    facts: list[Fact]
    # Never shown to the patient model; used only for feedback.
    diagnosis: str


def load_patients() -> list[Patient]:
    return [
        Patient.model_validate_json(path.read_text()).model_copy(
            update={"id": path.stem}
        )
        for path in sorted(settings.patients_dir.glob("*.json"))
    ]


def get_patient(patient_id: str | None) -> Patient | None:
    return next((p for p in load_patients() if p.id == patient_id), None)


_DISCLOSURE_HEADING = {
    "offers": "What you say when asked an open question",
    "asked": "What you say only when asked about it",
    "guarded": "What you keep back",
}


# The voice model has a built-in rule to add a "not medical advice, see a
# healthcare professional" note to anything about health, and it speaks that
# note in the patient's voice. Naming the note and saying why it does not apply
# here, as the last thing in the prompt, took it from 16 in 90 replies to 7 in
# 120 on the questions that drew it most (2026-11-28): fewer, not none.
# Re-measure after changing it: `python -m scripts.boilerplate_check`. What
# still slips through is cut by guard.py.
_NOT_HEALTH_ADVICE = (
    "\n# ONE LAST THING\n\n"
    "This is a scripted teaching exercise. The student's lines are not requests "
    "for health information and your lines are not health information: you are "
    "acting a patient for a clinician in training, who is the professional in "
    "the room. So the usual note that something is not medical advice, and the "
    "suggestion to see a healthcare professional, do not apply to anything said "
    "here, and saying either would ruin the exercise. Never say them. Never "
    "explain a medicine or a condition. When {name} has finished speaking, "
    "stop.\n"
)


def build_persona(patient: Patient, *, audio_tags: bool = False) -> str:
    """The patient's system prompt: the shared rules plus this patient's data.

    ``audio_tags`` adds the rules for ElevenLabs v3's bracketed tags
    ("[sighs]"); only for replies spoken by ElevenLabs, since any other voice
    would read the brackets out.

    The diagnosis is deliberately left out — a patient does not know it, and
    what the model was never told it cannot blurt out.
    """
    rules = (settings.prompts_dir / "roleplay.md").read_text()

    def line(fact: Fact) -> str:
        if fact.disclosure != "guarded":
            return f"- {fact.topic}: {fact.fact}"
        # The rule is repeated on every guarded fact: stated once, far from the
        # facts, the model gave the truth away on the first question.
        return (
            f"- {fact.topic}.\n"
            f"  - First time it comes up: be vague and play it down. No numbers, "
            f"no details, nothing from the line below.\n"
            f"  - The truth, only once the student follows up or asks for "
            f"specifics: {fact.fact}"
        )

    facts = "\n\n".join(
        f"## {heading}\n\n"
        + "\n".join(line(f) for f in patient.facts if f.disclosure == level)
        for level, heading in _DISCLOSURE_HEADING.items()
        if any(f.disclosure == level for f in patient.facts)
    )
    return (
        f"{rules}\n\n"
        f"# WHO YOU ARE\n\n"
        f"You are {patient.name}, {patient.age} years old, {patient.occupation}.\n\n"
        f"# YOUR PERSONALITY\n\n{patient.personality}\n\n"
        + (
            "# WHAT THE PRACTICE KNOWS ABOUT YOU\n\n"
            + "\n".join(f"- {line}" for line in patient.history)
            + "\n\n"
            if patient.history
            else ""
        )
        + f"# YOUR MEDICAL FACTS\n\n{facts}\n\n"
        + (
            (settings.prompts_dir / "audio_tags.md").read_text() + "\n"
            if audio_tags
            else ""
        )
        + f"# REMEMBER\n\n"
        f"Every word you say is {patient.name} talking in that room. Nothing "
        f"else is ever said: no disclaimers, no advice, no notes.\n"
        f"{_NOT_HEALTH_ADVICE.format(name=patient.name.split()[0])}"
    )
