$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$file = Join-Path $root 'logicapps.parameters.local.json'
$secret = (Get-Content -LiteralPath $file -Raw | ConvertFrom-Json).parameters.simulateFailureSecret.value
if (-not $secret) { throw 'Save the Relay control secret in the ignored local parameters file first.' }
$expires = [DateTimeOffset]::UtcNow.AddHours(4).ToUnixTimeSeconds()
$key = [Text.Encoding]::UTF8.GetBytes($secret)
$hmac = [Security.Cryptography.HMACSHA256]::new($key)
try {
  $bytes = $hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes("relay-presenter:$expires"))
  $signature = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
  Start-Process "https://relay-autoops-eraza04-20261210.azurewebsites.net/#presenter=$expires.$signature"
} finally {
  $hmac.Dispose()
}
