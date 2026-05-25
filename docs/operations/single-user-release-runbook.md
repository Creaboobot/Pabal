# Single-User Release Runbook

This runbook is for updating, restarting, validating, troubleshooting, and
rolling back the single-user Pabal deployment served at
`http://pabal.creabooboard.win`.

The current host runs the production Next.js server on `127.0.0.1:3002` and
uses NSSM service `PobalProduction` as the process supervisor. Cloudflared
routing is managed outside this repository. Do not change the Cloudflared token,
service, or route while following this runbook.

## Guardrails

- Do not paste secret values into terminals, docs, GitHub, or Notion.
- Do not commit `.env.production.local`.
- Do not rotate `AUTH_SECRET` during a normal restart. Keep one stable value so
  existing sessions remain valid.
- Do not run `next dev` for the domain runtime.
- Do not run another local app on port `3002` while the domain points there.
- Do not use data-destructive database commands for rollback. A code rollback
  does not automatically roll back migrations.

## Preflight

Open a fresh PowerShell shell on the host and move to the repository root:

```powershell
Set-Location -LiteralPath C:\path\to\Pabal
git status --short
```

Expected result: no output from `git status --short`. If files are modified,
stop and decide whether they are intentional before pulling or restarting.

Confirm the ignored production env file exists without printing its contents:

```powershell
Test-Path -LiteralPath .\.env.production.local
```

Expected result: `True`.

The env file must provide at least:

- `APP_URL=http://pabal.creabooboard.win`;
- `DATABASE_URL` for the local PostgreSQL database;
- one stable `AUTH_SECRET`;
- `ENABLE_DEV_AUTH=false`;
- production-safe provider settings.

Check only whether required keys are present, not their values:

```powershell
$envLines = Get-Content -LiteralPath .\.env.production.local
foreach ($name in @("APP_URL", "DATABASE_URL", "AUTH_SECRET", "ENABLE_DEV_AUTH")) {
  if ($envLines -match "^$name=") {
    Write-Host "Present: $name"
  } else {
    Write-Host "Missing: $name"
  }
}
```

Expected result: every required key is reported as `Present`.

## Update Latest Main

Fetch and fast-forward the local `main` branch:

```powershell
git fetch origin
git switch main
git pull --ff-only origin main
git status --short
```

Expected result: `main` fast-forwards or is already up to date, and
`git status --short` is empty.

If the pull cannot fast-forward, stop and resolve the branch state in a separate
change. Do not merge locally on the production host.

## Prepare Production Assets

Run the managed production prepare script:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/prepare-production.ps1 -EnvFile .\.env.production.local
```

The script runs:

```powershell
corepack pnpm install --frozen-lockfile --prod=false
corepack pnpm prisma:generate
corepack pnpm prisma:deploy
corepack pnpm build
```

Expected result: the command ends with
`Pobal production runtime is prepared`.

If `prisma:deploy` fails, do not start the new build. Capture the exact command
failure and leave the current service running if possible.

## Backup Before Risky Changes

Before production runtime updates, migration-bearing changes, or database
maintenance, follow
[`docs/operations/data-safety-runbook.md`](data-safety-runbook.md). At minimum,
create a PostgreSQL backup outside the repository and rehearse restore against
a disposable database before relying on the backup for rollback.

Do not store backup files or JSON exports in the repository, GitHub, or Notion.
Do not restore into the active production database during a rehearsal.

## Restart NSSM Service

Restart the managed service:

```powershell
nssm status PobalProduction
nssm restart PobalProduction
nssm status PobalProduction
```

Expected result after restart: `SERVICE_RUNNING`.

If NSSM is not installed or the service is missing, install or update it from an
elevated PowerShell shell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/install-nssm-service.ps1 -NssmPath C:\tools\nssm\nssm.exe -EnvFile .\.env.production.local -HostName 127.0.0.1 -Port 3002
nssm start PobalProduction
```

Use the full path to `nssm.exe` if it is not on `PATH`.

## Manual Foreground Start

Use a foreground process only for smoke testing or when NSSM is unavailable:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/start-production.ps1 -EnvFile .\.env.production.local -HostName 127.0.0.1 -Port 3002
```

Expected result: the process starts with `corepack pnpm start`. Keep the shell
open while testing. Stop it with `Ctrl+C` before handing the port back to NSSM.

## Validate Runtime Health

Run the health checker after every start or restart:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/check-production-health.ps1 -BaseUrl http://127.0.0.1:3002 -DomainUrl http://pabal.creabooboard.win
```

Expected result: `OK` lines for:

- `http://127.0.0.1:3002/api/health`;
- `http://127.0.0.1:3002/api/ready`;
- `http://127.0.0.1:3002/sign-in`;
- `http://127.0.0.1:3002/today`;
- `http://pabal.creabooboard.win/api/health`.

Use a browser to open:

```text
http://pabal.creabooboard.win/sign-in
http://pabal.creabooboard.win/today
```

Expected result: `/sign-in` renders, and `/today` either renders for an
authenticated user or redirects to sign-in without a 500.

## Logs

NSSM writes stdout and stderr to:

```text
%LOCALAPPDATA%\Pobal\logs\pobal-production.out.log
%LOCALAPPDATA%\Pobal\logs\pobal-production.err.log
```

Inspect recent output without dumping old logs:

```powershell
Get-Content -LiteralPath "$env:LOCALAPPDATA\Pobal\logs\pobal-production.out.log" -Tail 80
Get-Content -LiteralPath "$env:LOCALAPPDATA\Pobal\logs\pobal-production.err.log" -Tail 80
```

Logs must not contain `AUTH_SECRET`, `DATABASE_URL`, provider payloads, raw
audio, or raw AI output.

## Port And Wrong-App Checks

If the domain shows another app, a stale dev server, or the health check returns
unexpected content, inspect port `3002`:

```powershell
Get-NetTCPConnection -LocalPort 3002 -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess
Get-Process -Id <OwningProcess> | Select-Object Id, ProcessName, Path
```

Expected result: the owning process belongs to the Pabal production runtime. If
the path or command points to another app or an old `next dev` process, stop
that process only after confirming the PID:

```powershell
Stop-Process -Id <OwningProcess>
nssm start PobalProduction
```

If the PID is unclear, stop and ask for human confirmation rather than killing a
process that may belong to another service.

## Stale Session Recovery

The app has server-side recovery for stale active tenant IDs, but browser
cookies can still hold old session state after local database changes.

Use this order:

1. Confirm `AUTH_SECRET` was not changed during the restart.
2. Sign out and sign in again.
3. If `/today` still loops or errors, clear site data for
   `pabal.creabooboard.win`, then sign in again.
4. If the problem persists, inspect recent logs and verify the active database
   contains the expected user, tenant, and active membership.

Do not fix stale sessions by rotating `AUTH_SECRET` unless the goal is to
invalidate every session intentionally.

## Rollback Code

Use this only when the new code is unhealthy and a previous known-good commit is
compatible with the current database schema.

From a clean working tree:

```powershell
git status --short
git fetch origin
git switch --detach <known-good-sha>
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/prepare-production.ps1 -EnvFile .\.env.production.local
nssm restart PobalProduction
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/check-production-health.ps1 -BaseUrl http://127.0.0.1:3002 -DomainUrl http://pabal.creabooboard.win
```

Expected result: health checks pass on the detached known-good commit.

After the incident is resolved, return the host to `main`:

```powershell
git switch main
git pull --ff-only origin main
```

Rollback does not undo deployed migrations. If a migration is involved, rehearse
restore on a disposable database or create a support task before touching
production data.

## If Validation Fails

Keep the last healthy service running where possible, then capture:

- current commit: `git rev-parse HEAD`;
- service state: `nssm status PobalProduction`;
- recent stderr tail;
- failing health-check URL and status;
- whether local `127.0.0.1:3002` and the domain behave differently;
- whether the env keys are present, without values.

Create a focused support task with that evidence if the failure cannot be
resolved without changing code, secrets, Cloudflared routing, or database state.
