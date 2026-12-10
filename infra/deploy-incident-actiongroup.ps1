param(
  [Parameter(Mandatory = $true)][string]$Owner,
  [Parameter(Mandatory = $true)][string]$ParameterFile,
  [string]$SubscriptionId = '2c553b73-ff65-430e-8ca7-624346858f12',
  [string]$ResourceGroup = 'rg-relay-autoops',
  [string]$BudgetName = 'relay-autoops-20-usd',
  [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
if ($ResourceGroup -ne 'rg-relay-autoops') { throw 'This deployment is restricted to rg-relay-autoops.' }
if ($Owner -match '[<>]') { throw 'Replace the owner placeholder before deployment.' }
if (-not (Test-Path -LiteralPath $ParameterFile -PathType Leaf)) { throw 'Create the ignored callback parameter file described in logicapps/README.md.' }
$parameterItem = Get-Item -LiteralPath $ParameterFile
$document = Get-Content -LiteralPath $parameterItem.FullName -Raw | ConvertFrom-Json
if (-not $document.parameters.openerCallbackUrl.value) { throw 'Parameter file is missing the opener callback URL.' }
if ($document.parameters.incidentEmail.value -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') { throw 'Parameter file must include the approved incident email address.' }
if ($document.parameters.openerCallbackUrl.value -match '[<>]') { throw 'Replace the callback placeholder before deployment.' }
$azCommand = Get-Command az -ErrorAction SilentlyContinue
if ($azCommand) { $azPath = $azCommand.Source }
else {
  $azPath = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
  if (-not (Test-Path -LiteralPath $azPath)) { throw 'Azure CLI was not found on PATH or at the standard installation path.' }
}
$account = & $azPath account show --query '{id:id}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $account.id -ne $SubscriptionId) { throw 'Active subscription does not match the approved subscription.' }
$budget = & $azPath rest --method get --url "https://management.azure.com/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.Consumption/budgets/${BudgetName}?api-version=2023-05-01" --query '{amount:properties.amount,threshold:properties.notifications.actual80.threshold}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $budget.amount -ne 20 -or $budget.threshold -ne 80) { throw 'Verified $20 budget must exist before incident action group deployment.' }
if ($WhatIf) { Write-Output "Preview only: deploy separate incident email/webhook action group into '$ResourceGroup'. No Azure change made."; exit 0 }

& $azPath deployment group create --name relay-incident-actiongroup --resource-group $ResourceGroup --template-file (Join-Path $PSScriptRoot 'incident-actiongroup.bicep') --parameters "owner=$Owner" "@$($parameterItem.FullName)" --mode Incremental --output none
if ($LASTEXITCODE -ne 0) { throw 'Incident action group deployment failed.' }
Write-Output 'Separate incident email/webhook action group deployed. Baseline email action group was not modified.'
