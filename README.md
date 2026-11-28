# VIP — Virtual Interview Patient

A virtual patient that medical students can talk to. HackaTUM 2026 entry for the Avelios
challenge.

You pick a patient, take their history by voice, name your suspected diagnosis and get
feedback on what you found, what you missed and how you conducted the conversation.

- How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- How to write a patient: [docs/patients.md](docs/patients.md)
- Scope and open work: [docs/vip-plan.md](docs/vip-plan.md)

## Tech stack

- **Frontend**: React 19, Vite 7, TypeScript, Tailwind CSS 4
- **Backend**: FastAPI, SQLAlchemy, Alembic, Gemini Live API (`google-genai`) or OpenAI Realtime (`openai`)
- **Database**: PostgreSQL 16

## Quick start

You need Docker, and a Google Gemini API key and/or an OpenAI API key (the model is
chosen per session on the patient picker).

```bash
cp backend/.env.example backend/.env   # then set GEMINI_API_KEY and/or OPENAI_API_KEY
docker compose up --build
```

Open http://localhost:5173. The backend runs migrations on startup.

If you ran an older version of this repository before, its database no longer matches:
reset it once with `docker compose down -v`.

### Without Docker for the app

```bash
docker compose up postgres -d

cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --host 0.0.0.0 --port 3000 --reload

cd frontend
npm install
npm run dev
```

## Using it from a phone

Browsers only allow the microphone over HTTPS, so open the app on the phone through a
tunnel to the frontend. The frontend forwards API and WebSocket traffic to the backend,
so one tunnel is enough:

```bash
npx cloudflared tunnel --url http://localhost:5173
```

Open the `https://…trycloudflare.com` address it prints. Any other HTTPS tunnel to port
5173 works the same way.

## Commands

| Where       | Command                                                   | What it does                                |
| ----------- | --------------------------------------------------------- | ------------------------------------------- |
| `backend/`  | `uv run pytest`                                           | Run tests                                   |
| `backend/`  | `uv run python -m scripts.interview frank "Hello"`        | Interview a patient from the terminal       |
| `backend/`  | `uv run python -m scripts.ws_check`                       | Edge-case checks for the live WebSocket     |
| `backend/`  | `uv run python -m scripts.boilerplate_check`              | How often the patient steps out of the role |
| `backend/`  | `make format` / `make lint`                               | Ruff                                        |
| `backend/`  | `uv run alembic revision --autogenerate -m "description"` | Create a migration                          |
| `frontend/` | `npm run build`                                           | Type-check and build                        |
| `frontend/` | `npm run lint` / `npm run format`                         | ESLint / Prettier                           |

`interview` and `ws_check` need the backend running; all three use the real model. `ws_check` synthesizes
speech with the macOS `say` command.

## Environment variables

| Variable            | Where    | Purpose                                                                    |
| ------------------- | -------- | -------------------------------------------------------------------------- |
| `GEMINI_API_KEY`    | backend  | Sessions run on Gemini (voice and feedback).                               |
| `OPENAI_API_KEY`    | backend  | Sessions run on OpenAI (voice and feedback).                               |
| `ELEVENLABS_API_KEY` | backend | Optional. ElevenLabs voices for patients that name one, on OpenAI sessions. |
| `DATABASE_URL`      | backend  | PostgreSQL connection string                                               |
| `CORS_ORIGIN`       | backend  | Frontend origins, comma-separated (iOS app: `capacitor://localhost`).      |
| `PROMPTS_DIR`       | backend  | Optional. Where prompt files live (default `app/prompts`).                 |
| `PATIENTS_DIR`      | backend  | Optional. Where patient files live (default `app/patients`).               |
| `APP_ENV`           | backend  | `development` shows exception messages in 500 responses                    |
| `VITE_API_URL`      | frontend | Optional. Backend URL including `/api`. Unset = same origin via proxy.     |
| `VITE_PROXY_TARGET` | frontend | Optional. Where the dev server forwards `/api` (default `localhost:3000`). |

## Deployment

Render (backend + Postgres, optionally frontend) via `render.yaml`; frontend can
alternatively go on Vercel. See [docs/deployment.md](docs/deployment.md).
