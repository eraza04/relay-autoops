param(
  [string]$SubscriptionId = '2c553b73-ff65-430e-8ca7-624346858f12',
  [string]$ResourceGroup = 'rg-relay-autoops',
  [string]$BudgetName = 'relay-autoops-20-usd',
  [decimal]$Amount = 20,
  [string]$Owner = 'm.raza.29179@khi.iba.edu.pk',
  [string[]]$Emails = @('m.raza.29179@khi.iba.edu.pk', 'f.siddiqui.29275@khi.iba.edu.pk'),
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$azCommand = Get-Command az -ErrorAction SilentlyContinue
if ($azCommand) { $azPath = $azCommand.Source }
else {
  $azPath = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
  if (-not (Test-Path -LiteralPath $azPath)) { throw 'Azure CLI was not found on PATH or at the standard installation path.' }
}
$scope = "/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup"
$budgetScope = "$scope/providers/Microsoft.Consumption/budgets/$BudgetName"
$apiVersion = '2023-05-01'
$url = "https://management.azure.com$scope/providers/Microsoft.Consumption/budgets/${BudgetName}?api-version=$apiVersion"
$start = (Get-Date).ToUniversalTime().ToString('yyyy-MM-01T00:00:00Z')
$end = (Get-Date).ToUniversalTime().AddYears(1).ToString('yyyy-MM-01T00:00:00Z')
$body = @{
  properties = @{
    category = 'Cost'
    amount = $Amount
    timeGrain = 'Monthly'
    timePeriod = @{ startDate = $start; endDate = $end }
    notifications = @{
      actual80 = @{ enabled = $true; operator = 'GreaterThan'; threshold = 80; contactEmails = $Emails }
      forecast80 = @{ enabled = $true; operator = 'GreaterThan'; threshold = 80; contactEmails = $Emails }
    }
  }
} | ConvertTo-Json -Depth 8

if ($DryRun) {
  Write-Output "DRY RUN: would create resource group '$ResourceGroup' in East Asia tagged project=relay-autoops, owner=$Owner, purpose=course-task3."
  Write-Output "Then would create/update budget '$BudgetName' at resource-group scope '$scope' for $Amount USD with 80% email alerts."
  Write-Output 'No Azure request sent.'
  exit 0
}

$account = & $azPath account show --query '{id:id,name:name}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $account.id -ne $SubscriptionId -or $account.name -ne 'Azure for Students') {
  throw 'Active Azure CLI subscription does not match the approved Azure for Students subscription.'
}

$existingGroup = & $azPath group exists --name $ResourceGroup --output tsv
if ($LASTEXITCODE -ne 0) { throw 'Unable to check the approved project resource group.' }
if ($existingGroup -ne 'true') {
  & $azPath group create --name $ResourceGroup --location eastasia --tags project=relay-autoops "owner=$Owner" purpose=course-task3 --output none
  if ($LASTEXITCODE -ne 0) { throw 'Resource group creation failed; no other project resources were attempted.' }
}

Write-Warning 'Creating the approved $20 resource-group budget now. No other project resources will be created by this script.'
$token = & $azPath account get-access-token --resource https://management.azure.com/ --query accessToken --output tsv
if ($LASTEXITCODE -ne 0 -or -not $token) { throw 'Unable to obtain Azure Resource Manager access token.' }
try {
  $response = Invoke-RestMethod -Method Put -Uri $url -Headers @{ Authorization = "Bearer $token" } -ContentType 'application/json' -Body $body
  if (-not $response.properties.notifications.actual80.enabled -or $response.properties.amount -ne $Amount) {
    throw 'Budget response did not confirm the expected amount and 80% alert.'
  }
  $check = Invoke-RestMethod -Method Get -Uri "https://management.azure.com$budgetScope`?api-version=$apiVersion" -Headers @{ Authorization = "Bearer $token" }
  if ($check.properties.amount -ne $Amount -or -not $check.properties.notifications.actual80.enabled) {
    throw 'Budget verification did not confirm the expected $20 80% alert.'
  }
  $check | Select-Object name, id, @{n='amount';e={$_.properties.amount}}, @{n='timeGrain';e={$_.properties.timeGrain}}, @{n='threshold';e={$_.properties.notifications.actual80.threshold}}, @{n='emails';e={$_.properties.notifications.actual80.contactEmails}} | ConvertTo-Json -Depth 4
} finally {
  $token = $null
}
