# Task 13 Data Safety Evidence

Task 13 validates the current single-user data safety posture for local-hosted
Pabal: database backup, disposable restore rehearsal, JSON export shape,
archive/restore behavior, and retention visibility.

## Scope

- Added `scripts/runtime/backup-postgres.ps1` for PostgreSQL custom-format
  backups and optional disposable restore rehearsal.
- Added `docs/operations/data-safety-runbook.md` for operator steps and
  boundaries.
- Reused existing export and archive implementation instead of widening product
  scope.
- Kept permanent deletion, GDPR/DSAR automation, billing, multi-user admin,
  retention jobs, purge jobs, schema changes, provider changes, and LinkedIn
  automation out of scope.

## Existing Product Boundaries Confirmed

- Personal and workspace exports are JSON downloads from
  `/api/privacy/exports/personal` and `/api/privacy/exports/workspace`.
- Workspace export requires owner/admin access.
- Export request audit logs are written before returning data and contain safe
  metadata only.
- Archive browsing and restore require owner/admin access and active tenant
  context.
- Restore clears `archivedAt` for supported records and writes safe
  type-specific audit logs.
- VoiceNote retention information is read-only; raw audio is not retained by
  default.
- Archive is reversible soft deletion, not permanent deletion.

## Sensitive Boundary

Backup files and JSON exports are sensitive artifacts. They must stay outside
the repository and outside Notion/GitHub. JSON exports may contain relationship
memory such as notes, pasted Teams/Copilot text, manually provided LinkedIn
context, transcripts, and Suggested update patches. The export service excludes
raw audio files, `VoiceNote.audioStorageKey`, Auth.js tokens, raw provider
payloads, raw audit metadata, environment values, secrets, and payment/card
data.

## Rehearsal Evidence

This section records the latest implementation-run validation.

- PostgreSQL client tools: `backup-postgres.ps1 -CheckToolsOnly` found
  `pg_dump.exe`, `pg_restore.exe`, and `psql.exe` in a local PostgreSQL 16 tool
  directory.
- Source database: disposable local PostgreSQL database
  `pabal_task13_source` on `127.0.0.1:55443`.
- Restore target: separate disposable local PostgreSQL database
  `pabal_task13_restore` on `127.0.0.1:55443`.
- Source preparation: `corepack pnpm prisma:generate`, `corepack pnpm
  prisma:deploy`, and `SEED_DEMO_DATA=true corepack pnpm prisma:seed` passed.
- Backup result: `backup-postgres.ps1` created a non-empty custom-format dump
  under the automation tool cache, outside the repository. The dump was
  147,609 bytes and was not committed.
- Restore result: `backup-postgres.ps1 -RehearseRestore -ResetRestoreSchema`
  restored the dump into the disposable target and reported 25 public tables.
- Restore spot-check: the restored target contained 7 Prisma migrations,
  1 tenant, 10 people, 9 notes, 4 voice notes, and 9 audit logs from the
  deterministic demo dataset.
- Export tests: `tests/integration/data-export.test.ts` passed during the
  database-backed test run.
- Archive tests: `tests/integration/archive-management.test.ts` passed during
  the database-backed test run.
- Documentation guard: `corepack pnpm exec vitest run
  tests/unit/v1-review-docs.test.ts` passed with 7 tests.

One earlier package-script test run was red only because the newly added
documentation guard expected a contiguous phrase that wrapped across Markdown
lines. The assertion was corrected and the direct documentation guard passed.

## Current Retention Assumption

The product owner still needs to confirm the real local-hosted backup target and
retention duration. Until then, the runbook assumes manual backups before
production runtime updates or risky database maintenance, stored outside the
repository, with the latest seven daily backups retained during local-hosted
testing after at least one newer backup has restored successfully.

This assumption is operational guidance for the current single-user test phase,
not a legal or product retention policy.
