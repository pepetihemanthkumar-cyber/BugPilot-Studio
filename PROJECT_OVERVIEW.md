# BugPilot — Project Overview

**Full-stack error tracking, Git/diff-aware codebase scanning, evidence-backed AI root-cause analysis, staged patch & PR automation, and live service diagnostics.**

Live Deployment: `https://bug-pilot-studio.vercel.app`

---

## 1. Product Summary

BugPilot is a self-hosted / cloud-ready application diagnostics and observability platform built on Next.js and PostgreSQL. It combines runtime error ingestion, Git repository & diff-aware scanning, AI-assisted root-cause analysis with staged patch/PR workflows, synthetic & live monitoring, and an interactive **Pikachu** AI assistant (`420 × 560 px` solid-black draggable panel with idle sitting / tap-to-jump pixel animation, soft voice output/input, continuous upward scroll, screenshot capture via `camera=(self)` / `microphone=(self)`, and in-app page navigation).

### Key Capabilities
- **Error Ingestion & Grouping:** Deduplicates incoming SDK events, redacts secrets before persistence, and groups events by release and issue fingerprint.
- **Git & Diff-Aware Codebase Scanning:** Scans local or connected GitHub repositories and flags findings on recently modified diff lines (`inRecentDiff`) with file, line, severity, and confidence metadata.
- **Evidence-Backed AI Triage & Staged Fixes:** Correlates issue metadata, stack traces, logs, performance spans, session replays, and codebase findings to generate root-cause explanations, fix steps, regression test suggestions, and staged patches.
- **GitHub Pull Request Creation:** Creates `bugpilot/fix-<shortIssueId>-<shortPatchId>` branches and opens PRs from approved (`APPROVED`) patches using the project's connected repository and encrypted token.
- **Monitoring & Diagnostics:** Includes Test Lab, Logs, Performance, API Monitoring, Session Replay, Regression Testing, Alerts, and API Key Health Diagnostics.
- **Free-Tier Defaults:** All features run under the active `free` plan (`500` projects, `10,000,000` monthly events, `365`-day retention, `aiAnalysisEnabled: true`, `priceMonthlyCents: 0`) with no paid feature locks.

---

## 2. Tech Stack & Deployment

| Layer | Implementation |
| --- | --- |
| Framework | Next.js `16.5.0` (`cacheComponents: true`, `partialPrefetching: true`) |
| UI & Styling | React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, Framer Motion `14.14.0`, Lenis `1.3.30`, Lucide React `1.87.0`, `modern-screenshot` |
| Database & ORM | PostgreSQL (`bugpilot` local / Neon in production), Prisma `6.19.3` |
| Validation & Security | Zod `4.6.7`, RBAC (`OWNER`, `ADMIN`, `DEVELOPER`), organization isolation, secret redaction |
| Request Correlation & Headers | `proxy.ts` attaches `x-request-id` on `/api/:path*`; `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(self), geolocation=()` |
| Hosting | Vercel (`https://bug-pilot-studio.vercel.app`) |

---

## 3. Public & Authenticated App Structure

The Next.js production build serves **49 routes** (plus `Proxy (Middleware)`):

- **Public & Auth Flows:**
  - `/` — Landing page
  - `/login` — Sign-in (credentials & Google OAuth)
  - `/register` — Account registration
  - `/invitations/[token]` — Organization invitation acceptance (preserves `?next=` across sign-in/registration)
- **Authenticated Dashboard (`/dashboard/*`, 13 pages):**
  - `/dashboard` — Overview
  - `/dashboard/test-lab` — URL/API probe, GitHub/local repo scan, and code snippet runner
  - `/dashboard/projects` & project detail views — Project configuration, SDK keys, quick-start snippets, GitHub repo connection, and codebase scan results
  - `/dashboard/issues` & issue detail views — Issue triage, AI analysis, staged patches, and PR creation
  - `/dashboard/releases` — Release tracking and issue correlation
  - `/dashboard/logs` — Application log explorer
  - `/dashboard/performance` — Latency and span monitoring
  - `/dashboard/api-monitoring` — Endpoint health checks
  - `/dashboard/session-replay` — Recorded session events
  - `/dashboard/regression-testing` — Live HTTP/HTTPS regression check runner
  - `/dashboard/alerts` — Webhook notification channels and alert delivery history
  - `/dashboard/team` — Organization members, roles, and invitations
  - `/dashboard/settings` — Workspace & key health diagnostics
- **API Surface:** 31 route handlers under `/api/v1/*`.

---

## 4. Core API Endpoints & Security Controls

All `/api/:path*` routes receive an `x-request-id` correlation header via `proxy.ts`, enforce organization isolation and RBAC where applicable, validate payloads with Zod, and redact sensitive tokens from logs and audit metadata.

| Endpoint | Purpose & Security Controls |
| --- | --- |
| `POST /api/v1/ingest/events` | Ingests SDK error events with fingerprint deduplication, secret redaction, and release grouping. |
| `POST /api/v1/projects/[id]/scan` | Runs Git/diff-aware repository scanning and tags modified lines (`inRecentDiff`). |
| `POST /api/v1/issues/[id]/analyze` | Generates evidence-backed AI root-cause analysis with retry/fallback handling. |
| `POST /api/v1/fixes/[id]/create-pull-request` | Enforces `APPROVED` patch status, validates repo file paths (`validateRepoFilePath`), creates branch `bugpilot/fix-<shortIssueId>-<shortPatchId>`, updates patch state to `PR_CREATED`, and records `patch.pr_created` audit logs. |
| `POST /api/v1/api-keys/diagnose` | Authenticated health check (`diagnoseApiKey`) for `sdk`, `llm`, and `github` keys using `maskApiKey`, a 5-second upstream timeout, and `failureLayer` classification (`format`, `database`, `auth`, `quota`, `network`, `upstream`). |
| `POST /api/v1/projects/[id]/keys/[keyId]/rotate` | Requires `OWNER`, `ADMIN`, or `DEVELOPER` role; transactionally revokes the old SDK key, generates a new key, and logs `sdk_key.rotated`. |
| `POST /api/v1/webhooks/github` | Verifies `X-Hub-Signature-256` with HMAC-SHA256 and `crypto.timingSafeEqual`, handles `ping`, `push`, and `pull_request`, correlates `GitHubConnection`, runs `scanGitHubRepository`, persists `Issue`/`ErrorEvent` (`environment: "github-webhook"`), and logs `github.webhook_received`. |
| `POST /api/v1/notification-channels/[id]/test` | Dispatches test webhook payloads signed with `X-BugPilot-Signature` and `X-BugPilot-Timestamp` (`signBugPilotWebhook`), redacts secrets, and records audit events. |
| `POST /api/v1/regression-tests/[id]/run` | Validates HTTP/HTTPS `testCommand` targets, executes live checks, and records `PASSED`/`FAILED`, `durationMs`, and redacted `notes`. |

---

## 5. Environment Variables, Security Hygiene & Key Rotation

Reference `.env.example` for all supported variables:

- **Core & Auth:** `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_SECRET`, `SESSION_COOKIE_NAME`, `SESSION_TTL_DAYS`, `NEXT_PUBLIC_APP_URL`
- **OAuth (Optional):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- **LLM Provider:** `LLM_API_KEY`, `LLM_API_BASE_URL`, `LLM_MODEL`, `LLM_FALLBACK_MODEL`
- **GitHub & Webhooks:** `GITHUB_API_BASE_URL`, `GITHUB_WEBHOOK_SECRET`, `BUGPILOT_WEBHOOK_SIGNING_SECRET`
- **Rate Limiting:** `RATE_LIMIT_*`

### Key Rotation & Secret Hygiene
1. Never commit `.env` or paste raw credentials into client code, logs, or documentation.
2. Rotate any previously exposed `bp_live_` SDK keys immediately via `POST /api/v1/projects/[id]/keys/[keyId]/rotate` (or the project dashboard).
3. Revoke and regenerate any exposed `AQ.` LLM provider keys in your provider console and update `LLM_API_KEY` in `.env` and Vercel Environment Variables.
4. Set `GITHUB_WEBHOOK_SECRET` and `BUGPILOT_WEBHOOK_SIGNING_SECRET` in Vercel Environment Variables before enabling production webhook deliveries.
