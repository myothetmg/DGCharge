param([Parameter(Mandatory=$true)][string]$BackupPath)
$ErrorActionPreference='Stop'
$Target='D:\Projects\DGCharge\apps\driver-mobile\src\app\(auth)'
if(Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop Expo first'}
foreach($f in @('login.tsx','welcome.tsx')){if(!(Test-Path -LiteralPath (Join-Path $BackupPath $f) -PathType Leaf)){throw "Missing backup: $f"}}
foreach($f in @('login.tsx','welcome.tsx')){Copy-Item -LiteralPath (Join-Path $BackupPath $f) -Destination (Join-Path $Target $f) -Force}
& "$PSScriptRoot\VALIDATE.ps1"
Write-Host 'DGCHARGE_DM02_FINAL_R01_ROLLBACK_PASS'
