# BugPilot Studio

Full-stack error intelligence, live API/URL testing, codebase scanning, and AI root-cause triage built with Next.js 16, Prisma, and PostgreSQL.

## Core Capabilities

- **Test Lab (`/dashboard/test-lab`)**: Probe any `http://` or `https://` endpoint (`GET`/`POST`/`PUT`/`PATCH`/`DELETE`/`HEAD`), view formatted JSON/HTML output, inspect headers/latency, scan public GitHub repos or local codebases, and analyze raw code snippets.
- **Observability & Monitoring**: Track grouped `Issues`, secret-redacted `Logs`, P95 `Performance` spans, `API Monitoring` health checks, `Session Replay` timelines, `Releases`, and live HTTP `Regression Testing`.
- **AI Triage & GitHub PRs**: Run evidence-backed AI Root Cause Analysis, stage & approve `CodePatch` proposals, and open `bugpilot/fix-*` Pull Requests.
- **Signed Webhooks & Alerts**: Verify inbound GitHub `X-Hub-Signature-256` webhooks (`/api/v1/webhooks/github`) and sign outbound Slack/Discord/Webhook alerts (`X-BugPilot-Signature`).
- **API Key Health & Lifecycle**: Diagnose `sdk`, `llm`, and `github` keys (`/api/v1/api-keys/diagnose`) and rotate SDK keys (`/api/v1/projects/[id]/keys/[keyId]/rotate`).
- **Pikachu AI Assistant**: Draggable `420 × 560 px` in-dashboard assistant with voice input/output, file/photo/camera/page-screenshot analysis, and one-click navigation.

## Local Setup

1. Install dependencies and configure `.env` from `.env.example`:
   ```bash
   npm install
   cp .env.example .env
   ```
2. Start PostgreSQL (e.g. via `docker compose up -d`), push the schema, and seed the Free tier:
   ```bash
   npx prisma db push
   npx prisma db seed
   ```
3. Run locally:
   ```bash
   npm run dev
   ```

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (Neon / local Postgres) |
| `AUTH_SECRET` | 32+ byte secret for session token HMAC hashing |
| `ENCRYPTION_SECRET` | 32-byte secret for encrypting GitHub & webhook URLs |
| `SESSION_COOKIE_NAME` | Session cookie name (`bugpilot_session`) |
| `SESSION_TTL_DAYS` | Session lifetime in days (`7`) |
| `NEXT_PUBLIC_APP_URL` | Public app URL (`http://localhost:3000` or Vercel URL) |
| `LLM_API_KEY` / `LLM_API_BASE_URL` / `LLM_MODEL` | Optional OpenAI-compatible or Gemini API configuration |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Google OAuth 2.0 credentials |
| `GITHUB_API_BASE_URL` | GitHub REST API base (`https://api.github.com`) |
| `GITHUB_WEBHOOK_SECRET` | HMAC-SHA256 secret for `/api/v1/webhooks/github` |
| `BUGPILOT_WEBHOOK_SIGNING_SECRET` | HMAC-SHA256 secret for `X-BugPilot-Signature` |

## Key Rotation

- **SDK Keys (`bp_live_...`)**: Rotate any key from **Projects → SDK Keys** or via `POST /api/v1/projects/[id]/keys/[keyId]/rotate` (atomically revokes the old key, issues a replacement, and records an `sdk_key.rotated` audit log).
- **External Keys (`LLM_API_KEY`, GitHub PATs, Webhook Secrets)**: Rotate exposed credentials in your provider console, update `.env` and Vercel Environment Variables, and verify via **API Key Health Check** (`/api/v1/api-keys/diagnose`).

## Documentation & Architecture

- See [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) for the complete architecture, 49-route structure, API security controls (`x-request-id` correlation, HMAC webhook verification, `bugpilot/fix-<shortIssueId>-<shortPatchId>` PR automation), and Free-tier defaults (`500` projects, `10,000,000` monthly events, `365`-day retention, AI triage enabled).
