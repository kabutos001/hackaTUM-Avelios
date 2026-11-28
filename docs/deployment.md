# Deployment

The conversation runs over a long-lived WebSocket, so the backend needs a persistent
service (Render Web Service), not serverless functions. The frontend is a static Vite
build that talks to the backend directly via `VITE_API_URL` (baked in at build time);
Vercel rewrites do not proxy WebSockets.

## Everything on Render

`render.yaml` defines Postgres, the backend (Docker) and the frontend (static site).

1. Render dashboard → **New → Blueprint** → select the repo.
2. Fill in the secrets:
   - `GEMINI_API_KEY`, `OPENAI_API_KEY` (at least one)
   - `CORS_ORIGIN` = frontend URL, e.g. `https://vip-frontend.onrender.com`
   - `VITE_API_URL` = backend URL + `/api`, e.g. `https://vip-backend.onrender.com/api`
3. Migrations run on deploy. If Render assigned other URLs, update the two variables and
   redeploy (the frontend needs a rebuild).

## Frontend on Vercel instead

1. Deploy Postgres and the backend via the Blueprint; delete `vip-frontend`.
2. Vercel → New Project → **Root Directory = `frontend`** (`frontend/vercel.json` adds the
   SPA fallback), with `VITE_API_URL` set as above.
3. Set the backend's `CORS_ORIGIN` to the Vercel production URL. It takes a
   comma-separated list but no wildcards, so preview URLs are blocked. Add
   `capacitor://localhost` for the iOS app (`docs/ios.md`).

## Caveats

- Free web services sleep after about 15 minutes; the first request then takes a minute.
  Hit the URL before a demo.
- Free Postgres expires after 30 days.
- The cost ledger is on local disk and resets on each deploy.
- **No authentication**: anyone with the URL can spend the API budget. Set spending
  limits on the keys.
