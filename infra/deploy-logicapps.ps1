param(
  [Parameter(Mandatory = $true)][string]$Owner,
  [Parameter(Mandatory = $true)][string]$SiteName,
  [Parameter(Mandatory = $true)][string]$ParameterFile,
  [string]$SubscriptionId = '2c553b73-ff65-430e-8ca7-624346858f12',
  [string]$ResourceGroup = 'rg-relay-autoops',
  [string]$BudgetName = 'relay-autoops-20-usd',
  [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
if ($ResourceGroup -ne 'rg-relay-autoops') { throw 'This deployment is restricted to rg-relay-autoops.' }
if ($Owner -match '[<>]' -or $SiteName -match '[<>]') { throw 'Replace owner and site-name placeholders before deployment.' }
if (-not (Test-Path -LiteralPath $ParameterFile -PathType Leaf)) { throw 'Create the ignored secure parameter file described in logicapps/README.md.' }
$parameterItem = Get-Item -LiteralPath $ParameterFile
$workspaceName = "$SiteName-law"
$parameterDocument = Get-Content -LiteralPath $parameterItem.FullName -Raw | ConvertFrom-Json
$templateParameters = $parameterDocument.parameters
if ($templateParameters.owner.value -ne $Owner -or $templateParameters.appName.value -ne $SiteName -or $templateParameters.workspaceName.value -ne $workspaceName) { throw 'Parameter file owner, appName, or workspaceName does not match this deployment.' }
if (-not $templateParameters.siteResourceId.value -or $templateParameters.siteRestartRoleDefinitionId.value -notmatch "^/subscriptions/$([regex]::Escape($SubscriptionId))/providers/Microsoft\.Authorization/roleDefinitions/[0-9a-fA-F-]{36}$") { throw 'Parameter file must include the explicit site resource ID and a pre-created restart-only custom role definition ID in the approved subscription.' }
if (-not $templateParameters.githubToken.value -or -not $templateParameters.simulateFailureSecret.value) { throw 'Parameter file is missing required secure values.' }
if (-not $templateParameters.dashboardUrl.value -or -not $templateParameters.escalationCallbackUrl.value -or -not $templateParameters.escalationEmailRecipient.value -or $null -eq $templateParameters.recoveryCallbackUrl) { throw 'Parameter file must include dashboard, recoveryCallbackUrl (empty until generated or set securely), escalation relay URL, and escalation email recipient.' }
if ((@($templateParameters.githubToken.value, $templateParameters.simulateFailureSecret.value, $templateParameters.dashboardUrl.value, $templateParameters.escalationCallbackUrl.value, $templateParameters.escalationEmailRecipient.value, $templateParameters.recoveryCallbackUrl.value) -join ' ') -match '[<>]') { throw 'Replace all angle-bracket placeholders before deployment.' }
$azCommand = Get-Command az -ErrorAction SilentlyContinue
if ($azCommand) { $azPath = $azCommand.Source }
else {
  $azPath = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
  if (-not (Test-Path -LiteralPath $azPath)) { throw 'Azure CLI was not found on PATH or at the standard installation path.' }
}
$account = & $azPath account show --query '{id:id}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $account.id -ne $SubscriptionId) { throw 'Active subscription does not match the approved subscription.' }
$budget = & $azPath rest --method get --url "https://management.azure.com/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.Consumption/budgets/${BudgetName}?api-version=2023-05-01" --query '{amount:properties.amount,threshold:properties.notifications.actual80.threshold}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $budget.amount -ne 20 -or $budget.threshold -ne 80) { throw 'Verified $20 budget must exist before Logic Apps deployment.' }
$workspaceId = & $azPath resource show --resource-group $ResourceGroup --resource-type Microsoft.OperationalInsights/workspaces --name $workspaceName --query id --output tsv
if ($LASTEXITCODE -ne 0 -or -not $workspaceId) { throw 'Project Log Analytics workspace was not found in the approved resource group.' }
$siteId = & $azPath resource show --resource-group $ResourceGroup --resource-type Microsoft.Web/sites --name $SiteName --query id --output tsv
if ($LASTEXITCODE -ne 0 -or -not $siteId) { throw 'Relay App Service was not found in the approved resource group.' }
if ($siteId -ine $templateParameters.siteResourceId.value) { throw 'Parameter siteResourceId does not exactly match the existing Relay site resource.' }
if ($WhatIf) {
  Write-Output "Preview only: deploy two disabled Consumption workflows and scoped role assignments into '$ResourceGroup'. Parameter file: $($parameterItem.Name). No Azure change made."
  exit 0
}

& $azPath deployment group create --name relay-logicapps --resource-group $ResourceGroup --template-file (Join-Path $PSScriptRoot 'logicapps.bicep') --parameters "@$($parameterItem.FullName)" --mode Incremental --output none
if ($LASTEXITCODE -ne 0) { throw 'Logic Apps deployment failed.' }
Write-Output 'Workflows are deployed disabled. Follow logicapps/README.md to set the recovery callback URL, configure alert delivery, and validate before enabling.'
