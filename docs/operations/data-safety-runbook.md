# Data Safety Runbook

This runbook covers the current single-user local-hosted data safety path:
PostgreSQL backup, disposable restore rehearsal, JSON export checks,
archive/restore checks, and retention visibility.

It is for the current local-hosted test phase. It is not a legal deletion,
GDPR/DSAR, permanent purge, automated retention, or multi-user admin workflow.

## Guardrails

- Do not commit `.env.local`, `.env.production.local`, backup files, restore
  files, or exported JSON.
- Do not paste connection strings, passwords, provider keys, cookies, or session
  tokens into GitHub, Notion, docs, screenshots, or logs.
- Do not restore into the active production database. Always use a disposable
  restore database.
- Do not run destructive SQL against the source database.
- Keep backup files outside the repository, for example
  `C:\Users\<user>\PabalBackups`.
- Treat JSON exports as sensitive relationship memory. They may include note
  bodies, Teams/Copilot pasted text, manually provided LinkedIn context, voice
  transcripts, and Suggested update patches.
- Archive is reversible soft deletion, not permanent deletion.

## Prerequisites

Install PostgreSQL client tools or use a local PostgreSQL tool directory that
contains:

- `pg_dump.exe`
- `pg_restore.exe`
- `psql.exe`

The script can find these tools on `PATH`, or you can pass `-PostgresBin` with
the PostgreSQL `bin` directory.

Confirm tools are available without touching any database:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/backup-postgres.ps1 -CheckToolsOnly -PostgresBin C:\path\to\pgsql\bin
```

## Backup Command

Run the backup from the repository root. The script reads `DATABASE_URL` from
the process environment, from `-DatabaseUrl`, or from `-EnvFile`.

Production-local host example:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/backup-postgres.ps1 -EnvFile .\.env.production.local -BackupDirectory C:\Users\<user>\PabalBackups
```

Disposable local example:

```powershell
$env:DATABASE_URL = "postgresql://postgres@127.0.0.1:55443/pabal_task13_source?schema=public"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/backup-postgres.ps1 -BackupDirectory C:\Users\<user>\PabalBackups -PostgresBin C:\path\to\pgsql\bin
```

Expected result:

- a non-empty `pabal-postgres-backup-YYYYMMDD-HHMMSS.dump` file in the backup
  directory;
- output showing only the backup path and byte count;
- no printed connection string or secret.

## Restore Rehearsal

Create a disposable PostgreSQL database first. It must not be the source
database. Then pass `-RehearseRestore` and set the target with
`PABAL_RESTORE_DATABASE_URL` or `-RestoreDatabaseUrl`.

```powershell
$env:DATABASE_URL = "postgresql://postgres@127.0.0.1:55443/pabal_task13_source?schema=public"
$env:PABAL_RESTORE_DATABASE_URL = "postgresql://postgres@127.0.0.1:55443/pabal_task13_restore?schema=public"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/backup-postgres.ps1 -BackupDirectory C:\Users\<user>\PabalBackups -PostgresBin C:\path\to\pgsql\bin -RehearseRestore -ResetRestoreSchema
```

Expected result:

- backup creation succeeds;
- restore completes against the disposable target;
- the script prints a restored public table count;
- the target can run Prisma validation or a read-only smoke query afterwards.

`-ResetRestoreSchema` drops and recreates only the target database `public`
schema before restore. Use it only with a confirmed disposable restore target.

## JSON Export Checks

Use the app UI or the existing integration tests to verify JSON export shape.

Manual UI path:

1. Sign in as the single-user owner/admin.
2. Open `/settings/privacy`.
3. Run personal export and workspace export.
4. Confirm each response downloads JSON with export metadata, counts, sections,
   omissions, and tenant/requester metadata.
5. Confirm the download is stored outside the repository and deleted or moved
   to the approved backup location after review.

Expected boundaries:

- exports are scoped to the active workspace;
- workspace export requires owner/admin access;
- raw audio files, `VoiceNote.audioStorageKey`, Auth.js tokens, provider
  payloads, raw audit metadata, secrets, environment values, and payment/card
  data are excluded;
- export-request audit logs contain safe metadata only and not exported content.

Automated coverage:

```powershell
corepack pnpm test -- tests/integration/data-export.test.ts
```

## Archive And Restore Checks

Manual UI path:

1. Sign in as the single-user owner/admin.
2. Open `/settings/archive`.
3. Filter by at least `notes`, `tasks`, `people`, and `voiceNotes` when seeded
   demo data is present.
4. Restore one straightforward archived record from a disposable or demo
   dataset.
5. Confirm the restored record leaves the archive list and returns to its
   active route.
6. Confirm governance/audit metadata does not include note bodies, transcripts,
   proposal patches, provider payloads, connection strings, or secrets.

Automated coverage:

```powershell
corepack pnpm test -- tests/integration/archive-management.test.ts
```

## Retention Visibility

Current V1 retention behavior is intentionally limited:

- raw voice audio is not retained by default;
- VoiceNote retention fields are read-only in `/settings/archive`;
- transcripts may remain and may be included in personal or workspace exports
  when in scope;
- no automated retention job, purge job, raw-audio cleanup job, account
  deletion, tenant deletion, or audit-log deletion/editing exists.

Record these limitations in release notes and in the task handoff whenever a
backup/export/archive pass is run.

## Current Retention Assumption

Until the product owner confirms a backup target and retention duration, the
operational assumption is:

- backups are manually generated before production runtime updates and before
  any risky database maintenance;
- backups are stored outside the repository on a user-controlled local path;
- keep the most recent seven daily backups for the local-hosted test phase;
- older backups are deleted manually only after confirming a newer backup has
  restored successfully into a disposable database.

This is an operating assumption, not a product retention policy.
