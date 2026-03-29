# infinityNotes

infinityNotes is a local-first desktop canvas for planning projects with notes, tasks, text blocks, collections, connections, and an optional Gemini-powered AI workspace assistant.

It runs as a Tauri desktop app with a React frontend, a local SQLite database, and a local Node.js orchestrator. There is no account wall, no required cloud backend, and no mandatory login flow.

## What infinityNotes is

infinityNotes is built for people who want to:

- sketch projects on an infinite canvas
- organize ideas into notes, tasks, and collections
- connect blocks visually like a lightweight workflow board
- use AI to generate plans, notes, and tasks directly into the canvas
- keep everything stored locally on their own machine

## Core features

- Infinite canvas with draggable notes, tasks, headings, and text blocks
- Collections with custom colors and visual grouping
- Drag-to-connect node handles with live preview lines
- Chat + prompt workflow for AI-assisted planning
- Step-by-step AI playback on the canvas
- Local SQLite persistence for projects, chats, notes, tasks, and canvas state
- Multi-project workspace flow with a dedicated home screen
- Desktop onboarding for AI setup
- Keyboard shortcuts like copy, paste, delete, undo, redo, and select all

## Tech stack

- Frontend: React + TypeScript + Vite + Tailwind
- Desktop shell: Tauri 2 + Rust
- Local database: SQLite via `rusqlite`
- AI service: local Node.js orchestrator using Gemini

## Architecture

infinityNotes is now local-first.

- The desktop app owns the data layer
- The app stores its working state in a local SQLite database
- The Gemini orchestrator reads and writes against that same local database
- Supabase is no longer part of the normal runtime path

The `supabase/` folder is kept only as historical reference from an older architecture and is not required to run the app.

## First-time user flow

When a new user opens infinityNotes:

1. A short intro screen appears
2. AI onboarding appears if local AI config is still missing
3. The user can:
   - enter the local orchestrator URL
   - enter their Gemini API key
   - choose a Gemini model
4. infinityNotes saves the config locally
5. infinityNotes can install orchestrator dependencies and start the local AI service from inside the app
6. The user then lands on the home screen and can create or open projects

If the user does not want AI yet, they can continue without it and still use the app normally.

## Requirements

### Required for the desktop app

- Node.js 20+
- npm
- Rust toolchain with `cargo`
- Tauri prerequisites for your OS

### Required for AI features

- A Gemini API key
- Node.js available on the machine so the local orchestrator can run

### Platform notes

#### Windows

Usually needed:

- Microsoft C++ Build Tools
- WebView2 Runtime

#### macOS

Node.js should be installed in one of the normal locations, for example:

- `/opt/homebrew/bin/node`
- `/usr/local/bin/node`

infinityNotes will try those common paths automatically when starting the orchestrator.

## Quick start

### 1. Clone the repository

```bash
git clone git@github.com:miro187/StudyFlow.git InfinityNotes
cd InfinityNotes
```

### 2. Install the root dependencies

```bash
npm install
```

That is the only install step most users need up front.

The app can install the orchestrator package dependencies itself later during onboarding or from Settings when the user enables AI.

### 3. Start the desktop app

```bash
npm run "tauri dev"
```

That starts:

- the Vite dev server
- the Tauri desktop window

### 4. Complete onboarding

Inside the app:

- enter your local orchestrator URL
- enter your Gemini API key
- choose a Gemini model
- click `Save, install, and start AI service`

If AI is not needed yet, click `Continue without AI for now`.

## Manual AI service workflow

The app can handle the normal AI setup flow for users directly from the UI.

If you want to run the orchestrator manually during development, you still can:

```bash
npm --prefix orchestrator install
npm run orchestrator:dev
```

## Environment files

### Frontend

Optional root env file:

```bash
cp .env.example .env
```

Current default:

```env
VITE_CANVAS_ORCHESTRATOR_URL=http://localhost:8787
```

### Orchestrator

Optional orchestrator env file:

```bash
cp orchestrator/.env.example orchestrator/.env
```

Useful variables:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash-lite
PORT=8787
GEMINI_MIN_REQUEST_INTERVAL_MS=12000
```

Important: the app can also store and reuse the Gemini configuration locally through onboarding and Settings, so manual env editing is no longer the only path.

## Available scripts

### Root

```bash
npm run dev
npm run build
npm run lint
npm run preview
npm run "tauri dev"
npm run "tauri build"
npm run orchestrator:dev
npm run orchestrator:start
npm run orchestrator:check
```

### Orchestrator

From `orchestrator/`:

```bash
npm install
npm run dev
npm run start
npm run check
```

## Local data

infinityNotes stores data locally in SQLite.

Typical database location:

- Windows: `%APPDATA%\\InfinityNotes\\infinitynotes.db`
- macOS: `~/Library/Application Support/InfinityNotes/infinitynotes.db`
- Linux: `$XDG_DATA_HOME/InfinityNotes/infinitynotes.db` or `~/.local/share/InfinityNotes/infinitynotes.db`

You can override the location with:

```env
STUDYFLOW_DB_PATH=/custom/path/infinitynotes.db
```

## Project structure

```text
src/             React app, canvas UI, home screen, onboarding, settings
src-tauri/       Tauri shell, Rust commands, SQLite bridge, desktop icons
local-db/        SQLite schema
orchestrator/    Local Gemini orchestration service
supabase/        Archived history from the older backend approach
```

## Development notes

- infinityNotes is desktop-first
- A local profile is bootstrapped automatically
- Workspaces are effectively local projects
- AI is optional
- The app can be used without any Gemini setup
- The orchestrator is local and talks directly to the same SQLite database as the app

## Troubleshooting

### The app opens but AI is unavailable

Check:

- Node.js is installed
- your Gemini API key is set in onboarding or Settings
- the orchestrator URL is correct, usually `http://localhost:8787`
- the local AI service was installed and started successfully

If needed, retry from:

- onboarding
- Settings → AI setup

### The local AI service could not be started

Typical causes:

- Node.js is missing
- npm is missing
- `orchestrator/` dependencies have not been installed yet
- the selected port is already in use

The app now tries to install orchestrator dependencies automatically, but it still requires a working local Node/npm setup.

### macOS cannot find Node

Install Node.js through:

- the official installer, or
- Homebrew

infinityNotes checks common paths like:

- `/opt/homebrew/bin/node`
- `/usr/local/bin/node`

### Tauri fails to build

Make sure:

- `cargo` is installed
- your OS-specific Tauri prerequisites are installed
- `npm install` was run in the repo root

### I want to use infinityNotes without AI

That is fully supported.

You can still use:

- projects
- the infinite canvas
- notes
- tasks
- collections
- local persistence

without ever enabling Gemini.

## Contributing

Issues and pull requests are welcome.

If you contribute:

- keep the local-first architecture intact
- prefer app-driven flows over manual setup friction
- verify changes with build and lint checks
- avoid reintroducing required cloud dependencies into the normal app path

## License

This project is licensed under the MIT License.

See [LICENSE](./LICENSE).

