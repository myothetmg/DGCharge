$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
$Files=@('apps/api/src/modules/driver-home/driver-home.ts','apps/driver-mobile/src/app/_layout.tsx','apps/driver-mobile/src/app/(tabs)/index.tsx','apps/driver-mobile/src/app/(tabs)/profile.tsx')
$Backup=Join-Path $Root ('backups\DM04-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
if(Get-NetTCPConnection -LocalPort 3000,8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop API and Expo first'}
foreach($f in $Files){$t=Join-Path $Root $f;$o=Join-Path "$PSScriptRoot\original" $f;if(Test-Path -LiteralPath $o){if(([IO.File]::ReadAllText($t).Trim() -replace "`r`n","`n") -cne ([IO.File]::ReadAllText($o).Trim() -replace "`r`n","`n")){throw "Source drift: $f"}}elseif(Test-Path -LiteralPath $t){throw "Unexpected existing file: $f"}}
foreach($f in $Files){$t=Join-Path $Root $f;if(Test-Path -LiteralPath $t){$b=Join-Path $Backup $f;New-Item -ItemType Directory -Path (Split-Path $b) -Force|Out-Null;Copy-Item -LiteralPath $t -Destination $b}}
try{foreach($f in $Files){$t=Join-Path $Root $f;New-Item -ItemType Directory -Path (Split-Path $t) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path "$PSScriptRoot\payload" $f) -Destination $t -Force}; & "$PSScriptRoot\VALIDATE.ps1";Write-Host 'DGCHARGE_DM04_READ_ONLY_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host 'RUNTIME_VALIDATED=false'}catch{& "$PSScriptRoot\ROLLBACK.ps1" -Backup $Backup;throw}
