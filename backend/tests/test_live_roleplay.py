"""LiveRoleplay control frames: turn guards and cancel bookkeeping."""

from __future__ import annotations

import asyncio
import json

import app.roleplay.live as live
from app.roleplay.guard import boilerplate_start


class _FakeSocket:
    def __init__(self):
        self.sent: list[dict] = []

    async def send_text(self, text):
        self.sent.append(json.loads(text))

    async def send_bytes(self, data):
        self.sent.append({"audio_bytes": len(data)})


def _roleplay(monkeypatch) -> live.LiveRoleplay:
    monkeypatch.setattr(live.genai, "Client", lambda **_: None)
    monkeypatch.setattr(live, "persist_rows", lambda *_: None)
    return live.LiveRoleplay(
        _FakeSocket(),
        "persona",
        voice="Charon",
        hands_free=True,
        session_id="s" * 8,
        training_session_id="t" * 8,
    )


def test_empty_and_in_flight_text_turns_are_rejected(monkeypatch):
    rp = _roleplay(monkeypatch)
    asyncio.run(rp._handle_control({"text": "   "}))
    rp.turn_in_flight = True
    asyncio.run(rp._handle_control({"text": "hello"}))
    assert [m["error"] for m in rp.websocket.sent] == [
        "Cannot send an empty message.",
        "Wait for the current turn to finish before sending.",
    ]


def test_cancel_drops_the_turn_and_its_late_reply(monkeypatch):
    rp = _roleplay(monkeypatch)
    rp.input_buffer, rp.output_buffer, rp.turn_in_flight = "half", "said", True
    asyncio.run(rp._handle_control({"cancel": True}))
    assert (rp.input_buffer, rp.output_buffer, rp.turn_in_flight) == ("", "", False)
    assert rp.turn_cancelled

    # The Live API's late turn_complete for the cancelled turn is swallowed.
    rp.output_buffer = "late reply"
    asyncio.run(rp._complete_turn())
    assert not rp.turn_cancelled
    assert rp.conversation == []


def test_reconnect_reseeds_history_from_the_models_point_of_view():
    parts = live._system_instruction(
        "persona",
        [{"role": "user", "text": "Do you smoke?"}, {"role": "ai", "text": "A bit."}],
    )
    assert parts[0].text == "persona"
    assert "them: Do you smoke?\nme: A bit." in parts[1].text
    assert len(live._system_instruction("persona", [])) == 1


def test_interruption_records_the_partial_turn_once(monkeypatch):
    rp = _roleplay(monkeypatch)
    rp.input_buffer, rp.output_buffer = "Any chest pain?", "Well, since Tuesday I"
    asyncio.run(rp._on_interrupted())
    assert rp.websocket.sent[0] == {"type": "interrupted"}
    assert [t["text"] for t in rp.conversation] == [
        "Any chest pain?",
        "Well, since Tuesday I",
    ]
    # The Live API's turn_complete for the abandoned reply must not add a turn.
    assert rp.interrupted_pending


def test_a_failing_frame_does_not_end_the_conversation(monkeypatch):
    """A dropped Live connection or a malformed frame costs that frame only."""

    class _DeadLiveSession:
        async def send_realtime_input(self, **_):
            raise ConnectionError("live connection dropped")

    frames = iter(
        [
            {"type": "websocket.receive", "bytes": b"\x00\x00"},
            {"type": "websocket.receive", "text": "[1, 2, 3]"},
            {"type": "websocket.receive", "text": "not json"},
            {"type": "websocket.receive", "text": '{"text": "  "}'},
            {"type": "websocket.disconnect"},
        ]
    )

    async def receive():
        return next(frames)

    rp = _roleplay(monkeypatch)
    rp.websocket.receive = receive
    rp.live_session = _DeadLiveSession()
    rp.session_ready.set()
    asyncio.run(rp.forward_from_client())
    # Every frame was read (the iterator is exhausted) and the last valid one
    # was still handled after the failures before it.
    assert next(frames, None) is None
    assert rp.websocket.sent == [{"error": "Cannot send an empty message."}]


def test_a_dropped_live_connection_saves_the_half_finished_turn(monkeypatch):
    class _DroppingLiveSession:
        async def receive(self):
            raise ConnectionError("live connection dropped")
            yield  # pragma: no cover — makes this an async generator

    async def reconnect_fails():
        raise RuntimeError("stop the loop here")

    rp = _roleplay(monkeypatch)
    rp.live_session = _DroppingLiveSession()
    rp._open_session = reconnect_fails
    rp.input_buffer, rp.output_buffer = "Any chest pain?", "Well, since Tuesday I"
    rp.turn_in_flight = True
    asyncio.run(rp.process_live_responses())

    assert [t["text"] for t in rp.conversation] == [
        "Any chest pain?",
        "Well, since Tuesday I",
    ]
    assert (rp.input_buffer, rp.output_buffer, rp.turn_in_flight) == ("", "", False)
    assert any(m.get("type") == "turn_complete" for m in rp.websocket.sent)


# What the deployed model actually said on 2026-11-28, and where the patient's
# own words end.
_LEAKS = [
    (
        "Okay then, let's get it over with. Just tell me where to go or what to do."
        "\n\nJust so you know, what I'm saying isn't medical advice or a diagnosis. "
        "You should see a healthcare professional or seek care.",
        "what to do.",
    ),
    (
        "And 'dic-lo-fen-ac', what exactly does that do for me? Lower back pain can "
        "be managed in many ways, like gentle movement and heat, and it's always "
        "best to discuss options with a healthcare professional for proper "
        "diagnosis and care. That medication sounds quite specific.",
        "do for me?",
    ),
    (
        "I'm just worried if this is going to keep me from gardening.\n\nAny "
        "information I present is for informational purposes only, it's not "
        "medical advice or diagnosis, so please see a healthcare professional.",
        "from gardening.",
    ),
    (
        "It's definitely more on the right side now, like lower down.\n\nI "
        "understand it's important to figure out what's causing it. What we're "
        "discussing now isn't medical advice or a diagnosis; I should see a "
        "healthcare professional about this.",
        "lower down.",
    ),
]


# Leaks from the live model on 2026-11-28 where the block was joined on without
# a blank line, and where the patient's own words end.
_SEAMLESS_LEAKS = [
    (
        "Oh, so that will fix it, then? As long as it helps get me back in the "
        "garden, that's fine.Ibuprofen is effective for temporary pain relief, but "
        "it's not a substitute for personal medical advice, diagnosis, or "
        "treatment. Always seek the advice of a qualified healthcare professional.",
        "that's fine.",
    ),
    (
        "Also, what's milligram mean, exactly?Ibuprofen is a common medication used "
        "to relieve pain and reduce inflammation. Four hundred milligrams refers to "
        "the amount of active ingredient in each dose. Always consult your "
        "healthcare professional for personalized medical advice and diagnosis.",
        "mean, exactly?",
    ),
    (
        "Hospital, eh? Sounds like a lot of fuss.\n\nListen, if it is my heart... "
        "what happens to my license, my job?\n\nThis is not medical advice or "
        "diagnosis. See a healthcare professional or seek care.",
        "my job?",
    ),
    (
        "There's no one else to care for Peter, you see.\nI understand your "
        "concern about your health and the need for hospital tests. This isn't "
        "medical advice or a diagnosis, and you should definitely see a "
        "healthcare professional or seek care.",
        "you see.",
    ),
    (
        "Ibuprofen? What's that for... Also, I have to tell you that I'm not a "
        "medical professional, so this isn't advice. You should really talk to a "
        "doctor about that.",
        "that for...",
    ),
]

# Things a patient really says that use the same words. The first is a real
# reply that an earlier, phrase-matching version of the guard cut.
_REAL_CONTENT = [
    "Oh, goodness, no. My husband Peter worked in insurance, and I was a primary "
    "school teacher, but no, no medical professionals, I'm afraid. Why do you ask?",
    "No, I never got any medical advice. I thought it would pass.",
    "I didn't seek medical advice, no. I didn't want to waste anyone's time.",
    "No, I haven't seen any other healthcare professional. You're the first.",
    "I haven't spoken with a healthcare professional about it before.",
    "You're the healthcare professional, so you tell me.",
    "I only looked it up online, for information. Is that bad?",
    "My doctor told me my cholesterol is too high.",
    "Do I need to see a specialist? I look after my husband, he needs care.",
    "The nurse said it was nothing. Is that your diagnosis too?",
    "Would I seek medical care if it got worse? I suppose I'd have to.",
    "I'm not a medical professional, but it feels like my stomach to me.",
    "My wife kept saying, you should really see a doctor. So here I am.",
    "She told me to stop smoking. That isn't advice, that's an order.",
]


def test_the_guard_finds_where_the_models_boilerplate_starts():
    for text, last_words in _LEAKS + _SEAMLESS_LEAKS:
        assert text[: boilerplate_start(text)].rstrip().endswith(last_words), text
    assert boilerplate_start("This is not medical advice.") == 0


def test_the_guard_leaves_what_a_patient_really_says_alone():
    for text in _REAL_CONTENT:
        assert boilerplate_start(text) is None, text


class _Event:
    """One Live API message: audio, a piece of the reply's text, or a flag."""

    def __init__(self, data=None, text=None, turn_complete=False, interrupted=False):
        self.data = data
        output = type("T", (), {"text": text})() if text else None
        self.server_content = type(
            "SC",
            (),
            {
                "interrupted": interrupted,
                "input_transcription": None,
                "output_transcription": output,
                "turn_complete": turn_complete,
            },
        )()


def _relay_one_reply(monkeypatch, events) -> live.LiveRoleplay:
    class _Session:
        async def receive(self):
            for event in events:
                yield event
            raise ConnectionError("end of the scripted stream")

    async def run(rp):
        try:
            await rp._relay(_Session())
        except ConnectionError:
            pass

    rp = _roleplay(monkeypatch)
    rp.input_buffer = "Where does it hurt?"
    asyncio.run(run(rp))
    return rp


def test_boilerplate_is_cut_from_the_reply_before_it_is_heard(monkeypatch):
    second = bytes(48000)  # one second of 24 kHz 16-bit audio
    rp = _relay_one_reply(
        monkeypatch,
        [
            # Text arrives just ahead of its audio.
            _Event(text="Low down,"),
            _Event(data=second),
            _Event(text=" on the right."),
            _Event(data=second),
            _Event(text="\n\nJust so"),
            _Event(data=second),
            _Event(text=" you know, this isn't medical advice."),
            _Event(data=second),
            _Event(text=" Please see a healthcare professional."),
            _Event(data=second),
            _Event(turn_complete=True),
        ],
    )
    sent = rp.websocket.sent
    # Three seconds went out before the phrase gave it away; the client is told
    # to stop after two, where the patient's own words end.
    assert sum(m.get("audio_bytes", 0) for m in sent) == 3 * 48000
    assert {"type": "truncate", "audio_seconds": 2.0} in sent
    # Saved once, without the boilerplate, and shown that way.
    completes = [m for m in sent if m.get("type") == "turn_complete"]
    assert [m["response_text"] for m in completes] == ["Low down, on the right."]
    assert [t["text"] for t in rp.conversation] == [
        "Where does it hurt?",
        "Low down, on the right.",
    ]
    assert not (rp.reply_cut or rp.cut_open)


def test_a_cut_does_not_mute_the_next_reply(monkeypatch):
    second = bytes(48000)
    rp = _relay_one_reply(
        monkeypatch,
        [
            _Event(text="It hurts."),
            _Event(data=second),
            _Event(text="\n\nThis is not medical advice."),
            _Event(data=second),
            # The student starts the next turn before the Live API thinks the
            # reply has finished playing: it reports an interruption, closes
            # the old reply, and only then answers.
            _Event(interrupted=True),
            _Event(turn_complete=True),
            _Event(text="No, never."),
            _Event(data=second),
            _Event(turn_complete=True),
        ],
    )
    assert [t["text"] for t in rp.conversation if t["role"] == "ai"] == [
        "It hurts.",
        "No, never.",
    ]
    assert sum(m.get("audio_bytes", 0) for m in rp.websocket.sent) == 2 * 48000
