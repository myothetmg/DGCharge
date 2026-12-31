param([Parameter(Mandatory=$true)][string]$Backup)
$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
if(Get-NetTCPConnection -LocalPort 3000,8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop services first'}
$Files=@('apps/api/src/modules/driver-home/driver-home.ts','apps/driver-mobile/src/app/(tabs)/stations.tsx')
foreach($f in $Files){if(!(Test-Path -LiteralPath (Join-Path $Backup $f))){throw "Missing backup: $f"}}
foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Root $f) -Force}
& "$PSScriptRoot\VALIDATE.ps1"
