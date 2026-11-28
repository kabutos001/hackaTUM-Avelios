"""Edge-case checks for the live WebSocket, against a running backend.

Plays the part of the browser: streams synthesized speech as microphone audio,
interrupts the patient, switches modes, cancels, disconnects mid-reply, sends
garbage. Each check prints PASS or FAIL. Uses the real Live API, so it costs a
little and takes a few minutes.

    uv run python -m scripts.ws_check                 # all checks
    uv run python -m scripts.ws_check barge_in resume # only these
    uv run python -m scripts.ws_check --api http://localhost:5173/api
    uv run python -m scripts.ws_check --provider openai

Speech is synthesized with the macOS ``say`` and ``afconvert`` tools.
"""

import argparse
import asyncio
import json
import subprocess
import tempfile
import time
import wave
from array import array
from pathlib import Path

import httpx
import websockets

RATE = 16000
CHUNK = 3200  # 100 ms of 16-bit mono
SILENCE = b"\x00" * CHUNK
# Which voice model the sessions run on; set by --provider.
PROVIDER = "gemini"

LINES = {
    "hello": "Good morning. What brings you in today?",
    "smoke": "Sorry to interrupt, but do you smoke?",
    "long": "Please tell me all about your family, your home and your work.",
    "allergy": "Do you have any allergies?",
    "no": "No.",
}


def synthesize() -> dict[str, bytes]:
    out = {}
    with tempfile.TemporaryDirectory() as tmp:
        for name, text in LINES.items():
            aiff, wav = Path(tmp, f"{name}.aiff"), Path(tmp, f"{name}.wav")
            subprocess.run(["say", "-o", aiff, text], check=True)
            subprocess.run(
                [
                    "afconvert",
                    "-f",
                    "WAVE",
                    "-d",
                    f"LEI16@{RATE}",
                    "-c",
                    "1",
                    aiff,
                    wav,
                ],
                check=True,
            )
            with wave.open(str(wav)) as w:
                out[name] = w.readframes(w.getnframes())
    return out


class Browser:
    """One WebSocket client that records every frame it receives."""

    def __init__(self, api: str, patient: str = "margaret") -> None:
        self.api = api
        self.http = httpx.Client(base_url=api, timeout=60)
        self.session_id = self.http.post(
            "/training-sessions/", json={"patientId": patient, "provider": PROVIDER}
        ).json()["data"]["id"]
        self.frames: list[dict] = []
        self.audio_at: list[float] = []
        self.ws = None
        self._reader = None

    async def connect(self, *, hands_free: bool, init: bool = True) -> "Browser":
        url = self.api.replace("http", "ws", 1) + "/roleplay/ws"
        self.ws = await websockets.connect(url)
        if init:
            await self.send(
                {"training_session_id": self.session_id, "hands_free": hands_free}
            )
        self._reader = asyncio.create_task(self._read())
        return self

    async def _read(self) -> None:
        try:
            async for frame in self.ws:
                if isinstance(frame, bytes):
                    self.audio_at.append(time.monotonic())
                else:
                    self.frames.append(json.loads(frame))
        except websockets.ConnectionClosed:
            pass

    async def send(self, data: dict) -> None:
        await self.ws.send(json.dumps(data))

    async def speak(self, pcm: bytes) -> float:
        """Stream speech at real-time pace. Returns when the last chunk went out."""
        for i in range(0, len(pcm), CHUNK):
            await self.ws.send(pcm[i : i + CHUNK])
            await asyncio.sleep(0.1)
        return time.monotonic()

    async def silence(self, seconds: float) -> None:
        for _ in range(int(seconds * 10)):
            await self.ws.send(SILENCE)
            await asyncio.sleep(0.1)

    async def until(self, predicate, timeout: float = 40, *, mic_open: bool = False):
        """Wait until ``predicate(self)`` is truthy. With ``mic_open``, keep
        streaming silence meanwhile, as an open microphone would."""
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if value := predicate(self):
                return value
            if mic_open:
                await self.ws.send(SILENCE)
            await asyncio.sleep(0.1)
        raise TimeoutError(f"timed out; last frames: {self.frames[-4:]}")

    def turns(self) -> list[dict]:
        return [f for f in self.frames if f.get("type") == "turn_complete"]

    def has(self, **match) -> bool:
        return any(all(f.get(k) == v for k, v in match.items()) for f in self.frames)

    def errors(self) -> list[str]:
        return [f["error"] for f in self.frames if "error" in f]

    def saved(self) -> list[tuple[str, str]]:
        rows = self.http.get(f"/training-sessions/{self.session_id}/messages").json()
        return [(m["role"], m["text"]) for m in rows["data"]]

    async def close(self) -> None:
        await self.ws.close()
        if self._reader:
            await self._reader


def ready(b: Browser) -> bool:
    return b.has(status="connected")


def n_turns(n: int):
    return lambda b: len(b.turns()) >= n


# ── Checks ────────────────────────────────────────────────────────────────────


async def spoken_turn(api, pcm):
    """Hands-free: speak, fall silent, get an answer."""
    b = await Browser(api).connect(hands_free=True)
    await b.until(ready)
    spoke_at = await b.speak(pcm["hello"])
    await b.until(n_turns(1), mic_open=True)
    turn = b.turns()[0]
    assert turn["user_transcript"] and turn["response_text"], turn
    latency = b.audio_at[0] - spoke_at
    await b.close()
    return f"end of speech → first audio {latency:.2f}s"


async def barge_in(api, pcm):
    """Hands-free: talk over the patient; they stop and answer the new question."""
    b = await Browser(api).connect(hands_free=True)
    await b.until(ready)
    await b.speak(pcm["long"])
    await b.until(lambda b: len(b.audio_at) > 5, mic_open=True)
    await b.silence(1.0)
    await b.speak(pcm["smoke"])
    await b.until(lambda b: b.has(type="interrupted"), 15, mic_open=True)
    await b.until(n_turns(2), mic_open=True)
    first, second = b.turns()[:2]
    assert "smok" in second["user_transcript"].lower(), second
    assert "smok" not in first["user_transcript"].lower(), first
    saved = b.saved()
    assert [role for role, _ in saved] == ["user", "ai", "user", "ai"], saved
    await b.close()
    return f"interrupted reply kept as: {first['response_text'][:60]!r}"


async def push_to_talk(api, pcm):
    """Push-to-talk: the client marks the turn."""
    b = await Browser(api).connect(hands_free=False)
    await b.until(ready)
    await b.send({"activity_start": True})
    await b.speak(pcm["hello"])
    await b.send({"activity_end": True})
    sent_at = time.monotonic()
    await b.until(n_turns(1))
    assert b.turns()[0]["user_transcript"], b.turns()[0]
    latency = b.audio_at[0] - sent_at
    await b.close()
    return f"send → first audio {latency:.2f}s"


def cut_at_last_sound(pcm: bytes) -> bytes:
    """Drop the trailing silence, as when "send" is tapped on the last word."""
    samples = array("h", pcm)
    while samples and abs(samples[-1]) < 300:
        samples.pop()
    return samples.tobytes()


async def empty_turn(api, pcm):
    """Push-to-talk: a recording with no speech gets no reply (OpenAI only)."""
    b = await Browser(api).connect(hands_free=False)
    await b.until(ready)

    def dropped(n: int):
        return lambda b: sum(f.get("status") == "no_speech" for f in b.frames) >= n

    # A double tap, then a tap, a pause and a tap.
    for n, audio in enumerate((b"", SILENCE * 8), start=1):
        await b.send({"activity_start": True})
        await b.speak(audio)
        await b.send({"activity_end": True})
        await b.until(dropped(n), 10)
    await asyncio.sleep(2)
    assert not b.turns() and not b.audio_at, b.frames
    assert b.saved() == [], b.saved()

    # Speech is still answered: sent on the last word, and one word right after.
    for n, (line, word) in enumerate((("allergy", "allerg"), ("no", "no")), start=1):
        await b.send({"activity_start": True})
        for i in range(0, len(clip := cut_at_last_sound(pcm[line])), CHUNK):
            await b.ws.send(clip[i : i + CHUNK])
            await asyncio.sleep(0.1 if i + CHUNK < len(clip) else 0)
        await b.send({"activity_end": True})
        await b.until(n_turns(n))
        turn = b.turns()[-1]
        assert word in turn["user_transcript"].lower() and turn["response_text"], turn
    assert not dropped(3)(b), b.frames
    await b.close()


async def cancel(api, pcm):
    """Push-to-talk: cancel a recording; nothing is saved and the next turn works."""
    b = await Browser(api).connect(hands_free=False)
    await b.until(ready)
    await b.send({"activity_start": True})
    await b.speak(pcm["hello"][: len(pcm["hello"]) // 2])
    await b.send({"cancel": True})
    await b.until(lambda b: b.has(status="connected", detail="Reconnected"))
    assert b.saved() == [], b.saved()
    await b.send({"text": "Do you have any allergies?"})
    await b.until(n_turns(1))
    assert len(b.saved()) == 2, b.saved()
    await b.close()


async def mode_switch(api, pcm):
    """Switch hands-free → push-to-talk → hands-free with a turn in each."""
    b = await Browser(api).connect(hands_free=True)
    await b.until(ready)
    await b.speak(pcm["hello"])
    await b.until(n_turns(1), mic_open=True)

    await b.send({"hands_free": False})
    await b.until(lambda b: b.has(status="connected", detail="Reconnected"))
    await b.send({"activity_start": True})
    await b.speak(pcm["allergy"])
    await b.send({"activity_end": True})
    await b.until(n_turns(2))

    reconnects = sum(f.get("detail") == "Reconnected" for f in b.frames)
    await b.send({"hands_free": True})
    await b.until(
        lambda b: sum(f.get("detail") == "Reconnected" for f in b.frames) > reconnects
    )
    await b.speak(pcm["smoke"])
    await b.until(n_turns(3), mic_open=True)
    assert len(b.saved()) == 6, b.saved()
    await b.close()


async def rapid_toggle(api, pcm):
    """Hammer the mode switch; the session must still answer afterwards."""
    b = await Browser(api).connect(hands_free=True)
    await b.until(ready)
    for i in range(6):
        await b.send({"hands_free": i % 2 == 1})
    await asyncio.sleep(3)
    await b.send({"text": "Do you have any allergies?"})
    await b.until(n_turns(1))
    await b.close()


async def double_text(api, pcm):
    """Two typed turns back to back: the second is refused, the first answered."""
    b = await Browser(api).connect(hands_free=False)
    await b.until(ready)
    await b.send({"text": "Do you have any allergies?"})
    await b.send({"text": "Do you smoke?"})
    await b.until(n_turns(1))
    assert b.errors() == ["Wait for the current turn to finish before sending."]
    await b.send({"text": "Do you smoke?"})
    await b.until(n_turns(2))
    await b.close()


async def early_text(api, pcm):
    """Send a typed turn before the backend says it is connected."""
    b = await Browser(api).connect(hands_free=True)
    await b.send({"text": "Do you have any allergies?"})
    await b.until(n_turns(1))
    await b.close()


async def text_over_speech(api, pcm):
    """Hands-free: type while the patient is still talking."""
    b = await Browser(api).connect(hands_free=True)
    await b.until(ready)
    await b.send({"text": LINES["long"]})
    await b.until(lambda b: len(b.audio_at) > 5)
    await b.send({"text": "Do you smoke?"})
    try:
        await b.until(n_turns(2), 30)
        return f"answered both; errors={b.errors()}"
    except TimeoutError:
        # Acceptable only if the second was refused cleanly and the first finished.
        assert b.errors() and len(b.turns()) == 1, (b.errors(), b.turns())
        return "second refused while the first was in flight"
    finally:
        await b.close()


async def garbage(api, pcm):
    """Malformed frames must not take the session down."""
    b = await Browser(api).connect(hands_free=False)
    await b.until(ready)
    await b.ws.send("not json")
    await b.ws.send("[1, 2, 3]")
    await b.ws.send('"just a string"')
    await b.ws.send("null")
    await b.send({"unknown": True})
    await b.send({"text": 42})
    await b.send({"activity_end": True})  # end without a start
    await b.ws.send(b"\x01")  # odd-length audio
    await asyncio.sleep(1)
    await b.send({"text": "Do you have any allergies?"})
    await b.until(n_turns(1), 60)
    await b.close()
    return f"errors reported: {b.errors()}"


async def long_silence(api, pcm):
    """Hands-free: 15 s of silence produces no turn; speech afterwards works."""
    b = await Browser(api).connect(hands_free=True)
    await b.until(ready)
    await b.silence(15)
    assert not b.turns() and not b.audio_at, b.frames
    await b.speak(pcm["hello"])
    await b.until(n_turns(1), mic_open=True)
    await b.close()


async def resume(api, pcm):
    """Disconnect mid-reply; the turn is saved and a new socket knows the history."""
    b = await Browser(api).connect(hands_free=True)
    await b.until(ready)
    await b.send({"text": "My name is Doctor Okonkwo. " + LINES["long"]})
    await b.until(lambda b: len(b.audio_at) > 3)
    await b.close()
    for _ in range(150):
        if len(b.saved()) >= 2:
            break
        await asyncio.sleep(0.1)
    assert [role for role, _ in b.saved()] == ["user", "ai"], b.saved()

    await b.connect(hands_free=True)
    await b.until(lambda b: sum(f.get("status") == "connected" for f in b.frames) >= 2)
    turns_before = len(b.turns())
    await b.send({"text": "Sorry, what did I say my name was?"})
    await b.until(n_turns(turns_before + 1))
    answer = b.turns()[-1]["response_text"]
    assert "okonkwo" in answer.lower(), answer
    await b.close()
    return f"remembered: {answer[:70]!r}"


async def two_sockets(api, pcm):
    """The same session open twice (a reload, a second tab)."""
    a = await Browser(api).connect(hands_free=False)
    b = Browser(api)
    b.session_id = a.session_id
    await b.connect(hands_free=False)
    await a.until(ready)
    await b.until(ready)
    await a.send({"text": "Do you have any allergies?"})
    await b.send({"text": "Do you smoke?"})
    await a.until(n_turns(1))
    await b.until(n_turns(1))
    saved = a.saved()
    assert len(saved) == 4, saved
    await a.close()
    await b.close()


async def bad_session(api, pcm):
    """Unknown session id, and a first frame that is not the init frame."""
    b = Browser(api)
    b.session_id = "ses_doesnotexist"
    await b.connect(hands_free=True)
    await b.until(lambda b: b.errors(), 10)
    assert b.errors() == ["Unknown session or patient"], b.errors()
    await b.close()

    c = Browser(api)
    await c.connect(hands_free=True, init=False)
    await c.ws.send(b"\x00\x00")
    await asyncio.wait_for(c.ws.wait_closed(), 10)
    assert c.ws.close_code == 1003, c.ws.close_code


CHECKS = [
    spoken_turn,
    barge_in,
    push_to_talk,
    empty_turn,
    cancel,
    mode_switch,
    rapid_toggle,
    double_text,
    early_text,
    text_over_speech,
    garbage,
    long_silence,
    resume,
    two_sockets,
    bad_session,
]


async def main() -> None:
    global PROVIDER
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument(
        "checks", nargs="*", help="names of checks to run (default all)"
    )
    parser.add_argument("--api", default="http://localhost:3000/api")
    parser.add_argument("--provider", default="gemini", choices=["gemini", "openai"])
    args = parser.parse_args()
    PROVIDER = args.provider
    pcm = synthesize()
    failed = 0
    for check in CHECKS:
        if args.checks and check.__name__ not in args.checks:
            continue
        started = time.monotonic()
        try:
            note = await check(args.api, pcm)
            verdict = "PASS"
        except Exception as exc:  # noqa: BLE001 — report every failure
            note = f"{type(exc).__name__}: {str(exc)[:300]}"
            verdict = "FAIL"
            failed += 1
        took = time.monotonic() - started
        print(f"{verdict}  {check.__name__:<17} {took:5.1f}s  {note or ''}", flush=True)
    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    asyncio.run(main())
