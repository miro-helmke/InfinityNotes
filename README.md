# StudyFlow

StudyFlow is a local-first desktop canvas for notes, tasks, collections, and AI-assisted project planning.

The app runs as a Tauri desktop shell with a React frontend and a local SQLite database. There is no account setup, no login wall, and no required cloud backend. Clone it, install dependencies, start the app, and you are ready to work.

## What you get

- Infinite canvas with draggable notes, tasks, text blocks, connections, and collections
- Local SQLite persistence with automatic bootstrap of a default profile and project
- Project-aware AI assistant via a local Gemini orchestrator
- Chat threads, project overview, pinned context, and canvas actions stored locally
- Multi-select, copy/paste, delete, context menus, mentions, and keyboard shortcuts
- Tauri desktop packaging for a native local-first workflow

## Current architecture

- Frontend: React + TypeScript + Vite + Tailwind
- Desktop shell: Tauri 2 + Rust
- Local database: SQLite via `rusqlite`
- AI service: local Node.js orchestrator using Gemini

Important: the current app no longer depends on Supabase for normal usage. The old `supabase/` folder is kept only as historical reference from an earlier architecture and is not required to run StudyFlow today.

## Quick start

### 1. Prerequisites

You need:

- Node.js 20+
- npm
- Rust toolchain with `cargo`
- Tauri desktop prerequisites for your OS

Windows users typically also need:

- Microsoft C++ Build Tools
- WebView2 Runtime

### 2. Install dependencies

From the repository root:

```bash
npm install
npm --prefix orchestrator install
```

### 3. Configure environment

The app itself can run without AI, but the Gemini assistant needs the local orchestrator.

Create the frontend env file:

```bash
cp .env.example .env
```

Create the orchestrator env file:

```bash
cp orchestrator/.env.example orchestrator/.env
```

Then set your Gemini API key in `orchestrator/.env`.

At minimum:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

The frontend only needs:

```env
VITE_CANVAS_ORCHESTRATOR_URL=http://localhost:8787
```

## Run the project

### Start the Gemini orchestrator

In one terminal:

```bash
npm run orchestrator:dev
```

### Start the desktop app

In a second terminal:

```bash
npm run "tauri dev"
```

The frontend dev server runs on `http://127.0.0.1:1420` during Tauri development.

## Build commands

Web build:

```bash
npm run build
```

Lint:

```bash
npm run lint
```

Desktop dev compile check:

```bash
cargo check --manifest-path src-tauri/Cargo.toml
```

Desktop production build:

```bash
npm run "tauri build"
```

## Local data

StudyFlow stores its working data locally in SQLite.

Default database location:

- Windows: `%APPDATA%\\StudyFlow\\studyflow.db`
- macOS: `~/Library/Application Support/StudyFlow/studyflow.db`
- Linux: `$XDG_DATA_HOME/StudyFlow/studyflow.db` or `~/.local/share/StudyFlow/studyflow.db`

You can override the database location for development with:

```env
STUDYFLOW_DB_PATH=/custom/path/studyflow.db
```

## Project structure

```text
src/             React app and canvas UI
src-tauri/       Tauri desktop shell and Rust SQLite bridge
local-db/        SQLite schema
orchestrator/    Local Gemini orchestration service
supabase/        Archived migration history from an older backend approach
```

## Notes for contributors

- The app is local-first and desktop-first.
- No login is required; a local profile is bootstrapped automatically.
- AI is optional. Without a Gemini key, the canvas and local data features still work.
- The orchestrator talks directly to the same SQLite database as the desktop app.

## Troubleshooting

### The app starts but AI is unavailable

Check:

- `orchestrator/.env` contains `GEMINI_API_KEY`
- the orchestrator is running on `http://localhost:8787`
- root `.env` points to `VITE_CANVAS_ORCHESTRATOR_URL=http://localhost:8787`

### Tauri fails to build

Make sure:

- `cargo` is installed and available
- your OS-specific Tauri prerequisites are installed
- you ran `npm install` in the root and `npm --prefix orchestrator install`

### I want to use the project without AI

That is supported. You can skip the orchestrator entirely and still use the local canvas, notes, tasks, collections, and SQLite persistence.

## License

This repository is licensed under the MIT License. See [LICENSE](./LICENSE).
