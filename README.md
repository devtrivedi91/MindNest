# AI Learning Companion

Personal knowledge-management and study application that captures ChatGPT conversations (via a Chrome Manifest V3 extension or manual Markdown/text import) and organizes selected explanations into structured, searchable study notes backed by PostgreSQL. AI note generation supports local Ollama, OpenAI-compatible APIs, and Google Gemini.

## Workspace layout

- `shared/` — Shared Zod schemas and TypeScript DTOs (`@alc/shared`)
- `backend/` — Express + TypeScript + PostgreSQL API + structured AI note generation (`@alc/backend`)
- `frontend/` — React + TypeScript dark dashboard and learning library (`@alc/frontend`)
- `extension/` — Chrome Manifest V3 extension for ChatGPT capture (`@alc/extension`)

## Prerequisites

- Node.js 22+ and npm
- PostgreSQL 14+

## Setup & local run

1. **Create database and configure environment:**

   ```bash
   createdb stud_helper
   cp backend/.env.example backend/.env
   # Edit backend/.env with your PostgreSQL DATABASE_URL, JWT_SIGNING_SECRET, and chosen AI provider key
   ```

   To use Gemini, set `AI_PROVIDER=gemini`, add a newly created `GEMINI_API_KEY`, and optionally set `GEMINI_MODEL` (defaults to `gemini-3.5-flash-lite`). Keep API keys in `backend/.env`; do not put them in frontend code. Free-tier availability and quotas are controlled by Google AI Studio.

2. **Install dependencies, build shared package, and apply PostgreSQL migrations:**

   ```bash
   npm install
   npm run build:shared
   npm --workspace=@alc/backend run migrate
   ```

3. **Start the backend API (`http://localhost:5000`) and frontend (`http://localhost:5173`):**

   ```bash
   npm run dev:backend
   npm run dev:frontend
   ```

4. **Build and load the Chrome Extension:**

   ```bash
   npm run build:extension
   ```

   Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `extension/dist`.

## Verification

```bash
npm run build
npm run test:backend
```
