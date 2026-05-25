# Single-User Core Regression Pass - Task 12

Status: review-fix applied; latest PR CI must be checked before Task 13.

Date: 2026-05-25

Base commit reviewed: `bb1967750cbcb7e8e48eb94676e02b2dc50d623f`

## Scope

This pass verified the simplified V1 story after tasks 1 through 11:

```text
Capture source memory -> review Suggested updates -> act through Tasks, Meetings, and Relationship attention
```

The pass used the deterministic V1 review demo workspace and focused on
mobile-first review routes, seeded deep links, provider/configuration boundaries,
data/export/archive coverage, and production-runtime health. It did not add
feature scope, billing, multi-user behavior, LinkedIn automation, reminder
delivery, notifications, background jobs, semantic search, or automatic AI
mutation.

## Validation

- `corepack pnpm install --frozen-lockfile` passed.
- `corepack pnpm prisma:generate` passed.
- `corepack pnpm prisma:deploy` passed against disposable PostgreSQL database
  `pabal_task12_regression_0525`.
- `SEED_DEMO_DATA=true corepack pnpm prisma:seed` passed on a fresh disposable
  database.
- `corepack pnpm check` passed with `DATABASE_URL` set: Prisma generate,
  Prisma validate, lint, typecheck, 382 unit/integration tests, and production
  build.
- After the full integration suite reset the shared database, the browser smoke
  path was rerun against a fresh disposable database
  `pabal_task12_e2e_retry_0525` with migrations and deterministic demo seed
  reapplied.
- `corepack pnpm test:e2e` passed with 30 mobile Playwright tests: unauthenticated
  redirects, health endpoint, development-auth sign-in, review-critical routes,
  and seeded deep links.
- A local production-runtime smoke was run from the fresh build with
  `next start` on `127.0.0.1:3122`: `/api/health` returned 200, `/api/ready`
  returned 200, `/sign-in` returned 200, and `/today` returned 307 for the
  unauthenticated production route.
- After adding this report, the doc guard passed with 6 tests, the full
  unit/integration command passed with 382 tests, and production build passed.
- `git diff --check` passed.
- Review feedback on the first PR handoff found GitHub Actions red at the
  Playwright smoke gate while Docker and Docker Compose checks were skipped.
  The narrow follow-up keeps CI production-build validation, starts the
  development-auth smoke server explicitly with `pnpm exec next dev`, and runs
  Playwright with `PLAYWRIGHT_SKIP_WEB_SERVER=true` so it no longer calls the
  failing Corepack-backed web-server command. The latest PR head must show the
  full CI job, including Docker and Compose steps, passing before Task 13 starts.

## Findings

- No runtime 500s or application-error pages were observed in the passed
  Playwright route smoke.
- Today still exposes Tasks, Meetings, Relationship attention, Suggested
  updates, and unified action attention.
- Capture keeps Meeting, pasted meeting note, general note, and voice note paths
  visible without adding automatic ingestion or provider calls.
- Suggested updates remain review-only. Approval status and explicit
  Task/Meeting conversion stay separate.
- Voice note review surfaces transcript status, raw-audio retention, provider
  readiness, and the transcript-to-Suggested-update boundary.
- Search remains structured keyword search only; no semantic ranking,
  pgvector/embedding workflow, AI search, or external lookup is part of this
  pass.
- Governance, privacy exports, and archive controls remain tenant-scoped and
  covered by integration plus route-smoke evidence.
- Manual LinkedIn context remains user-provided only. No scraping, browser
  automation, headless navigation, background monitoring, or automated LinkedIn
  activity was added or exercised.
- Development auth remains test/local only. The production smoke used a fake
  local runtime secret and did not depend on real credentials.

## Known Limits

- This pass used seeded demo data and mock voice/transcript providers for browser
  smoke. It did not perform a live mobile microphone recording or a fresh real
  OpenAI transcription/structuring run; those were covered by tasks 7 and 8.
- The production-like smoke validated local `next start` health/readiness and
  protected-route behavior, not the external domain or NSSM service mutation.
- The first Playwright attempt after `corepack pnpm check` failed because the
  integration suite had reset the shared database and the failed setup created a
  non-demo default tenant for `demo@pobal.local`. The deterministic seed correctly
  refused to claim that conflicting tenant. Rerunning against a fresh disposable
  database fixed the test environment and produced a clean pass.
- A later Playwright attempt lost its local database connection because the
  task-local PostgreSQL helper was fast-shutdown during setup. Restarting that
  same disposable PostgreSQL instance and rerunning against
  `pabal_task12_e2e_retry_0525` produced the clean 30-test pass recorded above.

## Recommendation

No blocking core workflow regression was found. Task 12 is ready for review with
the evidence above once the latest PR CI is green. Continue to Task 13 only
after review confirms this pass.
