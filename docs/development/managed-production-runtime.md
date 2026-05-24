# Managed Production Runtime

This guide is for the single-user Windows host that serves Pobal at
`http://pabal.creabooboard.win`. It replaces a manually run `next dev` process
with a production build and a managed `next start` runtime on local port `3002`.

Use this document as the script and service reference. For the operator sequence
covering latest-main updates, restart validation, stale-session recovery, and
rollback, follow `docs/operations/single-user-release-runbook.md`.

The Cloudflared tunnel is managed outside this repository. Do not change the
Cloudflared token, service, or routing unless runtime verification proves the
domain no longer points at the local Pobal port.

## Runtime Env

Create an ignored production env file:

```powershell
Copy-Item .env.example .env.production.local
```

Edit `.env.production.local` before preparing or starting the runtime:

- set `APP_URL=http://pabal.creabooboard.win`;
- set `DATABASE_URL` for the local PostgreSQL database;
- set `AUTH_SECRET` to one stable random value and keep it unchanged across
  restarts;
- set `ENABLE_DEV_AUTH=false`;
- do not use mock providers in production;
- do not commit `.env.production.local` or any secret values.

The runtime scripts ignore any `NODE_ENV` value from the env file and set
`NODE_ENV=production` for the process. This prevents an old local
`NODE_ENV=development` value from leaking into `next build` or `next start`.

## Prepare A Production Build

Run this whenever dependencies, migrations, or application code change:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/prepare-production.ps1 -EnvFile .\.env.production.local
```

The prepare step runs:

```powershell
corepack pnpm install --frozen-lockfile --prod=false
corepack pnpm prisma:generate
corepack pnpm prisma:deploy
corepack pnpm build
```

The explicit `--prod=false` flag keeps build-time dependencies available on a
clean host even though the script runs with `NODE_ENV=production`. The prepare
step fails if `AUTH_SECRET` or `DATABASE_URL` is missing. It does not generate
or rotate `AUTH_SECRET`.

## Start Manually

For a foreground smoke test:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/start-production.ps1 -EnvFile .\.env.production.local -HostName 127.0.0.1 -Port 3002
```

The script sets `HOSTNAME=127.0.0.1` and `PORT=3002`, then starts:

```powershell
corepack pnpm start
```

This is a production runtime. It does not use `next dev`.

## Install NSSM Service

Use NSSM as the preferred Windows supervisor. Install NSSM separately, then run
the installer from an elevated PowerShell session:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/install-nssm-service.ps1 -NssmPath C:\tools\nssm\nssm.exe -EnvFile .\.env.production.local -HostName 127.0.0.1 -Port 3002
```

The script configures the `PobalProduction` service to run
`scripts/runtime/start-production.ps1` with `corepack pnpm start`. It does not
start the service automatically.

Start, restart, and stop the service explicitly:

```powershell
nssm start PobalProduction
nssm restart PobalProduction
nssm stop PobalProduction
```

NSSM is configured for automatic startup and process-exit restart:

- service start type: `SERVICE_AUTO_START`;
- exit action: `Restart`;
- app host: `127.0.0.1`;
- app port: `3002`.

## Logs

The NSSM installer writes process output to:

```text
%LOCALAPPDATA%\Pobal\logs\pobal-production.out.log
%LOCALAPPDATA%\Pobal\logs\pobal-production.err.log
```

The installer enables NSSM log rotation at 10 MB. Manual foreground starts write
to the current terminal.

## Health And Domain Checks

After starting or restarting the runtime, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/runtime/check-production-health.ps1 -BaseUrl http://127.0.0.1:3002 -DomainUrl http://pabal.creabooboard.win
```

The checker verifies:

- `http://127.0.0.1:3002/api/health`;
- `http://127.0.0.1:3002/api/ready`;
- `http://127.0.0.1:3002/sign-in`;
- `http://127.0.0.1:3002/today`;
- `http://pabal.creabooboard.win/api/health`.

Use `-SkipDomain` only when validating the local process without the tunnel.

## Port Conflicts

The local domain currently expects Pobal on `127.0.0.1:3002`. If that port is
occupied by an old development process, stop the old process before starting the
production runtime:

```powershell
Get-NetTCPConnection -LocalPort 3002 -State Listen | Select-Object LocalAddress,LocalPort,OwningProcess
Get-Process -Id <OwningProcess>
```

Do not run another local application on port `3002` while Cloudflared routes
`pabal.creabooboard.win` to that port.
