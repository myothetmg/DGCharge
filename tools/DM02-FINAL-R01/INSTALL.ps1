$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
$Target=Join-Path $Root 'apps\driver-mobile\src\app\(auth)'
$Backup=Join-Path $Root ('backups\DM02-FINAL-R01-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$Files=@('login.tsx','welcome.tsx')
if(Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop Expo first'}
foreach($f in $Files){if(([IO.File]::ReadAllText((Join-Path $Target $f)).Trim() -replace "`r`n","`n") -cne ([IO.File]::ReadAllText((Join-Path "$PSScriptRoot\original" $f)).Trim() -replace "`r`n","`n")){throw "Source drift: $f"}}
New-Item -ItemType Directory -Path $Backup -Force | Out-Null
foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Target $f) -Destination $Backup}
try {
 foreach($f in $Files){Copy-Item -LiteralPath (Join-Path "$PSScriptRoot\payload" $f) -Destination (Join-Path $Target $f) -Force}
 & "$PSScriptRoot\VALIDATE.ps1"
 $Docs=Join-Path $Root 'docs\driver-mobile';New-Item -ItemType Directory -Path $Docs -Force|Out-Null
 Copy-Item -LiteralPath "$PSScriptRoot\README.md" -Destination (Join-Path $Docs 'DM02-FINAL-R01.md') -Force
 Write-Host 'DGCHARGE_DM02_FINAL_R01_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host 'RUNTIME_VALIDATED=false'
}catch{foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Target $f) -Force};throw}
