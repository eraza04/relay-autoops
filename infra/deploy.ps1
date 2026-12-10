param(
  [Parameter(Mandatory = $true)][string]$Owner,
  [Parameter(Mandatory = $true)][string]$SiteName,
  [switch]$GenerateFailureSecret,
  [switch]$UseBasic,
  [switch]$UploadOnly,
  [switch]$BundleDependencies,
  [string]$SubscriptionId = '2c553b73-ff65-430e-8ca7-624346858f12',
  [string]$ResourceGroup = 'rg-relay-autoops',
  [string]$Location = 'eastasia',
  [ValidateSet('eastasia', 'southeastasia', 'canadaeast', 'japaneast')][string]$AppLocation = 'eastasia',
  [string]$BudgetName = 'relay-autoops-20-usd',
  [switch]$WhatIf
)

$ErrorActionPreference = 'Stop'
$azCommand = Get-Command az -ErrorAction SilentlyContinue
if ($azCommand) { $azPath = $azCommand.Source }
else {
  $azPath = 'C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd'
  if (-not (Test-Path -LiteralPath $azPath)) { throw 'Azure CLI was not found on PATH or at the standard installation path.' }
}
if ($SiteName -notmatch '^[a-zA-Z0-9-]{2,60}$') { throw 'SiteName must be 2-60 letters, numbers, or hyphens.' }
if ($Owner -match '[<>]') { throw 'Set Owner to a real student label or email; placeholder brackets are invalid.' }
if ($ResourceGroup -ne 'rg-relay-autoops' -or $Location -ne 'eastasia') { throw 'Deployment is limited to the Relay project group in East Asia.' }
if ($UseBasic -and $AppLocation -ne 'eastasia') { throw 'B1 is approved only in East Asia.' }
$appSku = if ($UseBasic) { 'B1' } else { 'F1' }

$account = & $azPath account show --query '{id:id,name:name}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $account.id -ne $SubscriptionId -or $account.name -ne 'Azure for Students') {
  throw 'Active Azure CLI subscription does not match the approved Azure for Students subscription.'
}
$group = & $azPath group show --name $ResourceGroup --query '{location:location}' --output json 2>$null | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw "Required resource group '$ResourceGroup' is missing. Run create-budget.ps1 first." }
if ($group.location -ne $Location) { throw "Resource group '$ResourceGroup' is in '$($group.location)', expected '$Location'." }
$budget = & $azPath rest --method get --url "https://management.azure.com/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.Consumption/budgets/${BudgetName}?api-version=2023-05-01" --query '{amount:properties.amount,threshold:properties.notifications.actual80.threshold}' --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $budget.amount -ne 20 -or $budget.threshold -ne 80) { throw 'Verified $20 resource-group budget with 80% alert is required before app resources.' }
if ($WhatIf) { Write-Output "WHAT IF: would deploy only app resources into '$ResourceGroup' in '$Location'. No Azure changes sent."; exit 0 }

if (-not $UploadOnly) {
if (-not $GenerateFailureSecret) { throw 'Use -GenerateFailureSecret for the first approved deployment.' }
$template = & $azPath bicep build --file (Join-Path $PSScriptRoot 'main.bicep') --stdout
if ($LASTEXITCODE -ne 0) { throw 'Bicep compilation failed.' }
$randomBytes = New-Object byte[] 32
$random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try { $random.GetBytes($randomBytes) } finally { $random.Dispose() }
$armToken = & $azPath account get-access-token --resource https://management.azure.com/ --query accessToken --output tsv
if ($LASTEXITCODE -ne 0 -or -not $armToken) { throw 'Unable to authenticate to Azure Resource Manager.' }
$deploymentUrl = "https://management.azure.com/subscriptions/$SubscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.Resources/deployments/relay-foundation?api-version=2022-09-01"
$headers = @{ Authorization = "Bearer $armToken" }
$body = @{ properties = @{
  mode = 'Incremental'
  template = ($template | Out-String | ConvertFrom-Json)
  parameters = @{
    owner = @{ value = $Owner }
    siteName = @{ value = $SiteName }
    location = @{ value = $Location }
    appLocation = @{ value = $AppLocation }
    appSku = @{ value = $appSku }
    simulateFailureSecret = @{ value = [Convert]::ToBase64String($randomBytes) }
  }
} } | ConvertTo-Json -Depth 80 -Compress
try {
  $null = Invoke-RestMethod -Uri $deploymentUrl -Method Put -Headers $headers -ContentType 'application/json' -Body $body
} finally {
  $body = $null
  $headers = $null
  $armToken = $null
  [Array]::Clear($randomBytes, 0, $randomBytes.Length)
}
& $azPath deployment group wait --created --name relay-foundation --resource-group $ResourceGroup --timeout 600
if ($LASTEXITCODE -ne 0) { throw 'Foundation deployment did not succeed.' }
}

$package = Join-Path $env:TEMP "relay-autoops-$([guid]::NewGuid()).zip"
$root = Split-Path $PSScriptRoot -Parent
Add-Type -AssemblyName System.IO.Compression.FileSystem
try {
  $archive = [System.IO.Compression.ZipFile]::Open($package, 'Create')
  try {
    foreach ($entry in @('package.json', 'package-lock.json', 'app/server.js')) {
      $null = [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $root $entry), $entry)
    }
    if ($BundleDependencies) {
      if (-not (Test-Path (Join-Path $root 'node_modules/applicationinsights/package.json'))) { throw 'Install the locked dependencies first.' }
      Get-ChildItem -LiteralPath (Join-Path $root 'node_modules') -Recurse -File -Force | ForEach-Object {
        $entry = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
        if ($entry -notmatch '(^|/)\.bin/') {
          $null = [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $entry, 'Fastest')
        }
      }
    }
  } finally { $archive.Dispose() }
  if ($BundleDependencies) {
    $buildSetting = & $azPath webapp config appsettings list --resource-group $ResourceGroup --name $SiteName --query "[?name=='SCM_DO_BUILD_DURING_DEPLOYMENT'].value | [0]" --output tsv
    if ($LASTEXITCODE -ne 0) { throw 'Unable to check the remote build setting.' }
    if ($buildSetting -ne 'false') {
      & $azPath webapp config appsettings set --resource-group $ResourceGroup --name $SiteName --settings SCM_DO_BUILD_DURING_DEPLOYMENT=false --output none
      if ($LASTEXITCODE -ne 0) { throw 'Unable to disable remote build for the bundled package.' }
      Start-Sleep -Seconds 30
    }
  }
  & $azPath webapp deploy --resource-group $ResourceGroup --name $SiteName --src-path $package --type zip --clean true --restart true --enable-kudu-warmup false --async true --track-status false
  if ($LASTEXITCODE -ne 0) { throw 'App Service did not accept the source ZIP.' }
  Write-Output 'Source ZIP submitted. Check deployment history and /health for the build result.'
} finally {
  Remove-Item -LiteralPath $package -Force -ErrorAction SilentlyContinue
}
