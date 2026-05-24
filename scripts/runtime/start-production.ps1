[CmdletBinding()]
param(
  [string]$EnvFile,
  [string]$HostName = "127.0.0.1",
  [int]$Port = 3002
)

Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot "common.ps1")

$repositoryRoot = Get-PobalRepositoryRoot

if ([string]::IsNullOrWhiteSpace($EnvFile)) {
  $EnvFile = Join-Path $repositoryRoot ".env.production.local"
}

Set-Location -LiteralPath $repositoryRoot
Import-PobalRuntimeEnv -EnvFile $EnvFile -Production -RequireAuthSecret -RequireDatabaseUrl

$buildPath = Join-Path $repositoryRoot ".next"

if (-not (Test-Path -LiteralPath $buildPath)) {
  throw "Production build not found at $buildPath. Run scripts/runtime/prepare-production.ps1 before starting the managed runtime."
}

Write-Host "Starting Pobal production runtime on http://${HostName}:${Port}"
[Environment]::SetEnvironmentVariable("HOSTNAME", $HostName, "Process")
[Environment]::SetEnvironmentVariable("PORT", "$Port", "Process")
Invoke-PobalCommand -ArgumentList @("pnpm", "start")
