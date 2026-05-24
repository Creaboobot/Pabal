[CmdletBinding()]
param(
  [string]$NssmPath = "nssm.exe",
  [string]$ServiceName = "PobalProduction",
  [string]$EnvFile,
  [string]$HostName = "127.0.0.1",
  [int]$Port = 3002,
  [string]$LogDirectory
)

Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot "common.ps1")

function Assert-Administrator {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)

  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Run this script from an elevated PowerShell session so it can install or update the Windows service."
  }
}

function Resolve-NssmExecutable {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Path
  )

  $command = Get-Command $Path -ErrorAction SilentlyContinue

  if ($command) {
    return $command.Source
  }

  $resolved = Resolve-Path -LiteralPath $Path -ErrorAction SilentlyContinue

  if ($resolved) {
    return $resolved.Path
  }

  throw "NSSM executable not found. Install NSSM or pass -NssmPath with the full path to nssm.exe."
}

function Invoke-Nssm {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Executable,

    [Parameter(Mandatory = $true)]
    [string[]]$Arguments
  )

  & $Executable @Arguments

  if ($LASTEXITCODE -ne 0) {
    throw "NSSM command failed: $Executable $($Arguments -join ' ')"
  }
}

Assert-Administrator

$repositoryRoot = Get-PobalRepositoryRoot

if ([string]::IsNullOrWhiteSpace($EnvFile)) {
  $EnvFile = Join-Path $repositoryRoot ".env.production.local"
}

if ([string]::IsNullOrWhiteSpace($LogDirectory)) {
  $LogDirectory = Join-Path $env:LOCALAPPDATA "Pobal\logs"
}

$resolvedEnvFile = Resolve-Path -LiteralPath $EnvFile -ErrorAction SilentlyContinue

if (-not $resolvedEnvFile) {
  throw "Runtime environment file not found: $EnvFile"
}

$nssm = Resolve-NssmExecutable -Path $NssmPath
$startScript = Join-Path $PSScriptRoot "start-production.ps1"
$powershell = (Get-Command powershell.exe -ErrorAction Stop).Source

New-Item -ItemType Directory -Force -Path $LogDirectory | Out-Null

$existingService = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue

if (-not $existingService) {
  Invoke-Nssm -Executable $nssm -Arguments @("install", $ServiceName, $powershell)
}

$appParameters = "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`" -EnvFile `"$($resolvedEnvFile.Path)`" -HostName $HostName -Port $Port"

Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppDirectory", $repositoryRoot)
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "Application", $powershell)
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppParameters", $appParameters)
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppStdout", (Join-Path $LogDirectory "pobal-production.out.log"))
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppStderr", (Join-Path $LogDirectory "pobal-production.err.log"))
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppRotateFiles", "1")
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppRotateOnline", "1")
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppRotateBytes", "10485760")
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "AppExit", "Default", "Restart")
Invoke-Nssm -Executable $nssm -Arguments @("set", $ServiceName, "Start", "SERVICE_AUTO_START")

Write-Host "Configured NSSM service $ServiceName for Pobal production runtime."
Write-Host "Start with: $nssm start $ServiceName"
Write-Host "Restart with: $nssm restart $ServiceName"
Write-Host "Logs: $LogDirectory"
