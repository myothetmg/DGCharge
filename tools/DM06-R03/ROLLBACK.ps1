param([Parameter(Mandatory=$true)][string]$Backup)
$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
if(Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop services first'}
$Files=Get-Content -Raw "$PSScriptRoot\files.json" | ConvertFrom-Json
foreach($f in $Files){if(!(Test-Path -LiteralPath (Join-Path $Backup $f))){throw "Missing backup: $f"}}
foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Root $f) -Force}
foreach($f in (Get-Content -Raw "$PSScriptRoot\new.json" | ConvertFrom-Json)){Remove-Item -LiteralPath (Join-Path $Root $f) -Force -ErrorAction SilentlyContinue}
& "$PSScriptRoot\VALIDATE.ps1"
