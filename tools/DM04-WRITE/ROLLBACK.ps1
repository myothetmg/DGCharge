param([Parameter(Mandatory=$true)][string]$Backup)
$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
if(Get-NetTCPConnection -LocalPort 3000,8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop API and Expo first'}
$Files=@('apps/api/src/modules/driver-home/driver-home.ts','apps/driver-mobile/src/app/(tabs)/profile.tsx','apps/api/src/modules/fleets/vehicles.ts')
foreach($f in $Files){if(!(Test-Path -LiteralPath (Join-Path $Backup $f))){throw "Missing backup: $f"}}
foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Root $f) -Force}
& "$PSScriptRoot\VALIDATE.ps1"
Write-Host 'SOURCE_ROLLBACK_PASS'
Write-Host "Review and execute $Backup\rollback-grants.sql with postgres if reverting newly added grants. User data is not reverted."
