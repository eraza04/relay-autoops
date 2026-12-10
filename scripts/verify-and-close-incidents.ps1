param(
  [Parameter(Mandatory)][ValidateRange(1, 2147483647)][int[]]$IssueNumber,
  [switch]$Apply
)

$ErrorActionPreference = 'Stop'
$site = 'relay-autoops-eraza04-20261210'
$app = "https://$site.azurewebsites.net"
$repo = 'https://api.github.com/repos/eraza04/relay-autoops'
$settings = (Get-Content (Join-Path (Split-Path $PSScriptRoot) 'logicapps.parameters.local.json') -Raw | ConvertFrom-Json).parameters
$github = @{ Authorization = "Bearer $($settings.githubToken.value)"; Accept = 'application/vnd.github+json'; 'User-Agent' = 'Relay-AutoOps' }
$resolvedNotice = 'Azure Monitor sent the resolved notification, but this issue lacks successful auto-recovery verification or is marked needs-human. The issue remains open for review.'
$workspace = az monitor log-analytics workspace show -g rg-relay-autoops -n "$site-law" --query customerId -o tsv
if ($LASTEXITCODE -ne 0 -or $workspace -notmatch '^[a-fA-F0-9-]{36}$') { throw 'Relay Log Analytics workspace unavailable.' }
$azureToken = az account get-access-token --resource https://api.loganalytics.io --query accessToken -o tsv
if ($LASTEXITCODE -ne 0 -or !$azureToken) { throw 'Azure Log Analytics authentication failed.' }

function Assert-NormalHealth {
  $health = Invoke-RestMethod "$app/health" -TimeoutSec 15
  if ($health.status -ne 'healthy' -or $health.app -ne 'healthy' -or $health.mockGateway -ne 'healthy' -or $health.paymentMode -ne 'normal') {
    throw 'Relay is not healthy in normal payment mode.'
  }
}

Assert-NormalHealth
foreach ($number in ($IssueNumber | Select-Object -Unique)) {
  $uri = "$repo/issues/$number"
  $issue = Invoke-RestMethod -Headers $github -Uri $uri
  $labels = @($issue.labels.name)
  if ($issue.state -ne 'open' -or 'incident' -notin $labels -or 'auto-opened' -notin $labels -or $issue.body -notmatch '^<!-- relay-alert-id: [a-f0-9-]{36} -->') {
    Write-Output "Issue #$number skipped. It is not an open Relay alert incident."
    continue
  }
  $resolution = foreach ($comment in (Invoke-RestMethod -Headers $github -Uri "$uri/comments?per_page=100")) {
    if ($comment.user.login -eq $issue.user.login -and $comment.body -ceq $resolvedNotice) { $comment }
  }
  $resolvedAt = $resolution | Sort-Object created_at | Select-Object -Last 1 -ExpandProperty created_at
  if (!$resolvedAt) {
    Write-Output "Issue #$number skipped. Its Azure resolution has not been recorded."
    continue
  }

  # Allow ingestion before evaluating a five-minute window of fresh traffic.
  $end = [DateTimeOffset]::UtcNow.AddMinutes(-1)
  $start = $end.AddMinutes(-5)
  $resolvedTime = [DateTimeOffset]::Parse([string]$resolvedAt)
  if ($resolvedTime -gt $start) { $start = $resolvedTime }
  if ($start -ge $end) {
    Write-Output "Issue #$number skipped. Waiting for post-resolution telemetry."
    continue
  }
  $from = $start.UtcDateTime.ToString('o')
  $to = $end.UtcDateTime.ToString('o')
  $query = @"
AppEvents
| where TimeGenerated > datetime($from) and TimeGenerated <= datetime($to)
| where Name in ("payment_success", "payment_failed", "failure_mode_changed", "fallback_changed")
| summarize settled=countif(Name == "payment_success" and tostring(Properties.reason) != "queued_fallback"),
    failed=countif(Name == "payment_failed"),
    queued=countif(Name == "payment_success" and tostring(Properties.reason) == "queued_fallback"),
    changes=countif(Name in ("failure_mode_changed", "fallback_changed"))
"@
  $result = Invoke-RestMethod -Method Post -Uri "https://api.loganalytics.io/v1/workspaces/$workspace/query" -Headers @{Authorization = "Bearer $azureToken"} -ContentType 'application/json' -Body (@{query = $query} | ConvertTo-Json -Compress)
  $row = $result.tables[0].rows[0]
  if ($null -eq $row -or $row.Count -ne 4) { throw 'Unexpected Log Analytics response.' }
  $settled, $failed, $queued, $changes = $row
  $attempts = $settled + $failed + $queued
  if ($settled -lt 3 -or $queued -gt 0 -or $changes -gt 0 -or ($settled / $attempts) -lt 0.95) {
    Write-Output "Issue #$number remains open. Settled=$settled failed=$failed queued=$queued control changes=$changes."
    continue
  }
  if (!$Apply) {
    Write-Output "Issue #$number qualifies. Settled=$settled failed=$failed queued=$queued. No changes in preview."
    continue
  }
  Assert-NormalHealth
  $latest = Invoke-RestMethod -Headers $github -Uri $uri
  if ($latest.state -ne 'open' -or $latest.updated_at -ne $issue.updated_at) {
    Write-Output "Issue #$number changed during verification. Run the check again."
    continue
  }
  $comment = "Follow-up recovery verified by Relay. Azure recorded the alert resolution, health is normal, and Log Analytics counted $settled settled payments, $failed failures, and $queued queued payments from $from to $to (UTC). Closing after verification. The original incident MTTR was not measured."
  $null = Invoke-RestMethod -Method Post -Uri "$uri/comments" -Headers $github -ContentType 'application/json' -Body (@{body = $comment} | ConvertTo-Json -Compress)
  $newLabels = @($labels | Where-Object { $_ -ne 'needs-human' -and $_ -ne 'auto-resolved' }) + 'auto-resolved'
  $closed = Invoke-RestMethod -Method Patch -Uri $uri -Headers $github -ContentType 'application/json' -Body (@{state = 'closed'; state_reason = 'completed'; labels = $newLabels} | ConvertTo-Json -Compress)
  Write-Output "Issue #$number state: $($closed.state). $($closed.html_url)"
}
