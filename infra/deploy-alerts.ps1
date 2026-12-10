param(
  [Parameter(Mandatory = $true)][string]$Owner,
  [Parameter(Mandatory = $true)][string]$SiteName,
  [string]$SubscriptionId = '2c553b73-ff65-430e-8ca7-624346858f12',
  [string]$ResourceGroup = 'rg-relay-autoops',
  [string]$BudgetName = 'relay-autoops-20-usd',
  [string]$AlertEmailOne = 'm.raza.29179@khi.iba.edu.pk',
  [string]$AlertEmailTwo = 'f.siddiqui.29275@khi.iba.edu.pk',
  [switch]$WhatIf,
  [switch]$IncludeWorkbook
)

$ErrorActionPreference = 'Stop'
$azCommand = Get-Command az -ErrorAction SilentlyContinue
if ($azCommand) { $azPath = $azCommand.Source }
else {
  $azPath = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
  if (-not (Test-Path -LiteralPath $azPath)) { throw 'Azure CLI was not found on PATH or at the standard installation path.' }
}
$account = & $azPath account show --query '{id:id,name:name}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $account.id -ne $SubscriptionId) { throw 'Active subscription does not match the approved subscription.' }
$budget = & $azPath rest --method get --url "https://management.azure.com/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.Consumption/budgets/${BudgetName}?api-version=2023-05-01" --query '{amount:properties.amount,threshold:properties.notifications.actual80.threshold}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $budget.amount -ne 20 -or $budget.threshold -ne 80) { throw 'Verified $20 budget must exist before alerts are deployed.' }
$workspaceId = & $azPath resource show --resource-group $ResourceGroup --resource-type Microsoft.OperationalInsights/workspaces --name "$SiteName-law" --query id --output tsv
if ($LASTEXITCODE -ne 0 -or -not $workspaceId) { throw 'Project Log Analytics workspace was not found.' }
if ($WhatIf) { Write-Output "Preview only: deploy the baseline email action group, baseline rules, and saved searches to '$ResourceGroup'. Workbook selected: $IncludeWorkbook."; exit 0 }

$arguments = @(
  'deployment', 'group', 'create', '--name', 'relay-alerts', '--resource-group', $ResourceGroup,
  '--template-file', (Join-Path $PSScriptRoot 'alerts.bicep'),
  '--parameters', "owner=$Owner", "workspaceResourceId=$workspaceId", "alertEmailOne=$AlertEmailOne", "alertEmailTwo=$AlertEmailTwo",
  '--mode', 'Incremental', '--output', 'json'
)
& $azPath @arguments
if ($LASTEXITCODE -ne 0) { throw 'Action group or alert deployment failed.' }

$queryArguments = @(
  'deployment', 'group', 'create', '--name', 'relay-saved-queries', '--resource-group', $ResourceGroup,
  '--template-file', (Join-Path $PSScriptRoot 'saved-queries.bicep'),
  '--parameters', "workspaceName=$SiteName-law",
  '--mode', 'Incremental', '--output', 'none'
)
& $azPath @queryArguments
if ($LASTEXITCODE -ne 0) { throw 'Baseline saved query deployment failed.' }
if (-not $IncludeWorkbook) { return }

$workbookArguments = @(
  'deployment', 'group', 'create', '--name', 'relay-workbook', '--resource-group', $ResourceGroup,
  '--template-file', (Join-Path $PSScriptRoot 'workbook.bicep'),
  '--parameters', "owner=$Owner", "workspaceResourceId=$workspaceId",
  '--mode', 'Incremental', '--output', 'json'
)
& $azPath @workbookArguments
if ($LASTEXITCODE -ne 0) { throw 'Manager workbook deployment failed.' }
