param([Parameter(Mandatory=$true)][string]$Backup)
$ErrorActionPreference='Stop'
$Mobile='D:\Projects\DGCharge\apps\driver-mobile'
if(Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop Expo first'}
$Files=Get-Content -Raw "$PSScriptRoot\files.json"|ConvertFrom-Json
foreach($f in $Files){if(!(Test-Path -LiteralPath (Join-Path $Backup $f))){throw "Missing backup: $f"}}
foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path "$Mobile\src" $f) -Force}
Write-Host 'DGCHARGE_UI_V2_ROLLBACK_PASS'
