"""LiveRoleplay control frames: turn guards and cancel bookkeeping."""

from __future__ import annotations

import asyncio
import json

import app.roleplay.live as live


class _FakeSocket:
    def __init__(self):
        self.sent: list[dict] = []

    async def send_text(self, text):
        self.sent.append(json.loads(text))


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
