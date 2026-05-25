param(
  [string]$EnvFile = ".\.env.production.local",
  [string]$DatabaseUrl = "",
  [Parameter(Mandatory = $false)]
  [string]$BackupDirectory = "",
  [string]$RestoreDatabaseUrl = "",
  [string]$PostgresBin = "",
  [switch]$RehearseRestore,
  [switch]$ResetRestoreSchema,
  [switch]$CheckToolsOnly
)

$ErrorActionPreference = "Stop"

function Get-EnvFileValue {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Name
  )

  if (-not $EnvFile -or -not (Test-Path -LiteralPath $EnvFile)) {
    return ""
  }

  foreach ($line in Get-Content -LiteralPath $EnvFile) {
    $trimmed = $line.Trim()

    if (-not $trimmed -or $trimmed.StartsWith("#")) {
      continue
    }

    $match = [regex]::Match($trimmed, "^([A-Za-z_][A-Za-z0-9_]*)=(.*)$")

    if (-not $match.Success -or $match.Groups[1].Value -ne $Name) {
      continue
    }

    $value = $match.Groups[2].Value.Trim()

    if (
      ($value.StartsWith('"') -and $value.EndsWith('"')) -or
      ($value.StartsWith("'") -and $value.EndsWith("'"))
    ) {
      $value = $value.Substring(1, $value.Length - 2)
    }

    return $value
  }

  return ""
}

function Get-Setting {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Name,
    [string]$ExplicitValue = ""
  )

  if ($ExplicitValue) {
    return $ExplicitValue
  }

  $environmentValue = [Environment]::GetEnvironmentVariable($Name, "Process")

  if ($environmentValue) {
    return $environmentValue
  }

  return Get-EnvFileValue -Name $Name
}

function Resolve-PostgresTool {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Name
  )

  if ($PostgresBin) {
    $candidate = Join-Path $PostgresBin $Name

    if (Test-Path -LiteralPath $candidate) {
      return (Resolve-Path -LiteralPath $candidate).Path
    }

    throw "PostgreSQL tool '$Name' was not found in '$PostgresBin'."
  }

  $command = Get-Command $Name -ErrorAction SilentlyContinue

  if ($command) {
    return $command.Source
  }

  throw "PostgreSQL tool '$Name' was not found. Install PostgreSQL client tools or pass -PostgresBin."
}

function ConvertFrom-DatabaseUrl {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Url
  )

  $uri = [System.Uri]::new($Url)

  if ($uri.Scheme -ne "postgresql" -and $uri.Scheme -ne "postgres") {
    throw "Only postgres:// or postgresql:// DATABASE_URL values are supported."
  }

  $database = [System.Uri]::UnescapeDataString($uri.AbsolutePath.TrimStart("/"))

  if (-not $database) {
    throw "DATABASE_URL must include a database name."
  }

  $user = ""
  $password = ""

  if ($uri.UserInfo) {
    $parts = $uri.UserInfo -split ":", 2
    $user = [System.Uri]::UnescapeDataString($parts[0])

    if ($parts.Count -gt 1) {
      $password = [System.Uri]::UnescapeDataString($parts[1])
    }
  }

  $queryValues = @{}

  foreach ($part in $uri.Query.TrimStart("?").Split("&")) {
    if (-not $part) {
      continue
    }

    $nameValue = $part -split "=", 2
    $key = [System.Uri]::UnescapeDataString($nameValue[0])
    $value = ""

    if ($nameValue.Count -gt 1) {
      $value = [System.Uri]::UnescapeDataString($nameValue[1])
    }

    $queryValues[$key] = $value
  }

  $port = if ($uri.Port -gt 0) { $uri.Port.ToString() } else { "5432" }

  return [pscustomobject]@{
    Database = $database
    Host = $uri.Host
    Password = $password
    Port = $port
    SslMode = $queryValues["sslmode"]
    User = $user
  }
}

function Invoke-PostgresTool {
  param(
    [Parameter(Mandatory = $true)]
    [string]$ToolPath,
    [Parameter(Mandatory = $true)]
    [string[]]$Arguments,
    [Parameter(Mandatory = $true)]
    [object]$Connection
  )

  $names = @(
    "PGHOST",
    "PGPORT",
    "PGDATABASE",
    "PGUSER",
    "PGPASSWORD",
    "PGSSLMODE",
    "PGCONNECT_TIMEOUT"
  )
  $previous = @{}

  foreach ($name in $names) {
    $previous[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
  }

  try {
    $env:PGHOST = $Connection.Host
    $env:PGPORT = $Connection.Port
    $env:PGDATABASE = $Connection.Database
    $env:PGUSER = $Connection.User
    $env:PGPASSWORD = $Connection.Password
    $env:PGCONNECT_TIMEOUT = "10"

    if ($Connection.SslMode) {
      $env:PGSSLMODE = $Connection.SslMode
    } else {
      Remove-Item Env:\PGSSLMODE -ErrorAction SilentlyContinue
    }

    $output = & $ToolPath @Arguments 2>&1

    if ($LASTEXITCODE -ne 0) {
      if ($output) {
        $output | ForEach-Object { Write-Error $_ }
      }

      throw "$([System.IO.Path]::GetFileName($ToolPath)) failed with exit code $LASTEXITCODE."
    }

    return $output
  } finally {
    foreach ($name in $names) {
      if ($null -eq $previous[$name]) {
        [Environment]::SetEnvironmentVariable($name, $null, "Process")
      } else {
        [Environment]::SetEnvironmentVariable($name, $previous[$name], "Process")
      }
    }
  }
}

function Test-DifferentDatabase {
  param(
    [Parameter(Mandatory = $true)]
    [object]$Source,
    [Parameter(Mandatory = $true)]
    [object]$Target
  )

  $sourceKey = "$($Source.Host):$($Source.Port)/$($Source.Database)"
  $targetKey = "$($Target.Host):$($Target.Port)/$($Target.Database)"

  if ($sourceKey -eq $targetKey) {
    throw "Restore rehearsal target must be a different disposable database."
  }
}

$pgDump = Resolve-PostgresTool -Name "pg_dump.exe"
$pgRestore = Resolve-PostgresTool -Name "pg_restore.exe"
$psql = Resolve-PostgresTool -Name "psql.exe"

if ($CheckToolsOnly) {
  Write-Host "PostgreSQL client tools are available."
  Write-Host "pg_dump: $pgDump"
  Write-Host "pg_restore: $pgRestore"
  Write-Host "psql: $psql"
  exit 0
}

if (-not $BackupDirectory) {
  throw "BackupDirectory is required unless -CheckToolsOnly is used."
}

$sourceUrl = Get-Setting -Name "DATABASE_URL" -ExplicitValue $DatabaseUrl

if (-not $sourceUrl) {
  throw "DATABASE_URL was not provided, was not present in the environment, and was not found in the env file."
}

$sourceConnection = ConvertFrom-DatabaseUrl -Url $sourceUrl
$resolvedBackupDirectory = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BackupDirectory)
New-Item -ItemType Directory -Path $resolvedBackupDirectory -Force | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $resolvedBackupDirectory "pabal-postgres-backup-$timestamp.dump"

Invoke-PostgresTool `
  -ToolPath $pgDump `
  -Arguments @("--format=custom", "--no-owner", "--no-acl", "--file", $backupPath) `
  -Connection $sourceConnection | Out-Null

$backupItem = Get-Item -LiteralPath $backupPath

if ($backupItem.Length -le 0) {
  throw "Backup file was created but is empty."
}

Write-Host "Backup created: $backupPath"
Write-Host "Backup bytes: $($backupItem.Length)"

if (-not $RehearseRestore) {
  Write-Host "Restore rehearsal skipped. Pass -RehearseRestore with PABAL_RESTORE_DATABASE_URL or -RestoreDatabaseUrl to validate recovery."
  exit 0
}

$restoreUrl = Get-Setting -Name "PABAL_RESTORE_DATABASE_URL" -ExplicitValue $RestoreDatabaseUrl

if (-not $restoreUrl) {
  throw "Restore rehearsal requires PABAL_RESTORE_DATABASE_URL or -RestoreDatabaseUrl."
}

$restoreConnection = ConvertFrom-DatabaseUrl -Url $restoreUrl
Test-DifferentDatabase -Source $sourceConnection -Target $restoreConnection

if ($ResetRestoreSchema) {
  Invoke-PostgresTool `
    -ToolPath $psql `
    -Arguments @(
      "-v",
      "ON_ERROR_STOP=1",
      "-q",
      "-c",
      "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO public;"
    ) `
    -Connection $restoreConnection | Out-Null
}

Invoke-PostgresTool `
  -ToolPath $pgRestore `
  -Arguments @("--no-owner", "--no-acl", "--dbname", $restoreConnection.Database, $backupPath) `
  -Connection $restoreConnection | Out-Null

$tableCount = Invoke-PostgresTool `
  -ToolPath $psql `
  -Arguments @(
    "-v",
    "ON_ERROR_STOP=1",
    "-qAt",
    "-c",
    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';"
  ) `
  -Connection $restoreConnection

Write-Host "Restore rehearsal completed against disposable database."
Write-Host "Restored public table count: $($tableCount | Select-Object -First 1)"
