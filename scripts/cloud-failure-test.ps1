param([ValidateRange(1,15)][int]$Minutes = 8)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$params = (Get-Content (Join-Path $root 'logicapps.parameters.local.json') -Raw | ConvertFrom-Json).parameters
$url = 'https://relay-autoops-eraza04-20261210.azurewebsites.net'
$headers = @{ 'X-Simulate-Secret' = $params.simulateFailureSecret.value }

function Send-Control($path, $payload) {
  Invoke-RestMethod -Method Post -Uri "$url/admin/$path" -Headers $headers -ContentType 'application/json' -Body ($payload | ConvertTo-Json -Compress) -TimeoutSec 15
}

$counts = [ordered]@{ settled = 0; queued = 0; failed = 0 }
$started = [DateTimeOffset]::UtcNow
$end = $started.AddMinutes($Minutes)
try {
  $null = Send-Control 'simulate-failure' @{ mode = 'gateway_timeout' }
  while ([DateTimeOffset]::UtcNow -lt $end) {
    try {
      $r = Invoke-WebRequest -UseBasicParsing -Method Post -Uri "$url/payments" -ContentType 'application/json' -Body '{"amount":15000}' -TimeoutSec 15
      if ([int]$r.StatusCode -eq 202) { $counts.queued++ } else { $counts.settled++ }
    } catch {
      if (!$_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 502) { throw }
      $counts.failed++
    }
    Start-Sleep -Seconds 2
  }
} finally {
  try { $null = Send-Control 'simulate-failure' @{ mode = 'off' } }
  finally { $null = Send-Control 'fallback' @{ enabled = $false } }
  [ordered]@{ startedUtc = $started.ToString('o'); endedUtc = [DateTimeOffset]::UtcNow.ToString('o'); paymentCounts = $counts; health = Invoke-RestMethod "$url/health" } | ConvertTo-Json -Depth 5
}
