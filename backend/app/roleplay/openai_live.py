"""The OpenAI Realtime variant of ``LiveRoleplay``.

Same client socket protocol and turn bookkeeping as the Gemini version; only the
provider hooks differ. Two things the Live API does for us have to be done here:

- **Resampling.** The mic sends 16 kHz; Realtime only takes 24 kHz.
- **Playback timing.** Realtime streams the reply faster than it is spoken and
  says ``response.done`` when generation ends. The Live API paces itself, so
  ``turn_complete`` and interruptions line up with what the student hears. Here
  the playback end is estimated from the audio sent, and the turn completes
  (and speech still counts as an interruption) until then.
"""

import asyncio
import base64
import logging
import time
from array import array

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
        turn_detection = (
            {
                "type": "server_vad",
                "silence_duration_ms": _HANDS_FREE_SILENCE_MS,
                # Need clear speech to count as a turn (or an interruption), so
                # room noise and speaker echo don't cut the patient off.
                "threshold": 0.7,
                "create_response": True,
                "interrupt_response": True,
            }
            if self.hands_free
            else None
        )
        return {
            "type": "realtime",
            "instructions": "\n\n".join(p.text or "" for p in parts),
            "output_modalities": ["audio"],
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
        # The reply being cut off was already recorded; its response.done
        # (status "cancelled") must not record it again.
        self.drop_next_done = False
        self.awaiting_transcript = False
        self.playback_until = 0.0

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
        else:
            await session.input_audio_buffer.commit()
        await session.response.create()

    async def _relay(self, session) -> None:
        # Ends when the connection closes; the caller reconnects.
        async for event in session:
            kind = event.type
            if kind == "response.created":
                self.response_active = True
            elif kind == "response.output_audio.delta":
                pcm = base64.b64decode(event.delta)
                start = max(self.playback_until, time.monotonic())
                self.playback_until = start + len(pcm) / (2 * REALTIME_SAMPLE_RATE)
                try:
                    await self.websocket.send_bytes(pcm)
                except Exception:
                    pass
            elif kind == "response.output_audio_transcript.delta":
                self.output_buffer += event.delta
                await self._send({"ai_text_chunk": self.output_buffer})
            elif kind == "input_audio_buffer.committed":
                self.awaiting_transcript = True
            elif kind == "conversation.item.input_audio_transcription.delta":
                self.input_buffer += event.delta
                await self._send({"live_transcript": self.input_buffer})
            elif kind in (
                "conversation.item.input_audio_transcription.completed",
                "conversation.item.input_audio_transcription.failed",
            ):
                self.awaiting_transcript = False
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
                if self.response_active or time.monotonic() < self.playback_until:
                    await self._interrupt()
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
                # E.g. committing an empty push-to-talk buffer. Not fatal.
                logger.warning(
                    "[roleplay:%s] Realtime error: %s", self.tag, event.error
                )

    async def _finish_after_playback(self) -> None:
        await asyncio.sleep(max(0.0, self.playback_until - time.monotonic()))
        deadline = time.monotonic() + _TRANSCRIPT_GRACE_S
        while self.awaiting_transcript and time.monotonic() < deadline:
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
