# infinityNotes Orchestrator

This is the local Node.js service that powers the infinityNotes AI assistant.

It reads and writes directly to the same local SQLite database used by the Tauri app. There is no Supabase auth, no bearer token, and no cloud session requirement.

## What it does

- receives project-aware chat requests from the desktop app
- builds compact context from local project data
- calls Gemini
- executes local tool actions against SQLite
- returns assistant text plus structured canvas/task/note actions

## Environment

Copy the example file first:

```bash
cp .env.example .env
```

Supported variables:

- `GEMINI_API_KEY` required
- `GEMINI_MODEL` optional, default example uses `gemini-2.5-flash-lite`
- `PORT` optional, defaults to `8787`
- `GEMINI_MIN_REQUEST_INTERVAL_MS` optional, defaults to `12000`
- `STUDYFLOW_DB_PATH` optional, overrides the SQLite path

## Run

From the repository root:

```bash
npm run orchestrator:dev
```

Or from this folder directly:

```bash
npm install
npm run dev
```

## Endpoint

- `GET /health`
- `POST /v1/chat/respond`

The frontend should point to:

```env
VITE_CANVAS_ORCHESTRATOR_URL=http://localhost:8787
```

## Health check

```bash
curl http://localhost:8787/health
```
