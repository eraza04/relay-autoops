param(
  [Parameter(Mandatory = $true)][string]$Owner,
  [Parameter(Mandatory = $true)][string]$SiteName,
  [Parameter(Mandatory = $true)][string]$IncidentActionGroupId,
  [string]$SubscriptionId = '2c553b73-ff65-430e-8ca7-624346858f12',
  [string]$ResourceGroup = 'rg-relay-autoops',
  [string]$BudgetName = 'relay-autoops-20-usd',
  [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
if ($ResourceGroup -ne 'rg-relay-autoops') { throw 'This deployment is restricted to rg-relay-autoops.' }
if ($Owner -match '[<>]' -or $SiteName -match '[<>]') { throw 'Replace owner and site-name placeholders before deployment.' }
if ($IncidentActionGroupId -notmatch '^/subscriptions/[0-9a-fA-F-]+/resourceGroups/rg-relay-autoops/providers/Microsoft\.Insights/actionGroups/ag-relay-incidents$') { throw 'Only the exact ag-relay-incidents resource ID in rg-relay-autoops is accepted.' }
$azCommand = Get-Command az -ErrorAction SilentlyContinue
if ($azCommand) { $azPath = $azCommand.Source }
else {
  $azPath = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
  if (-not (Test-Path -LiteralPath $azPath)) { throw 'Azure CLI was not found on PATH or at the standard installation path.' }
}
$account = & $azPath account show --query '{id:id}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $account.id -ne $SubscriptionId) { throw 'Active subscription does not match the approved subscription.' }
$budget = & $azPath rest --method get --url "https://management.azure.com/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.Consumption/budgets/${BudgetName}?api-version=2023-05-01" --query '{amount:properties.amount,threshold:properties.notifications.actual80.threshold}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $budget.amount -ne 20 -or $budget.threshold -ne 80) { throw 'Verified $20 budget must exist before business alert deployment.' }
$workspaceId = & $azPath resource show --resource-group $ResourceGroup --resource-type Microsoft.OperationalInsights/workspaces --name "$SiteName-law" --query id --output tsv
if ($LASTEXITCODE -ne 0 -or -not $workspaceId) { throw 'Project Log Analytics workspace was not found in the approved resource group.' }
$actualActionGroupId = & $azPath resource show --resource-group $ResourceGroup --resource-type Microsoft.Insights/actionGroups --name 'ag-relay-incidents' --query id --output tsv
if ($LASTEXITCODE -ne 0 -or $actualActionGroupId -ine $IncidentActionGroupId -or $IncidentActionGroupId -notmatch "^/subscriptions/$([regex]::Escape($SubscriptionId))/resourceGroups/rg-relay-autoops/providers/Microsoft\.Insights/actionGroups/ag-relay-incidents$") { throw 'Incident action group ID does not match ag-relay-incidents in the approved subscription and resource group.' }
if ($WhatIf) { Write-Output "Preview only: deploy the three business alert rules to '$ResourceGroup' using ag-relay-incidents; baseline resources are not in this template."; exit 0 }

& $azPath deployment group create --name relay-business-alerts --resource-group $ResourceGroup --template-file (Join-Path $PSScriptRoot 'business-alerts.bicep') --parameters "owner=$Owner" "workspaceResourceId=$workspaceId" "incidentActionGroupId=$IncidentActionGroupId" --mode Incremental --output none
if ($LASTEXITCODE -ne 0) { throw 'Business-only alert deployment failed.' }
Write-Output 'Three business alert rules deployed using the validated incident action group; baseline resources were not included.'
