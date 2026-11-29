import logging
import uuid

import httpx
from fastapi import APIRouter, HTTPException, Request, Response, WebSocket
from google import genai

from ..config import settings
from ..db import SessionLocal
from ..models import TrainingSession
from ..roleplay.live import INPUT_SAMPLE_RATE, LiveRoleplay, transcribe
from ..roleplay.openai_live import ELEVENLABS_MODEL, OpenAIRoleplay
from ..roleplay.patients import Patient, build_persona, get_patient
from ..schemas import SpeakRequest

logger = logging.getLogger(__name__)

router = APIRouter()

# ── Dictation ─────────────────────────────────────────────────────────────────
# One finished recording in (the same 16-bit/16 kHz mono PCM the conversation
# turns capture), text out. This is user-visible output, so it gets a generous
# timeout — a slow call is worth waiting for when the alternative is losing
# what someone just said.
_DICTATION_TIMEOUT_S = 45.0
# ~5 minutes at 16 kHz/16-bit mono; bounds what a caller can push into a model
# call.
_MAX_DICTATION_PCM_BYTES = INPUT_SAMPLE_RATE * 2 * 300
# Below ~0.3 s there is nothing to transcribe — a mistimed click, not speech.
_MIN_DICTATION_PCM_BYTES = INPUT_SAMPLE_RATE * 2 // 3
_DICTATION_MAX_OUTPUT_TOKENS = 2048


def _patient_and_provider(
    training_session_id: str | None,
) -> tuple[Patient | None, str]:
    # The WS handler runs outside FastAPI's request lifecycle, so it opens and
    # closes its own DB session.
    db = SessionLocal()
    try:
        session = db.get(TrainingSession, training_session_id or "")
        if session is None:
            return None, ""
        return get_patient(session.patient_id), session.provider
    finally:
        db.close()


# ── WebSocket endpoint — Live streaming mode ───────────────────────────────────


@router.websocket("/ws")
async def roleplay_ws(websocket: WebSocket) -> None:
    await websocket.accept()

    try:
        init = await websocket.receive_json()
    except Exception:
        await websocket.close(code=1003)
        return

    session_id = init.get("session_id") or str(uuid.uuid4())
    training_session_id = init.get("training_session_id")
    patient, provider = _patient_and_provider(training_session_id)
    if patient is None:
        await websocket.send_json({"error": "Unknown session or patient"})
        await websocket.close()
        return
    if not settings.api_key(provider):
        await websocket.send_json({"error": f"{provider} API key not configured"})
        await websocket.close()
        return

    session = dict(
        hands_free=bool(init.get("hands_free")),
        session_id=session_id,
        training_session_id=training_session_id,
    )
    if provider == "openai":
        # Without the key the patient keeps the OpenAI voice.
        tts_voice = patient.elevenlabs_voice if settings.elevenlabs_api_key else None
        roleplay = OpenAIRoleplay(
            websocket,
            build_persona(patient, audio_tags=bool(tts_voice)),
            voice=patient.openai_voice,
            tts_voice=tts_voice,
            **session,
        )
    else:
        roleplay = LiveRoleplay(
            websocket, build_persona(patient), voice=patient.voice, **session
        )
    await roleplay.run()


# ── HTTP endpoint — dictation ─────────────────────────────────────────────────


@router.post("/transcribe")
async def roleplay_transcribe(request: Request):
    """Transcribe one dictated recording to text.

    The request body is raw mono 16-bit PCM at ``INPUT_SAMPLE_RATE`` — exactly
    what the frontend's ``startPcmCapture`` hands back — so the client posts the
    buffer as-is with no encoding step. Returns ``{"data": {"text": ...}}``.

    A plain utility, unattached to any training session. Nothing is persisted
    here; the caller decides what to do with the text.
    """
    if not settings.gemini_api_key:
        raise HTTPException(status_code=500, detail="Gemini API key not configured")

    pcm = await request.body()
    if len(pcm) > _MAX_DICTATION_PCM_BYTES:
        raise HTTPException(status_code=413, detail="Recording too long.")
    if len(pcm) < _MIN_DICTATION_PCM_BYTES:
        # Not an error — an empty result just leaves the caller's text as it was.
        return {"data": {"text": ""}}

    client = genai.Client(api_key=settings.gemini_api_key)
    try:
        text = await transcribe(
            client,
            pcm,
            "Transcribe this audio verbatim. Punctuate it and break it into "
            "paragraphs so it reads as written notes, but do not summarise, "
            "rephrase, translate or add anything. Output only the transcript "
            "text, with no preamble or commentary. If there is no intelligible "
            "speech, output nothing at all.",
            max_tokens=_DICTATION_MAX_OUTPUT_TOKENS,
            timeout=_DICTATION_TIMEOUT_S,
        )
    except Exception as exc:  # noqa: BLE001 — incl. TimeoutError
        logger.error("[roleplay:transcribe] Dictation failed: %s", exc)
        raise HTTPException(
            status_code=502, detail="Could not transcribe the recording."
        ) from exc

    logger.info("[roleplay:transcribe] %d bytes PCM -> %d chars", len(pcm), len(text))
    return {"data": {"text": text}}


# ── HTTP endpoint — speak verbatim (dev tool) ─────────────────────────────────


@router.post("/speak")
async def roleplay_speak(body: SpeakRequest):
    """Say ``text`` exactly as typed, in the patient's ElevenLabs voice, as MP3.

    For trying out v3 audio tags ("[sighs]") by hand; the frontend shows it in
    dev builds only.
    """
    patient = get_patient(body.patient_id)
    if patient is None or not patient.elevenlabs_voice:
        raise HTTPException(status_code=400, detail="Patient has no ElevenLabs voice")
    if not settings.elevenlabs_api_key:
        raise HTTPException(status_code=500, detail="ElevenLabs API key not configured")
    async with httpx.AsyncClient(timeout=60) as http:
        r = await http.post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{patient.elevenlabs_voice}",
            headers={"xi-api-key": settings.elevenlabs_api_key},
            json={"text": body.text, "model_id": ELEVENLABS_MODEL},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail=f"ElevenLabs: {r.text[:300]}")
    return Response(r.content, media_type="audio/mpeg")
