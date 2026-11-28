"""Catch the health-content boilerplate the voice model appends to a reply.

Now and then the model steps out of the role and adds its own safety wording
("this isn't medical advice or a diagnosis; please see a healthcare
professional"), although the prompt forbids it. In the deployed conversations
of 2026-11-28 that was 4 of 49 Gemini replies. It is spoken like the rest of
the reply, and the student then spends a turn or two arguing with it. One leak
included the model's reason: a built-in rule to add such a disclaimer to
anything "about human health or wellness".

Two things keep this from cutting what a patient really says:

- It matches the *construction*, not the words. "No medical professionals in
  the family" and "I never got any medical advice" are things a patient says;
  "this is not medical advice" and "see a healthcare professional" are not.
- It was checked against about 370 real replies, 100 of them to questions
  chosen to bring these words up legitimately: it cut all 29 leaks among them
  and nothing else (the tests hold the replies that came closest).

The model adds the boilerplate after a reply that is otherwise in character,
as a block of its own, so the cut goes where that block starts and what came
before it stands.
"""

import re

_PROFESSIONAL = (
    r"(?:healthcare|health care|medical) (?:professional|provider|practitioner)"
)

_BOILERPLATE = re.compile(
    "|".join(
        [
            # Disowning what was said: "this is not medical advice", "isn't
            # medical advice", "not a substitute for personal medical advice",
            # "nothing I share is intended to be medical advice". The negated
            # verb is "to be", which leaves "I didn't get medical advice" alone.
            r"(?:\b(?:is|are|was|it's|that's)\s+not\b|\b(?:is|are|was)n't\b"
            r"|\bnot (?:like|intended|meant)\b|\bsubstitute for\b"
            r"|\bintended (?:as|to be)\b)"
            r"[^.?!\n]{0,40}?\bmedical advice\b",
            # Sending the listener to someone else: "see a healthcare
            # professional", "speak with a ...", "consult your ...", "discuss
            # options with a ...", "seek the advice of a qualified ...".
            r"\b(?:see|consult|speak (?:to|with)|talk (?:to|with)"
            r"|discuss\b[^.?!\n]{0,30}?\bwith|advice of)\s+"
            r"(?:a |an |your |the )?(?:qualified |licensed |trusted )?" + _PROFESSIONAL,
            r"\binformational purposes\b",
            # The same disowning in the patient's voice: "I'm not a medical
            # professional, so this isn't advice". Either half alone is
            # something a patient says; together in one sentence it is not.
            r"\bnot a (?:medical|healthcare) professional\b[^.?!\n]{0,40}?"
            r"\b(?:isn't|is not|not)\s+(?:medical )?advice\b",
        ]
    ),
    re.IGNORECASE,
)

# Where an appended block is joined on: a line break, or a sentence that runs
# into the next without a space ("...exactly?Ibuprofen is a common...").
_SEAM = re.compile(r"\n+|(?<=[.!?…])(?=[A-Z])")
_SENTENCE_END = re.compile(r"[.!?…][\"'”’)]*\s")


def boilerplate_start(text: str) -> int | None:
    """Where the model's boilerplate begins in ``text``, or None if there is none."""
    match = _BOILERPLATE.search(text)
    if not match:
        return None
    seams = [m.start() for m in _SEAM.finditer(text, 0, match.start())]
    if seams:
        return seams[-1]
    # No seam: cut the sentence the wording is in.
    ends = [m.end() for m in _SENTENCE_END.finditer(text, 0, match.start())]
    return ends[-1] - 1 if ends else 0
