param(
  [string]$SubscriptionId = '2c553b73-ff65-430e-8ca7-624346858f12',
  [string]$ResourceGroup = 'rg-relay-autoops',
  [switch]$Execute
)

$ErrorActionPreference = 'Stop'
if (-not $Execute) {
  Write-Output "DRY RUN: intended target is '$ResourceGroup' in subscription '$SubscriptionId' only. No Azure query or change sent."
  Write-Output 'Teardown requires post-grading human confirmation; this script does not execute deletion.'
  exit 0
}
throw 'Teardown execution is intentionally disabled in automation. After grading, delete the project group manually only after explicit human confirmation.'
