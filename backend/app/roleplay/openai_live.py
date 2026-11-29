"""The OpenAI Realtime variant of ``LiveRoleplay``.

Same client socket protocol and turn bookkeeping as the Gemini version; only the
provider hooks differ. Two things the Live API does for us have to be done here:

- **Resampling.** The mic sends 16 kHz; Realtime only takes 24 kHz.
- **Playback timing.** Realtime streams the reply faster than it is spoken and
  says ``response.done`` when generation ends. The Live API paces itself, so
  ``turn_complete`` and interruptions line up with what the student hears. Here
  the playback end is estimated from the audio sent, and the turn completes
  (and speech still counts as an interruption) until then.

One thing is done here that the Gemini version does not do: a push-to-talk
recording with no speech in it gets no reply (see ``_close_spoken_turn``).

A patient with an ElevenLabs voice (``tts_voice``) has Realtime reply in text
only; the finished reply is then spoken by ElevenLabs (see ``_speak``).
"""

import asyncio
import base64
import logging
import time
from array import array

import httpx
from openai import AsyncOpenAI

from .. import costs
from ..config import settings
from .live import (
    _HANDS_FREE_SILENCE_MS,
    INPUT_SAMPLE_RATE,
    LiveRoleplay,
    _system_instruction,
)

logger = logging.getLogger(__name__)

REALTIME_MODEL = "gpt-realtime-2.1"
TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe"
# Realtime's only PCM rate, for input and output alike.
REALTIME_SAMPLE_RATE = 24000
# The input transcript arrives separately from the reply and can lag it. How
# long to wait for it, after the reply finished playing, before saving the turn.
_TRANSCRIPT_GRACE_S = 3.0

# v3 for its audio tags ("[sighs]", see prompts/audio_tags.md); about 0.2 s
# slower to first sound than eleven_flash_v2_5 (0.8 s vs 0.6 s, 2026-11-29).
ELEVENLABS_MODEL = "eleven_v3"
_ELEVENLABS_TTS_URL = "https://api.elevenlabs.io/v1/text-to-speech/{}/stream"

# Push-to-talk. Realtime's voice detection runs there too, but only to say
# whether the student spoke: the tap still decides where the turn ends.
#
# How sure the detection must be that it hears speech (0..1). Lower than in
# hands-free: the student chose to record, and dropping what they said is worse
# than answering a noise.
_PTT_VAD_THRESHOLD = 0.5
# Silence fed to the detection on "send", so that it closes the recording. It
# has to outlast the silence that ends a stretch of speech.
_CLOSING_SILENCE_MS = _HANDS_FREE_SILENCE_MS + 200
# On "send", how long to wait for speech to be reported before deciding there
# was none. It has always been reported before the tap; only empty turns wait.
_SPEECH_GRACE_S = 0.5
# How long the detection gets to close the recording before we close it.
_VAD_CLOSE_S = 1.5


async def _wait(event: asyncio.Event, timeout: float) -> bool:
    try:
        await asyncio.wait_for(event.wait(), timeout)
    except asyncio.TimeoutError:
        return False
    return True


class Resampler:
    """Linear 16-bit mono resampling, carrying position across chunks so the
    chunk seams don't click."""

    def __init__(self, src_rate: int, dst_rate: int) -> None:
        self.step = src_rate / dst_rate
        self.prev = 0
        self.pos = 0.0

    def __call__(self, pcm: bytes) -> bytes:
        src = array("h", [self.prev])
        src.frombytes(pcm)
        out = array("h")
        pos = self.pos
        while pos < len(src) - 1:
            i = int(pos)
            out.append(int(src[i] + (src[i + 1] - src[i]) * (pos - i)))
            pos += self.step
        self.pos = pos - (len(src) - 1)
        self.prev = src[-1]
        return out.tobytes()


class OpenAIRoleplay(LiveRoleplay):
    # Estimated USD spent by this conversation, across reconnects.
    cost_usd = 0.0

    def __init__(self, *args, tts_voice: str | None = None, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        # An ElevenLabs voice ID. Set: Realtime writes the reply, ElevenLabs
        # speaks it. None: Realtime speaks with ``voice``.
        self.tts_voice = tts_voice

    async def run(self) -> None:
        await super().run()
        logger.info(
            "[cost] roleplay:%s ended — estimated $%.4f for the conversation",
            self.tag,
            self.cost_usd,
        )

    def _track(self, label: str, model: str, tokens: dict[str, int]) -> None:
        label = f"roleplay:{self.tag} {label}"
        self.cost_usd += costs.log_call(label, model, tokens, self.cost_usd)

    def _make_client(self):
        return AsyncOpenAI(api_key=settings.openai_api_key)

    def _session_config(self) -> dict:
        parts = _system_instruction(self.persona, self.conversation)
        audio_format = {"type": "audio/pcm", "rate": REALTIME_SAMPLE_RATE}
        turn_detection = {
            "type": "server_vad",
            "silence_duration_ms": _HANDS_FREE_SILENCE_MS,
            # Hands-free needs clear speech to count as a turn (or an
            # interruption), so room noise and speaker echo don't cut the
            # patient off.
            "threshold": 0.7 if self.hands_free else _PTT_VAD_THRESHOLD,
            # Push-to-talk: speech is reported, but only "send" asks for a reply.
            "create_response": self.hands_free,
            "interrupt_response": self.hands_free,
        }
        return {
            "type": "realtime",
            "instructions": "\n\n".join(p.text or "" for p in parts),
            "output_modalities": ["text"] if self.tts_voice else ["audio"],
            "audio": {
                "input": {
                    "format": audio_format,
                    "transcription": {"model": TRANSCRIBE_MODEL},
                    "turn_detection": turn_detection,
                },
                "output": {"format": audio_format, "voice": self.voice},
            },
        }

    def _reset_provider_state(self) -> None:
        finish = getattr(self, "finish_task", None)
        if finish:
            finish.cancel()
        self.finish_task: asyncio.Task | None = None
        self.resample = Resampler(INPUT_SAMPLE_RATE, REALTIME_SAMPLE_RATE)
        self.response_active = False
        # True while ElevenLabs is being asked for, and streaming, the reply.
        self.speaking = False
        # The reply being cut off was already recorded; its response.done
        # (status "cancelled") must not record it again.
        self.drop_next_done = False
        self.playback_until = 0.0
        # The student's side of the turn in progress. Voice detection commits
        # each stretch of speech as its own item, so a turn with a pause in it
        # is several: what was heard per item, in the order they were spoken,
        # and the items whose transcript is still to come.
        self.heard: dict[str, str] = {}
        self.untranscribed: set[str] = set()
        # What voice detection has reported: speech in the recording being
        # made, and whether it is between stretches of speech right now.
        self.speech_seen = asyncio.Event()
        self.speech_idle = asyncio.Event()
        self.speech_idle.set()

    async def _open_session(self) -> None:
        self.session_ready.clear()
        self._reset_provider_state()
        cm = self.client.realtime.connect(model=REALTIME_MODEL)
        conn = await cm.__aenter__()
        await conn.session.update(session=self._session_config())
        self.live_session, self.live_cm = conn, cm
        self.session_ready.set()
        logger.info(
            "[roleplay:%s] Realtime session opened (convo_len=%d, hands_free=%s)",
            self.tag,
            len(self.conversation),
            self.hands_free,
        )

    async def _close_session(self) -> None:
        self._reset_provider_state()
        await super()._close_session()

    async def _send_audio(self, session, pcm: bytes) -> None:
        audio = base64.b64encode(self.resample(pcm)).decode()
        await session.input_audio_buffer.append(audio=audio)

    async def _activity_start(self, session) -> None:
        await session.input_audio_buffer.clear()
        self.speech_seen.clear()

    async def _begin_turn(self, *, text: str | None = None) -> None:
        session = self.live_session
        if session is None:
            return
        self.turn_cancelled = False
        self.turn_in_flight = True
        if text is not None:
            self.input_buffer = text
            await session.conversation.item.create(
                item={
                    "type": "message",
                    "role": "user",
                    "content": [{"type": "input_text", "text": text}],
                }
            )
        elif not await self._close_spoken_turn(session):
            # A double tap, a tap by mistake: asked for a reply now, the
            # patient would speak up unprompted.
            logger.info("[roleplay:%s] No speech in the recording", self.tag)
            self.turn_in_flight = False
            await self._send_status("no_speech", "Didn't catch that")
            return
        await session.response.create()

    async def _close_spoken_turn(self, session) -> bool:
        """Push-to-talk "send": close the recording. False if nobody spoke."""
        # Voice detection closes a stretch of speech, and commits it, once it
        # hears silence. A tap right after the last word leaves it none, and
        # left open it reports nothing for the next recording. So give it some.
        silence = b"\0\0" * (REALTIME_SAMPLE_RATE * _CLOSING_SILENCE_MS // 1000)
        await session.input_audio_buffer.append(
            audio=base64.b64encode(silence).decode()
        )
        heard = await _wait(self.speech_seen, _SPEECH_GRACE_S)
        self.speech_seen.clear()
        if not heard:
            await session.input_audio_buffer.clear()
            return False
        if not await _wait(self.speech_idle, _VAD_CLOSE_S):
            logger.warning(
                "[roleplay:%s] Voice detection did not close the turn", self.tag
            )
            await session.input_audio_buffer.commit()
        return True

    async def _complete_turn(self) -> None:
        self.heard = {}
        await super()._complete_turn()

    async def _relay(self, session) -> None:
        # Ends when the connection closes; the caller reconnects.
        async for event in session:
            kind = event.type
            if kind == "response.created":
                self.response_active = True
            elif kind == "response.output_audio.delta":
                await self._play(base64.b64decode(event.delta))
            elif kind in (
                "response.output_audio_transcript.delta",
                "response.output_text.delta",
            ):
                self.output_buffer += event.delta
                await self._send({"ai_text_chunk": self.output_buffer})
            elif kind == "input_audio_buffer.committed":
                self.untranscribed.add(event.item_id)
                self.heard.setdefault(event.item_id, "")
            elif kind == "conversation.item.input_audio_transcription.delta":
                self.heard[event.item_id] = (
                    self.heard.get(event.item_id, "") + event.delta
                )
                self.input_buffer = " ".join(filter(None, self.heard.values()))
                await self._send({"live_transcript": self.input_buffer})
            elif kind in (
                "conversation.item.input_audio_transcription.completed",
                "conversation.item.input_audio_transcription.failed",
            ):
                self.untranscribed.discard(event.item_id)
                usage = getattr(event, "usage", None)
                if getattr(usage, "type", None) == "tokens":
                    details = usage.input_token_details
                    self._track(
                        "transcription",
                        TRANSCRIBE_MODEL,
                        {
                            "text_in": costs.n(details, "text_tokens"),
                            "audio_in": costs.n(details, "audio_tokens"),
                            "text_out": usage.output_tokens,
                        },
                    )
            elif kind == "input_audio_buffer.speech_started":
                self.speech_seen.set()
                self.speech_idle.clear()
                # Push-to-talk has no talking over the patient.
                if self.hands_free and (
                    self.response_active
                    or self.speaking
                    or time.monotonic() < self.playback_until
                ):
                    await self._interrupt()
            elif kind == "input_audio_buffer.speech_stopped":
                self.speech_idle.set()
            elif kind == "response.done":
                self.response_active = False
                # A cancelled reply is billed for what it generated, too.
                if event.response.usage:
                    self._track(
                        "reply",
                        REALTIME_MODEL,
                        costs.realtime_tokens(event.response.usage),
                    )
                if self.drop_next_done:
                    self.drop_next_done = False
                    continue
                if event.response.status == "failed":
                    logger.warning(
                        "[roleplay:%s] Reply failed: %s",
                        self.tag,
                        event.response.status_details,
                    )
                self.finish_task = asyncio.create_task(self._finish_after_playback())
            elif kind == "error":
                # Not fatal: the turn in progress may get no reply.
                logger.warning(
                    "[roleplay:%s] Realtime error: %s", self.tag, event.error
                )

    async def _play(self, pcm: bytes) -> None:
        start = max(self.playback_until, time.monotonic())
        self.playback_until = start + len(pcm) / (2 * REALTIME_SAMPLE_RATE)
        try:
            await self.websocket.send_bytes(pcm)
        except Exception:
            pass

    async def _speak(self, text: str) -> None:
        """Have ElevenLabs say ``text`` and relay the audio as it arrives."""
        # ponytail: one request for the whole reply, so the first sound waits
        # for the last word to be written. Send sentence by sentence (or use
        # ElevenLabs' input-streaming socket) if long replies start too late.
        self.speaking = True
        try:
            async with (
                httpx.AsyncClient(timeout=30) as http,
                http.stream(
                    "POST",
                    _ELEVENLABS_TTS_URL.format(self.tts_voice),
                    params={"output_format": f"pcm_{REALTIME_SAMPLE_RATE}"},
                    headers={"xi-api-key": settings.elevenlabs_api_key},
                    json={"text": text, "model_id": ELEVENLABS_MODEL},
                ) as response,
            ):
                response.raise_for_status()
                # 100 ms a chunk; whole samples only.
                async for chunk in response.aiter_bytes(REALTIME_SAMPLE_RATE // 5):
                    await self._play(chunk[: len(chunk) & ~1])
        except httpx.HTTPError as exc:
            # The reply is still on screen as text, and the turn completes.
            logger.warning("[roleplay:%s] ElevenLabs failed: %s", self.tag, exc)
        finally:
            self.speaking = False

    async def _finish_after_playback(self) -> None:
        if self.tts_voice and self.output_buffer.strip():
            await self._speak(self.output_buffer)
        await asyncio.sleep(max(0.0, self.playback_until - time.monotonic()))
        deadline = time.monotonic() + _TRANSCRIPT_GRACE_S
        while self.untranscribed and time.monotonic() < deadline:
            await asyncio.sleep(0.1)
        self.finish_task = None
        await self._complete_turn()

    async def _interrupt(self) -> None:
        if self.finish_task:
            self.finish_task.cancel()
            self.finish_task = None
        # With server VAD, Realtime cancels a running reply itself.
        self.drop_next_done = self.response_active
        self.playback_until = 0.0
        await self._on_interrupted()
