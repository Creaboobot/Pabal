[CmdletBinding()]
param(
  [string]$EnvFile,
  [switch]$SkipInstall
)

Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot "common.ps1")

$repositoryRoot = Get-PobalRepositoryRoot

if ([string]::IsNullOrWhiteSpace($EnvFile)) {
  $EnvFile = Join-Path $repositoryRoot ".env.production.local"
}

Set-Location -LiteralPath $repositoryRoot
Import-PobalRuntimeEnv -EnvFile $EnvFile -Production -RequireAuthSecret -RequireDatabaseUrl

if (-not $SkipInstall) {
  Invoke-PobalCommand -ArgumentList @("pnpm", "install", "--frozen-lockfile", "--prod=false")
}

Invoke-PobalCommand -ArgumentList @("pnpm", "prisma:generate")
Invoke-PobalCommand -ArgumentList @("pnpm", "prisma:deploy")
Invoke-PobalCommand -ArgumentList @("pnpm", "build")

Write-Host "Pobal production runtime is prepared. Start it with scripts/runtime/start-production.ps1."
