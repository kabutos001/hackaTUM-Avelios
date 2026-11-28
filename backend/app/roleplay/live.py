"""The live (Gemini Live API) roleplay behind the ``/roleplay/ws`` socket.

``LiveRoleplay`` owns one WebSocket for its lifetime: it relays the user's audio
or typed turns to a Live session, relays the reply back, and persists every
finished turn.

Two ways of taking turns, switchable mid-session:

- **hands-free** — the mic stays open, the Live API detects when the user
  starts and stops speaking, and speaking over the patient interrupts them;
- **push-to-talk** — the client marks where each turn starts and ends. For
  loud rooms.
"""

import asyncio
import io
import json
import logging
import time
import wave
from typing import Iterable, Mapping

from fastapi import WebSocket, WebSocketDisconnect
from google import genai
from google.genai import types

from ..config import settings
from ..genai_utils import TEXT_MODEL
from .guard import boilerplate_start
from .store import load_conversation_history, persist_rows

logger = logging.getLogger(__name__)

LIVE_MODEL = "models/gemini-3.1-flash-live-preview"
INPUT_SAMPLE_RATE = 16000
# The patient's speech: 16-bit mono at 24 kHz.
_OUTPUT_BYTES_PER_SECOND = 24000 * 2

# Upper bound on a single typed turn. Text turns skip the audio path entirely,
# so nothing else caps their size; without this a malformed frame could push an
# unbounded string into the system prompt on the next reconnect.
_MAX_TEXT_TURN_CHARS = 4000

# Hands-free mode: how long the user must be silent before the Live API treats
# their turn as finished. Lower replies faster but cuts in on thinking pauses.
_HANDS_FREE_SILENCE_MS = 500

# How long to let a reply finish after the client disconnects mid-turn, before
# saving it as it stands.
_DISCONNECT_GRACE_S = 2.0


def _pcm_to_wav(pcm: bytes, *, sample_rate: int) -> bytes:
    """Wrap raw mono 16-bit PCM in a WAV container.

    ``generate_content`` accepts ``audio/wav`` but not the bare ``audio/pcm``
    the Live streaming API uses.
    """
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)  # 16-bit
        wf.setframerate(sample_rate)
        wf.writeframes(pcm)
    return buf.getvalue()


async def transcribe(
    client: genai.Client,
    pcm: bytes,
    prompt: str,
    *,
    max_tokens: int,
    timeout: float,
) -> str:
    """Transcribe raw input PCM with one ``generate_content`` call.

    Raises on failure or timeout; each caller decides how to degrade.
    """
    wav = _pcm_to_wav(pcm, sample_rate=INPUT_SAMPLE_RATE)
    response = await asyncio.wait_for(
        client.aio.models.generate_content(
            model=TEXT_MODEL,
            contents=[
                types.Content(
                    role="user",
                    parts=[
                        types.Part(text=prompt),
                        types.Part(
                            inline_data=types.Blob(data=wav, mime_type="audio/wav")
                        ),
                    ],
                )
            ],
            config=types.GenerateContentConfig(
                temperature=0.0, max_output_tokens=max_tokens
            ),
        ),
        timeout=timeout,
    )
    return (response.text or "").strip()


def _system_instruction(
    persona: str, history: Iterable[Mapping[str, str]]
) -> list[types.Part]:
    """Persona plus everything said so far.

    Live API sessions keep no state across reconnects, so the transcript is
    re-sent on every connect.
    """
    parts = [types.Part(text=persona)]
    lines = [
        f"{'me' if turn['role'] == 'ai' else 'them'}: {turn['text']}"
        for turn in history
    ]
    if lines:
        parts.append(
            types.Part(
                text="## CONVERSATION SO FAR\n\n"
                "`me` is you, `them` is the person you are talking to. "
                "Continue the conversation as `me`.\n\n" + "\n".join(lines)
            )
        )
    return parts


def _live_config(
    system_prompt: list[types.Part], *, voice: str, hands_free: bool
) -> types.LiveConnectConfig:
    if hands_free:
        detection = types.AutomaticActivityDetection(
            disabled=False,
            # Reply sooner after the user stops talking.
            end_of_speech_sensitivity=types.EndSensitivity.END_SENSITIVITY_HIGH,
            silence_duration_ms=_HANDS_FREE_SILENCE_MS,
            # Need clear speech to count as a turn (or an interruption), so
            # room noise and speaker echo don't cut the patient off.
            start_of_speech_sensitivity=types.StartSensitivity.START_SENSITIVITY_LOW,
        )
    else:
        detection = types.AutomaticActivityDetection(disabled=True)
    return types.LiveConnectConfig(
        response_modalities=["AUDIO"],
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
            )
        ),
        system_instruction=system_prompt,
        realtime_input_config=types.RealtimeInputConfig(
            automatic_activity_detection=detection
        ),
        context_window_compression=types.ContextWindowCompressionConfig(
            sliding_window=types.SlidingWindow(),
        ),
    )


class LiveRoleplay:
    """One WebSocket's roleplay session. ``run()`` until the user leaves."""

    def __init__(
        self,
        websocket: WebSocket,
        persona: str,
        *,
        voice: str,
        hands_free: bool,
        session_id: str,
        training_session_id: str,
    ) -> None:
        self.websocket = websocket
        self.persona = persona
        self.voice = voice
        self.hands_free = hands_free
        self.session_id = session_id
        self.training_session_id = training_session_id
        self.tag = session_id[:8]
        self.client = self._make_client()
        self.session_ready = asyncio.Event()

        self.input_buffer = ""
        self.output_buffer = ""
        self.audio_chunks = 0
        self.conversation: list[dict] = []
        self.live_session = None
        self.live_cm = None
        # True once the user has opened a turn (spoken or typed) and the reply
        # for it hasn't landed yet. Guards against a typed turn arriving
        # mid-recording or two arriving back to back.
        self.turn_in_flight = False
        # Set by a cancel, cleared when the next turn opens. The reply to a
        # cancelled turn may still be in flight on the Live API side; this tells
        # the response loop to drop it. Previously inferred from both buffers
        # being empty, which a typed turn can also produce.
        self.turn_cancelled = False
        # Set when the user talks over the patient. The Live API follows an
        # interruption with a turn_complete for the reply it just abandoned;
        # that turn was already recorded at the interruption, so the
        # turn_complete must not record it a second time.
        self.interrupted_pending = False

        # ── Boilerplate guard (see guard.py) ──────────────────────────────────
        # For the reply in progress: how much audio has been relayed, when the
        # first of it went out, and how much had gone out when each piece of
        # text arrived. Text arrives just ahead of its audio, and the model
        # sends audio about three times faster than it is spoken, so the
        # boilerplate shows up in the text seconds before it would be heard.
        self.reply_audio_bytes = 0
        self.reply_started_at: float | None = None
        self.audio_marks: list[tuple[int, int]] = []
        # True from a cut until the Live API closes that reply: the rest of
        # what it sends for the reply is dropped instead of relayed.
        self.reply_cut = False
        # True from a cut until the cut turn has been completed, by the timer,
        # an interruption or the Live API's turn_complete, whichever is first.
        self.cut_open = False
        self.cut_timer: asyncio.Task | None = None

    # ── Provider hooks: the only methods that talk to the model. ──────────────
    # ``OpenAIRoleplay`` overrides these; everything else is shared.

    def _make_client(self):
        return genai.Client(api_key=settings.gemini_api_key)

    async def _send_audio(self, session, pcm: bytes) -> None:
        await session.send_realtime_input(
            audio=types.Blob(data=pcm, mime_type=f"audio/pcm;rate={INPUT_SAMPLE_RATE}")
        )

    async def _activity_start(self, session) -> None:
        await session.send_realtime_input(activity_start=types.ActivityStart())

    async def _send(self, payload: dict) -> None:
        try:
            await self.websocket.send_text(json.dumps(payload))
        except Exception:
            pass

    async def _send_status(self, label: str, detail: str = "") -> None:
        logger.info("[roleplay:%s] %s %s", self.tag, label, detail)
        await self._send({"status": label, "detail": detail})

    async def run(self) -> None:
        logger.info(
            "[roleplay:%s] Live session started (training_session=%s)",
            self.tag,
            self.training_session_id[:8],
        )
        try:
            # Seed conversation from persisted messages so resuming a session
            # gives the AI the full prior context, not just the empty persona
            # prompt. Frontend rehydrates UI turns from the same DB rows.
            self.conversation = load_conversation_history(self.training_session_id)
            if self.conversation:
                logger.info(
                    "[roleplay:%s] Resuming with %d prior turns from DB",
                    self.tag,
                    len(self.conversation),
                )

            await self._send_status("connecting", "Connecting to Live API…")
            await self._open_session()
            await self._send_status("connected", "Live API ready")

            t1 = asyncio.create_task(self.forward_from_client())
            t2 = asyncio.create_task(self.process_live_responses())

            _done, pending = await asyncio.wait(
                [t1, t2], return_when=asyncio.FIRST_COMPLETED
            )

            # If the client left while a turn was in flight, give the Live API a
            # moment to finish it, then save whatever was said so far. Waiting for
            # the real turn_complete is not an option: it only arrives once the
            # reply would have finished playing, which for a long answer is well
            # after the student has moved on to the diagnosis screen.
            client_left = t1 in _done and not t2.done()
            if client_left and (self.input_buffer or self.output_buffer):
                deadline = asyncio.get_running_loop().time() + _DISCONNECT_GRACE_S
                while asyncio.get_running_loop().time() < deadline:
                    if not (self.input_buffer or self.output_buffer) or t2.done():
                        break
                    await asyncio.sleep(0.1)

            for t in (t1, t2):
                if not t.done():
                    t.cancel()
                    try:
                        await t
                    except (asyncio.CancelledError, Exception):
                        pass

            if client_left and (self.input_buffer or self.output_buffer):
                logger.info("[roleplay:%s] Saving the unfinished turn", self.tag)
                # The socket is gone; the sends inside swallow that.
                await self._complete_turn()

            await self._close_session()

        except WebSocketDisconnect:
            logger.info("[roleplay:%s] Client disconnected", self.tag)
        except Exception as exc:
            logger.error("[roleplay:%s] WebSocket error: %s", self.tag, exc)
            try:
                await self.websocket.send_json({"error": str(exc)})
                await self.websocket.close()
            except Exception:
                pass

    async def _open_session(self) -> None:
        """Open a new Live API session, re-seeded with the conversation so far."""
        self.session_ready.clear()
        # A reply in progress died with the old session (a drop, a cancel, a
        # mode switch): never let its cut mute the new one.
        self.reply_cut = False
        self._reset_reply()
        parts = _system_instruction(self.persona, self.conversation)
        config = _live_config(parts, voice=self.voice, hands_free=self.hands_free)
        cm = self.client.aio.live.connect(model=LIVE_MODEL, config=config)
        self.live_session = await cm.__aenter__()
        self.live_cm = cm
        self.session_ready.set()
        logger.info(
            "[roleplay:%s] Live API session opened (convo_len=%d, hands_free=%s)",
            self.tag,
            len(self.conversation),
            self.hands_free,
        )

    async def _close_session(self) -> None:
        """Close the current Live API session."""
        self.session_ready.clear()
        self.live_session = None
        cm = self.live_cm
        if cm:
            try:
                await cm.__aexit__(None, None, None)
            except Exception:
                pass
        self.live_cm = None

    async def _begin_turn(self, *, text: str | None = None) -> None:
        """Close out the user's turn and let the AI reply."""
        session = self.live_session
        if session is None:
            return

        self.turn_cancelled = False
        self.turn_in_flight = True

        if text is not None:
            # Stands in for the input transcription a spoken turn gets back from
            # the Live API. Without it the turn would complete with an empty
            # buffer and be persisted as if the user had said nothing.
            self.input_buffer = text
            await session.send_client_content(
                turns=types.Content(role="user", parts=[types.Part(text=text)]),
                turn_complete=True,
            )
        else:
            # VAD is disabled, so turn boundaries are ours to draw.
            await session.send_realtime_input(activity_end=types.ActivityEnd())

    async def forward_from_client(self) -> None:
        try:
            while True:
                msg = await self.websocket.receive()

                if msg.get("type") == "websocket.disconnect":
                    if self.audio_chunks == 0:
                        logger.warning(
                            "[roleplay:%s] Client disconnected before sending any "
                            "audio (likely microphone permission denied)",
                            self.tag,
                        )
                    else:
                        logger.info(
                            "[roleplay:%s] Client disconnected after %d audio chunks",
                            self.tag,
                            self.audio_chunks,
                        )
                    return

                # Wait for a live session to be ready (blocks during reconnect)
                await self.session_ready.wait()
                session = self.live_session
                if not session:
                    continue

                # A frame that fails must not end the conversation: it may be
                # malformed, or the Live connection may have just dropped (the
                # response loop reconnects, and this frame is simply lost).
                try:
                    if msg.get("bytes"):
                        self.audio_chunks += 1
                        if self.audio_chunks % 50 == 1:
                            logger.info(
                                "[roleplay:%s] Receiving audio (chunk %d, %d bytes)",
                                self.tag,
                                self.audio_chunks,
                                len(msg["bytes"]),
                            )
                        await self._send_audio(session, msg["bytes"])

                    elif msg.get("text"):
                        try:
                            data = json.loads(msg["text"])
                        except json.JSONDecodeError:
                            continue
                        if isinstance(data, dict):
                            await self._handle_control(data)
                except (WebSocketDisconnect, asyncio.CancelledError):
                    raise
                except Exception as exc:
                    logger.warning("[roleplay:%s] Dropped a frame: %s", self.tag, exc)

        except WebSocketDisconnect:
            logger.info("[roleplay:%s] WebSocket disconnected", self.tag)
        except Exception as exc:
            logger.error("[roleplay:%s] Forwarder error: %s", self.tag, exc)

    async def _handle_control(self, data: dict) -> None:
        """One JSON control frame from the client: a mode switch, cancel,
        activity_start, activity_end, or a typed turn. Only called while a Live
        session is open."""
        if "hands_free" in data:
            # Voice detection is fixed when a Live session opens, so switching
            # means reconnecting; the response loop reopens with the new mode.
            self.hands_free = bool(data["hands_free"])
            logger.info("[roleplay:%s] hands_free=%s", self.tag, self.hands_free)
            self.input_buffer = ""
            self.output_buffer = ""
            self.turn_in_flight = False
            await self._close_session()
        elif data.get("cancel"):
            logger.info(
                "[roleplay:%s] Cancel — discarding partial turn, reconnecting",
                self.tag,
            )
            self.input_buffer = ""
            self.output_buffer = ""
            self.turn_in_flight = False
            # The Live API may still emit a reply for the turn we just
            # abandoned; this tells the response loop to drop it rather than
            # persist it.
            self.turn_cancelled = True
            await self._close_session()
            await self._send_status("cancelled", "Turn cancelled")
        elif data.get("activity_start"):
            if self.turn_in_flight:
                logger.warning(
                    "[roleplay:%s] activity_start while a turn is already in flight"
                    " — ignoring",
                    self.tag,
                )
                return
            logger.info("[roleplay:%s] Activity start", self.tag)
            self.turn_cancelled = False
            self.turn_in_flight = True
            await self._activity_start(self.live_session)
        elif data.get("activity_end"):
            logger.info("[roleplay:%s] Activity end", self.tag)
            await self._begin_turn()
        elif "text" in data:
            typed = data.get("text")
            if not isinstance(typed, str) or not typed.strip():
                logger.warning("[roleplay:%s] Ignoring empty text turn", self.tag)
                await self._send({"error": "Cannot send an empty message."})
                return
            if self.turn_in_flight:
                logger.warning(
                    "[roleplay:%s] Text turn while a turn is already in flight"
                    " — ignoring",
                    self.tag,
                )
                await self._send(
                    {"error": "Wait for the current turn to finish before sending."}
                )
                return
            typed = typed.strip()[:_MAX_TEXT_TURN_CHARS]
            logger.info("[roleplay:%s] Text turn — %r", self.tag, typed[:80])
            await self._begin_turn(text=typed)

    async def process_live_responses(self) -> None:
        while True:
            session = self.live_session
            if not session:
                await self.session_ready.wait()
                session = self.live_session
                if not session:
                    continue

            try:
                await self._relay(session)
            except asyncio.CancelledError:
                logger.info("[roleplay:%s] Response stream cancelled", self.tag)
                raise
            except Exception as exc:
                # Also the normal path after a cancel or a mode switch (1000).
                logger.warning("[roleplay:%s] Live stream closed: %s", self.tag, exc)

            # The connection dropped or was closed on purpose (cancel, mode
            # switch) — reconnect with the history in the system prompt.
            logger.info(
                "[roleplay:%s] Stream ended, reconnecting with %d turns of history...",
                self.tag,
                len(self.conversation),
            )
            # An unexpected drop can catch a turn half way. Save what was said
            # so it is not glued onto the next turn, and so the client hears a
            # turn_complete; if nothing had been said yet, tell the client so it
            # does not wait for a reply that will never come. (A cancel or a
            # mode switch has already cleared all of this.)
            if self.input_buffer or self.output_buffer:
                await self._complete_turn()
            elif self.turn_in_flight:
                await self._send({"error": "Connection hiccup. Please say that again."})
            await self._close_session()
            # A turn that was in flight when the stream dropped will never
            # get its turn_complete, so clear the guard here or the user
            # stays locked out of the reconnected session. Same for the
            # cancel flag: the abandoned turn died with the old stream, so
            # leaving it set would drop the reply to whatever the user does
            # next.
            self.turn_in_flight = False
            self.turn_cancelled = False
            try:
                await self._open_session()
                await self._send_status("connected", "Reconnected")
            except Exception as exc:
                logger.error("[roleplay:%s] Reconnect failed: %s", self.tag, exc)
                return

    async def _relay(self, session) -> None:
        """Relay one Live session's output to the client until it closes."""
        # receive() yields one model turn and then returns, so keep
        # calling it: the same Live session serves the whole
        # conversation. A closed connection raises instead.
        while True:
            async for response in session.receive():
                sc = response.server_content
                if not sc:
                    continue

                if getattr(sc, "interrupted", False):
                    if self.reply_cut:
                        # Talking over a cut reply: stop what is left of it now.
                        await self._send({"type": "interrupted"})
                        await self._complete_cut()
                    else:
                        await self._on_interrupted()

                # Relay AI audio bytes directly to the frontend
                if response.data and not self.reply_cut:
                    # New speech: whatever was interrupted is behind us.
                    self.interrupted_pending = False
                    if self.reply_started_at is None:
                        self.reply_started_at = time.monotonic()
                    self.reply_audio_bytes += len(response.data)
                    try:
                        await self.websocket.send_bytes(response.data)
                    except Exception:
                        pass

                it = getattr(sc, "input_transcription", None)
                if it and getattr(it, "text", None):
                    self.input_buffer += it.text
                    await self._send({"live_transcript": self.input_buffer})

                ot = getattr(sc, "output_transcription", None)
                if ot and getattr(ot, "text", None) and not self.reply_cut:
                    self.audio_marks.append(
                        (len(self.output_buffer), self.reply_audio_bytes)
                    )
                    self.output_buffer += ot.text
                    cut = boilerplate_start(self.output_buffer)
                    if cut is None:
                        await self._send({"ai_text_chunk": self.output_buffer})
                    else:
                        await self._cut_reply(cut)

                if getattr(sc, "turn_complete", False):
                    if self.reply_cut:
                        # The Live API has closed the reply we cut short.
                        self.reply_cut = False
                        await self._complete_cut()
                    elif self.interrupted_pending:
                        self.interrupted_pending = False
                    else:
                        await self._complete_turn()

    def _reset_reply(self) -> None:
        """Forget the guard's bookkeeping for the reply that just ended."""
        self.reply_audio_bytes = 0
        self.reply_started_at = None
        self.audio_marks = []
        self.cut_open = False
        timer, self.cut_timer = self.cut_timer, None
        if timer and timer is not asyncio.current_task():
            timer.cancel()

    async def _cut_reply(self, cut: int) -> None:
        """The model has stepped out of the role: keep the reply up to text
        position ``cut`` and drop the rest, text and audio."""
        # The audio that had gone out when the first dropped text arrived is
        # where the kept speech ends.
        audio_bytes = next(
            (sent for position, sent in self.audio_marks if position >= cut),
            self.reply_audio_bytes,
        )
        seconds = audio_bytes / _OUTPUT_BYTES_PER_SECOND
        logger.warning(
            "[roleplay:%s] Cut model boilerplate %.1fs into the reply: %r",
            self.tag,
            seconds,
            self.output_buffer[cut:].strip()[:160],
        )
        self.output_buffer = self.output_buffer[:cut].rstrip()
        self.reply_cut = self.cut_open = True
        # The client holds the audio it has not played yet: have it stop there.
        await self._send({"type": "truncate", "audio_seconds": seconds})
        await self._send({"ai_text_chunk": self.output_buffer})
        # The Live API reports the turn complete only once the whole reply,
        # boilerplate included, would have played. End it when the kept part has.
        started = self.reply_started_at or time.monotonic()
        self.cut_timer = asyncio.create_task(
            self._complete_cut(after=started + seconds - time.monotonic())
        )

    async def _complete_cut(self, after: float = 0.0) -> None:
        """Complete a cut turn, once, whoever gets here first."""
        if after > 0:
            await asyncio.sleep(after)
        if self.cut_open:
            await self._complete_turn()

    async def _on_interrupted(self) -> None:
        """The user started talking over the patient."""
        logger.info("[roleplay:%s] Interrupted by the user", self.tag)
        # Tell the client first so it stops playing queued audio right away.
        await self._send({"type": "interrupted"})
        # ponytail: records everything the model had generated, which can run a
        # sentence past what was actually heard. Trim by played duration if the
        # feedback ever credits a fact the student never heard.
        await self._complete_turn()
        self.interrupted_pending = True

    async def _complete_turn(self) -> None:
        """The Live API finished a reply: record, persist and relay the turn."""
        self._reset_reply()
        # Drop the reply to a turn the user cancelled. This is an explicit flag
        # rather than an empty-buffer check because a typed turn legitimately
        # produces no input transcription of its own.
        if self.turn_cancelled:
            self.turn_cancelled = False
            return
        user_transcript = self.input_buffer.strip()
        response_text = self.output_buffer.strip()
        self.input_buffer = ""
        self.output_buffer = ""
        self.turn_in_flight = False

        if user_transcript:
            self.conversation.append({"role": "user", "text": user_transcript})
        if response_text:
            self.conversation.append({"role": "ai", "text": response_text})

        persist_rows(
            self.training_session_id,
            [
                ("user", user_transcript, "reply", None),
                ("ai", response_text, "reply", None),
            ],
        )

        await self._send(
            {
                "type": "turn_complete",
                "user_transcript": user_transcript,
                "response_text": response_text,
                "message_type": "reply",
            }
        )
        await self._send_status("listening", "Your turn…")
