# Maya — local Simli experiment

Separate Vite app on branch elina. It does not change VIP's existing frontend or backend. It uses the existing Maya patient profile and existing VIP WebSocket API. The Simli Kate preset is used as Maya's visual representation.

## Run locally

1. From the repository root, configure backend/.env using backend/.env.example with your existing Gemini or OpenAI key, if not already configured. Start VIP's backend and PostgreSQL: `docker compose up --build postgres backend`. Keep it running (port 3000).
2. In another terminal: `cd avatar-test`, `test -f .env.local || cp .env.example .env.local`. Set SIMLI_API_KEY locally. Never commit this file.
3. Run `npm install` and `npm run dev`. Open http://127.0.0.1:5174 and click Start interview. Allow the mic.
4. Select Gemini or OpenAI before starting. Stop the interview to release both connections.

Node >=20.9 required. Local development only: the token endpoint runs inside Vite's development server and intentionally is not included in a static production build. It is not intended to be publicly exposed. Simli session limited to 10 minutes and 2 minutes idle.

## Validation
Test with headphones: start, ask Maya why she came, ask about the timing and location of her pain, interrupt a reply, end. Verify the face moves, only one voice plays, the mic is released, and the patient remains consistent. Simli adds latency; measure it separately from the base voice engine. The existing server sends 24 kHz PCM; this experiment downsamples to 16 kHz before sending it to Simli. On backend truncate, the prototype clears the entire remaining avatar buffer rather than attempting sample-accurate truncation.

Reference: https://github.com/simliai/create-simli-app-gemini and its browser SDK guide.

## Kate and medical-room background

Kate is the visual face; the patient remains Maya Hoffmann and uses her existing female voice. If you already have a local .env.local, change only SIMLI_FACE_ID to c060fe44-9b14-43e8-b92c-83a0e230db11; keep your existing API key.

For a real background inside the video stream, upload a 16:9 medical-room JPG/PNG/WebP (up to 1920x1080, under 5 MB) to Simli's background assets, then put the returned asset ID in SIMLI_BACKGROUND_ID in .env.local and restart Vite. The server forwards background_id to Simli when creating a token. Without an asset ID, Kate's default background is used. See https://docs.simli.com/api-reference/trinity-2/backgrounds.md. Do not expose your key.

## Free-plan workaround: local virtual room

The checkbox Virtual examination room is enabled by default. It runs MediaPipe person segmentation on the incoming Simli video inside the browser, and composites Kate over a bundled illustrated examination room. No Simli background asset or paid background feature is needed; leave SIMLI_BACKGROUND_ID empty. The existing Simli key remains unchanged. The first use downloads the pinned MediaPipe WASM runtime and selfie model from public CDNs; the video frames are processed locally. If loading or segmentation fails, the app restores the original video. Uncheck the option if the laptop is slow or the edges flicker. Audio and the medical patient case are unchanged. Run npm install again after pulling this update. Use recent Chrome for the first test. The illustrated room and masking quality should be checked against Kate's actual stream; this is not yet a live-validated integration.
