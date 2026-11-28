"""OpenAIRoleplay: resampling and the turn bookkeeping the Live API did for us."""

from __future__ import annotations

import asyncio
import base64
import json
from array import array
from types import SimpleNamespace as NS

import app.roleplay.openai_live as ol


class _FakeSocket:
    def __init__(self):
        self.sent: list[dict] = []
        self.audio = 0

    async def send_text(self, text):
        self.sent.append(json.loads(text))

    async def send_bytes(self, data):
        self.audio += len(data)


def _roleplay(monkeypatch, *, hands_free: bool = True) -> ol.OpenAIRoleplay:
    monkeypatch.setattr(ol, "AsyncOpenAI", lambda **_: None)
    monkeypatch.setattr("app.roleplay.live.persist_rows", lambda *_: None)
    rp = ol.OpenAIRoleplay(
        _FakeSocket(),
        "persona",
        voice="marin",
        hands_free=hands_free,
        session_id="s" * 8,
        training_session_id="t" * 8,
    )
    rp._reset_provider_state()
    return rp


class _Session:
    """A Realtime connection: yields ``events``, records what it is told."""

    def __init__(self, events=()):
        self.events = events
        self.calls: list[str] = []
        self.input_audio_buffer = self.response = self

    async def __aiter__(self):
        for e in self.events:
            yield e

    def __getattr__(self, name):
        async def call(**_):
            self.calls.append(name)

        return call


def _audio(ms: int):
    pcm = b"\0\0" * (ol.REALTIME_SAMPLE_RATE * ms // 1000)
    return NS(type="response.output_audio.delta", delta=base64.b64encode(pcm))


_TRANSCRIPTION = "conversation.item.input_audio_transcription"


def _heard(item_id: str, delta: str):
    return NS(type=f"{_TRANSCRIPTION}.delta", item_id=item_id, delta=delta)


def _done(status="completed"):
    usage = NS(
        input_token_details=NS(
            text_tokens=1000,
            audio_tokens=0,
            cached_tokens_details=NS(text_tokens=800, audio_tokens=None),
        ),
        output_token_details=NS(text_tokens=10, audio_tokens=500),
    )
    return NS(
        type="response.done",
        response=NS(status=status, status_details=None, usage=usage),
    )


def test_resampler_turns_16k_into_24k_without_seams():
    r = ol.Resampler(16000, 24000)
    ramp = array("h", range(0, 3200, 10))  # 320 samples, 20 ms
    out = array("h", r(ramp[:160].tobytes()) + r(ramp[160:].tobytes()))
    assert abs(len(out) - 480) <= 1
    # Monotonic ramp in, monotonic ramp out: no click at the chunk seam.
    assert all(b >= a for a, b in zip(out, out[1:]))


def test_turn_waits_for_a_late_transcript(monkeypatch):
    rp = _roleplay(monkeypatch)
    events = [
        NS(type="input_audio_buffer.committed", item_id="a"),
        NS(type="response.created"),
        NS(type="response.output_audio_transcript.delta", delta="A bit."),
        _done(),
        _heard("a", "Smoke?"),
        NS(type=f"{_TRANSCRIPTION}.completed", item_id="a"),
    ]

    async def go():
        await rp._relay(_Session(events))
        await rp.finish_task

    asyncio.run(go())
    assert rp.conversation == [
        {"role": "user", "text": "Smoke?"},
        {"role": "ai", "text": "A bit."},
    ]


def test_speech_during_playback_interrupts_once(monkeypatch):
    rp = _roleplay(monkeypatch)
    events = [
        NS(type="response.created"),
        _audio(5000),  # still playing when the student speaks
        NS(type="response.output_audio_transcript.delta", delta="Well, it"),
        NS(type="input_audio_buffer.speech_started"),
        _done("cancelled"),
    ]
    asyncio.run(rp._relay(_Session(events)))
    assert rp.finish_task is None
    assert rp.conversation == [{"role": "ai", "text": "Well, it"}]
    assert [m.get("type") for m in rp.websocket.sent].count("interrupted") == 1


def test_an_elevenlabs_voice_speaks_the_written_reply(monkeypatch):
    rp = _roleplay(monkeypatch)
    rp.tts_voice = "voice-id"
    assert rp._session_config()["output_modalities"] == ["text"]
    spoken = []

    async def speak(text):
        spoken.append(text)
        await rp._play(b"\0\0" * 240)

    rp._speak = speak
    events = [
        NS(type="response.created"),
        NS(type="response.output_text.delta", delta="A bit."),
        _done(),
    ]

    async def go():
        await rp._relay(_Session(events))
        await rp.finish_task

    asyncio.run(go())
    assert spoken == ["A bit."]
    assert rp.websocket.audio == 480
    assert rp.conversation == [{"role": "ai", "text": "A bit."}]


def _statuses(rp) -> list[str]:
    return [m["status"] for m in rp.websocket.sent if "status" in m]


def test_a_recording_without_speech_gets_no_reply(monkeypatch):
    monkeypatch.setattr(ol, "_SPEECH_GRACE_S", 0.01)
    rp = _roleplay(monkeypatch, hands_free=False)
    rp.live_session = session = _Session()

    asyncio.run(rp._begin_turn())
    # The detection was given its silence, reported nothing, and that was that.
    assert session.calls == ["append", "clear"]
    assert _statuses(rp) == ["no_speech"]
    assert not rp.turn_in_flight


def test_a_recording_with_speech_gets_a_reply(monkeypatch):
    monkeypatch.setattr(ol, "_VAD_CLOSE_S", 0.01)
    rp = _roleplay(monkeypatch, hands_free=False)
    rp.live_session = session = _Session([NS(type="input_audio_buffer.speech_started")])

    async def go():
        await rp._relay(session)  # speech, still running at the tap
        await rp._begin_turn()
        closed_by_us = list(session.calls)
        session.calls.clear()

        await rp._activity_start(session)
        await rp._relay(
            _Session(
                [
                    NS(type="input_audio_buffer.speech_started"),
                    NS(type="input_audio_buffer.speech_stopped"),
                ]
            )
        )
        await rp._begin_turn()
        return closed_by_us

    # The detection never closed the first recording, so we commit it; it
    # committed the second itself.
    assert asyncio.run(go()) == ["append", "commit", "create"]
    assert session.calls == ["clear", "append", "create"]
    assert _statuses(rp) == []
    # Speech in push-to-talk is never an interruption.
    assert not [m for m in rp.websocket.sent if m.get("type") == "interrupted"]


def test_a_pause_in_a_recording_keeps_both_halves_in_order(monkeypatch):
    rp = _roleplay(monkeypatch, hands_free=False)
    events = [
        NS(type="input_audio_buffer.committed", item_id="a"),
        NS(type="input_audio_buffer.committed", item_id="b"),
        # The second half is transcribed first.
        _heard("b", "Do you"),
        _heard("a", "One more thing."),
        NS(type=f"{_TRANSCRIPTION}.completed", item_id="a"),
        _heard("b", " smoke?"),
        NS(type="response.created"),
        NS(type="response.output_audio_transcript.delta", delta="No."),
        _done(),
        NS(type=f"{_TRANSCRIPTION}.completed", item_id="b"),
    ]

    async def go():
        await rp._relay(_Session(events))
        await rp.finish_task

    asyncio.run(go())
    assert rp.conversation == [
        {"role": "user", "text": "One more thing. Do you smoke?"},
        {"role": "ai", "text": "No."},
    ]
    assert rp.heard == {}


def test_cancelled_replies_are_still_costed(monkeypatch):
    rp = _roleplay(monkeypatch)
    asyncio.run(rp._relay(_Session([NS(type="response.created"), _done("cancelled")])))
    # 200 text + 800 cached text + 10 text out + 500 audio out
    p = ol.costs.PRICES[ol.REALTIME_MODEL]
    expected = (
        200 * p["text_in"]
        + 800 * p["cached_text_in"]
        + 10 * p["text_out"]
        + 500 * p["audio_out"]
    ) / 1e6
    assert abs(rp.cost_usd - expected) < 1e-9


def test_the_ledger_adds_up_across_calls():
    costs = ol.costs
    costs.log_call("a", "gpt-4.1-mini", {"text_out": 1_000_000})
    costs.log_call("b", "gpt-4.1-mini", {"text_out": 1_000_000})
    assert json.loads(costs.LEDGER.read_text())["total_usd"] == 3.2
