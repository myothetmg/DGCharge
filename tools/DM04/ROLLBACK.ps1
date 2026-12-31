param([Parameter(Mandatory=$true)][string]$Backup)
$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
$Files=@('apps/api/src/modules/driver-home/driver-home.ts','apps/driver-mobile/src/app/_layout.tsx','apps/driver-mobile/src/app/(tabs)/index.tsx','apps/driver-mobile/src/app/(tabs)/profile.tsx')
if(!(Test-Path -LiteralPath (Join-Path $Backup $Files[0])) -or !(Test-Path -LiteralPath (Join-Path $Backup $Files[1]))){throw 'Invalid backup'}
if(Get-NetTCPConnection -LocalPort 3000,8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop services first'}
foreach($f in $Files){if(!(Test-Path -LiteralPath (Join-Path $Backup $f))){throw 'Incomplete backup'}}
foreach($f in $Files){$b=Join-Path $Backup $f;$t=Join-Path $Root $f;if(Test-Path -LiteralPath $b){Copy-Item -LiteralPath $b -Destination $t -Force}elseif(Test-Path -LiteralPath $t){Remove-Item -LiteralPath $t -Force}}
& "$PSScriptRoot\VALIDATE.ps1"
