# Single-User Release Cutover Review - Task 14

Status: release candidate ready for human testing after this PR is reviewed and
merged.

Date: 2026-05-25

Base commit reviewed: `87dc98ca10aef5b57f17631e7e606ddae9dee8b1`

## Scope

This is the final single-user release cutover gate after runtime, AI readiness,
workflow QA, data safety, and release documentation tasks. It does not add
feature scope, product behavior, schema changes, provider changes, billing,
multi-user behavior, LinkedIn automation, reminders, notifications, background
jobs, or AI mutation behavior.

The release candidate keeps the simplified V1 workflow:

```text
Capture source memory -> review Suggested updates -> act through Tasks, Meetings, and Relationship attention
```

## Prior Task Evidence

- Tasks 1 through 13 are marked Done in Notion.
- Latest `main` at the start of this review was
  `87dc98ca10aef5b57f17631e7e606ddae9dee8b1`, the squash merge for PR #53.
- PR #52 recorded the core single-user regression pass and was merged as
  `d41c3e3290e2b9aa952b367f0436417378a6d84c`.
- PR #53 recorded the data safety runbook, backup script, and disposable
  restore rehearsal and was merged as
  `87dc98ca10aef5b57f17631e7e606ddae9dee8b1`.
- GitHub Actions for PR #53 head
  `89a92b61305c652d9458b59f4b569bfeba94609c` completed successfully. The
  Foundation checks job passed install, Prisma generate/validate, migrations,
  seed, lint, typecheck, unit/integration tests, production build, Playwright
  smoke, Docker build, Docker Compose config, and Docker Compose PostgreSQL
  health.

## Cutover Validation

This task-run validation was performed from an isolated automation clone at
`C:\Users\Creaboo_human\Documents\PabalAutomation\runs\task-14-release-cutover-20260525-074118\Pabal`.

- `corepack pnpm install --frozen-lockfile` passed.
- `corepack pnpm prisma:generate` passed.
- `corepack pnpm prisma:validate` passed with disposable local-format
  `DATABASE_URL`.
- `corepack pnpm lint` passed.
- `corepack pnpm typecheck` passed.
- `corepack pnpm exec vitest run tests/unit/v1-review-docs.test.ts` passed with
  8 tests.
- `corepack pnpm test` passed with 231 tests and 153 DB-backed integration
  tests skipped in this shell because no local PostgreSQL/Docker/psql is
  available.
- `corepack pnpm build` passed with the existing jose Edge Runtime warnings.
- Latest-main production-start smoke passed on alternate local port `3134`:
  `/api/health` returned 200, `/api/ready` returned 200, `/sign-in` returned
  200, and `/today` returned 307. The smoke process was stopped after
  validation.
- `git diff --check` passed.

## Runtime Health

The managed runtime health checker passed without mutating the host service:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\runtime\check-production-health.ps1 -BaseUrl http://127.0.0.1:3002 -DomainUrl http://pabal.creabooboard.win
```

Observed result:

- `http://127.0.0.1:3002/api/health` returned 200 with service marker
  `pobal`.
- `http://127.0.0.1:3002/api/ready` returned 200 with runtime env,
  `DATABASE_URL`, and `AUTH_SECRET` shape checks passing.
- `http://127.0.0.1:3002/sign-in` returned 200.
- `http://127.0.0.1:3002/today` returned 307.
- `http://pabal.creabooboard.win/api/health` returned 200 with service marker
  `pobal`.

The active listener on port 3002 was a Node `next start` process from a managed
runtime working tree outside the isolated automation clone. This review did not
restart or mutate that service. Before the next human test cycle, update the
host to the reviewed latest `main` using
[`../operations/single-user-release-runbook.md`](../operations/single-user-release-runbook.md).

## Release Decision

Recommendation: go with operational deferrals.

Pabal is ready to become the next single-user human testing release candidate
after this Task 14 PR is reviewed, merged, and the managed host is updated to
latest `main` through the release runbook.

## Known Deferrals

- Do not tag or advertise the release candidate until this PR has passed review
  and merged. The execution agent does not bypass the review gate by creating a
  release tag directly.
- The active domain runtime was healthy, but this task did not restart it onto
  the isolated clone's head. Use the release runbook to update latest `main`,
  prepare production assets, create a backup, restart `PobalProduction`, and
  rerun health checks.
- This task did not rerun live mobile microphone capture or a fresh real OpenAI
  transcription/structuring pass. Tasks 7 and 8 covered real-provider readiness
  and calibration separately.
- This shell has no local Docker, PostgreSQL client, or PostgreSQL server on
  PATH, so DB-backed test/e2e/Docker checks were not rerun locally in Task 14.
  PR #53 GitHub CI and prior task evidence covered those gates.
- The product owner still needs to confirm the real local-hosted backup target
  and retention duration. Until then, the data safety runbook's seven-daily
  backup assumption remains an operating assumption, not a product retention
  policy.

## Boundary Confirmation

- Suggested updates remain review-only; conversion to Task or Meeting remains
  explicit and user-confirmed.
- AI output does not apply target-record mutations automatically.
- SourceReference and audit logging expectations remain documented by Tasks 9,
  12, and 13.
- Tenant/RBAC boundaries, provider abstraction, and Azure migration readiness
  remain intact.
- LinkedIn remains manual user-provided context only. No scraping, headless
  navigation, browser automation, background monitoring, or automated LinkedIn
  activity was added or exercised.
- Billing, Microsoft Graph, permanent deletion, retention jobs, notifications,
  reminders, background jobs, semantic search, and automated outreach remain
  explicit V1 deferrals.

## Next Human Testing Cycle

1. Review and merge this Task 14 PR.
2. From the managed production host, follow
   [`../operations/single-user-release-runbook.md`](../operations/single-user-release-runbook.md):
   fetch latest `main`, create a backup, prepare production assets, restart the
   managed runtime, and run the health checker.
3. Tag the reviewed and deployed commit as the release candidate only after the
   managed host is confirmed healthy on that commit.
4. Run the V1 walkthrough in
   [`v1-review-walkthrough.md`](v1-review-walkthrough.md) on mobile viewport
   first, then desktop sanity check.
