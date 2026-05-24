Set-StrictMode -Version Latest

function Get-PobalRepositoryRoot {
  $root = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..\..")
  return $root.Path
}

function ConvertFrom-PobalEnvValue {
  param(
    [string]$Value
  )

  if ($null -eq $Value) {
    return ""
  }

  $trimmed = $Value.Trim()

  if ($trimmed.Length -ge 2) {
    $first = $trimmed.Substring(0, 1)
    $last = $trimmed.Substring($trimmed.Length - 1, 1)

    if (($first -eq '"' -and $last -eq '"') -or ($first -eq "'" -and $last -eq "'")) {
      return $trimmed.Substring(1, $trimmed.Length - 2)
    }
  }

  return $trimmed
}

function Import-PobalRuntimeEnv {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)]
    [string]$EnvFile,

    [switch]$Production,
    [switch]$RequireAuthSecret,
    [switch]$RequireDatabaseUrl
  )

  $resolvedEnvFile = Resolve-Path -LiteralPath $EnvFile -ErrorAction SilentlyContinue

  if (-not $resolvedEnvFile) {
    throw "Runtime environment file not found: $EnvFile. Create an ignored .env.production.local with stable AUTH_SECRET and DATABASE_URL."
  }

  foreach ($line in Get-Content -LiteralPath $resolvedEnvFile.Path) {
    $trimmed = $line.Trim()

    if ($trimmed.Length -eq 0 -or $trimmed.StartsWith("#")) {
      continue
    }

    if ($trimmed.StartsWith("export ")) {
      $trimmed = $trimmed.Substring(7).Trim()
    }

    $parts = $trimmed -split "=", 2

    if ($parts.Length -ne 2) {
      continue
    }

    $name = $parts[0].Trim()

    if ($name.Length -eq 0) {
      continue
    }

    if ($Production -and $name -eq "NODE_ENV") {
      continue
    }

    $value = ConvertFrom-PobalEnvValue -Value $parts[1]
    [Environment]::SetEnvironmentVariable($name, $value, "Process")
  }

  if ($Production) {
    [Environment]::SetEnvironmentVariable("NODE_ENV", "production", "Process")
    [Environment]::SetEnvironmentVariable("NEXT_TELEMETRY_DISABLED", "1", "Process")
  }

  if ($RequireAuthSecret -and [string]::IsNullOrWhiteSpace($env:AUTH_SECRET)) {
    throw "AUTH_SECRET is required for the managed production runtime. Set a stable value in the ignored runtime env file; do not generate it per restart."
  }

  if ($RequireDatabaseUrl -and [string]::IsNullOrWhiteSpace($env:DATABASE_URL)) {
    throw "DATABASE_URL is required for the managed production runtime."
  }
}

function Invoke-PobalCommand {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)]
    [string[]]$ArgumentList
  )

  & corepack @ArgumentList

  if ($LASTEXITCODE -ne 0) {
    throw "Command failed: corepack $($ArgumentList -join ' ')"
  }
}
