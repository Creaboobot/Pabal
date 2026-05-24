[CmdletBinding()]
param(
  [string]$BaseUrl = "http://127.0.0.1:3002",
  [string]$DomainUrl = "http://pabal.creabooboard.win",
  [switch]$SkipDomain
)

Set-StrictMode -Version Latest

function Invoke-PobalHealthRequest {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Url,

    [Parameter(Mandatory = $true)]
    [int[]]$AllowedStatusCodes,

    [string]$ExpectedText
  )

  $statusCode = $null
  $content = ""

  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 10 -MaximumRedirection 0 -ErrorAction Stop
    $statusCode = [int]$response.StatusCode
    $content = [string]$response.Content
  } catch {
    if ($_.Exception.Response) {
      $statusCode = [int]$_.Exception.Response.StatusCode
    } else {
      throw "Request failed for $Url`: $($_.Exception.Message)"
    }
  }

  if ($AllowedStatusCodes -notcontains $statusCode) {
    throw "Unexpected status $statusCode from $Url. Expected one of: $($AllowedStatusCodes -join ', ')"
  }

  if ($ExpectedText -and $content -notlike "*$ExpectedText*") {
    throw "Response from $Url did not contain expected marker: $ExpectedText"
  }

  Write-Host "OK $statusCode $Url"
}

$trimmedBaseUrl = $BaseUrl.TrimEnd("/")
$trimmedDomainUrl = $DomainUrl.TrimEnd("/")

Invoke-PobalHealthRequest -Url "$trimmedBaseUrl/api/health" -AllowedStatusCodes @(200) -ExpectedText '"service":"pobal"'
Invoke-PobalHealthRequest -Url "$trimmedBaseUrl/api/ready" -AllowedStatusCodes @(200)
Invoke-PobalHealthRequest -Url "$trimmedBaseUrl/sign-in" -AllowedStatusCodes @(200)
Invoke-PobalHealthRequest -Url "$trimmedBaseUrl/today" -AllowedStatusCodes @(200, 302, 303, 307, 308)

if (-not $SkipDomain) {
  Invoke-PobalHealthRequest -Url "$trimmedDomainUrl/api/health" -AllowedStatusCodes @(200) -ExpectedText '"service":"pobal"'
}
