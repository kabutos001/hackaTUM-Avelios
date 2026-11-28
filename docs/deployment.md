# Deployment Plan

## Constraint that decides everything

The live voice roleplay runs over a long-lived WebSocket (`/api/roleplay/ws`)
that the backend keeps open for the whole conversation and relays to
Gemini/OpenAI. Serverless platforms (Vercel Functions) cannot hold that, so the
**backend must run as a persistent service** — Render Web Service.

The frontend is a plain Vite SPA and can live on Render (Static Site) or Vercel.
It talks to the backend directly via `VITE_API_URL` (build-time), including the
WebSocket (`wss://…/api/roleplay/ws`, derived from `VITE_API_URL`). Vercel
rewrites do not proxy WebSockets, so do not try to route `/api` through Vercel.

## Recommended: everything on Render (one Blueprint)

`render.yaml` in the repo root defines Postgres, backend (Docker) and frontend
(static site).

1. Push this branch / merge to `main`.
2. Render dashboard → **New → Blueprint** → select the repo.
3. Fill in the prompted secrets:
   - `GEMINI_API_KEY`, `OPENAI_API_KEY` (at least one)
   - `CORS_ORIGIN` = frontend URL, e.g. `https://vip-frontend.onrender.com`
   - `VITE_API_URL` = backend URL + `/api`, e.g. `https://vip-backend.onrender.com/api`
4. First deploy runs `alembic upgrade head` automatically (backend `CMD`).
5. If the service names were taken and Render assigned other URLs, update
   `CORS_ORIGIN` / `VITE_API_URL` and redeploy (frontend needs a rebuild, since
   `VITE_API_URL` is baked in at build time).

## Alternative: frontend on Vercel

1. Deploy Postgres + backend via the Blueprint (you can delete `vip-frontend`).
2. Vercel → New Project → repo, **Root Directory = `frontend`** (preset Vite;
   `frontend/vercel.json` adds the SPA fallback).
3. Env var `VITE_API_URL=https://vip-backend.onrender.com/api`.
4. Set backend `CORS_ORIGIN` to the Vercel production URL. Note: only one origin
   is allowed, so Vercel preview URLs will be blocked by CORS.

## Code changes made for hosting

- `backend/app/config.py`: Render hands out `postgresql://…`; it is rewritten
  to `postgresql+psycopg://…` because the project ships psycopg 3, not psycopg2.
- `render.yaml`, `frontend/vercel.json` added.

## Caveats (free tier)

- Render free web services sleep after ~15 min idle; first request takes ~1 min.
  Hit the URL before a demo, or use a paid instance (Starter).
- Render free Postgres expires after 30 days.
- The cost ledger (`app/costs.py`) writes to local disk, which is ephemeral on
  Render — the running total resets on each deploy/restart.
- **No authentication**: anyone with the URL can start sessions and spend the
  LLM API budget. Set hard spending limits on the API keys, or add a simple
  access gate before sharing the link widely.
- Microphone access requires HTTPS — both Render and Vercel provide it.
