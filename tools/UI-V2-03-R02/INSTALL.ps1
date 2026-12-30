$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
$Mobile=Join-Path $Root 'apps\driver-mobile'
if(Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop Expo first'}
$Files=Get-Content -Raw "$PSScriptRoot\files.json" | ConvertFrom-Json
function Normal([string]$s){return $s.TrimStart([char]0xFEFF).Replace("`r`n","`n").TrimEnd("`r","`n")}
foreach($f in $Files){$p=Join-Path "$Mobile\src" $f;$o=Join-Path "$PSScriptRoot\original" $f;if(!(Test-Path -LiteralPath $p) -or (Normal ([IO.File]::ReadAllText($p))) -cne (Normal ([IO.File]::ReadAllText($o)))){throw "Source drift: $f. No files modified."}}
$Backup=Join-Path $Root ('backups\UI-V2-03-R02-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
foreach($f in $Files){$b=Join-Path $Backup $f;New-Item -ItemType Directory -Path (Split-Path $b) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path "$Mobile\src" $f) -Destination $b}
try{foreach($f in $Files){Copy-Item -LiteralPath (Join-Path "$PSScriptRoot\payload" $f) -Destination (Join-Path "$Mobile\src" $f) -Force}
Push-Location $Mobile
try{& node .\node_modules\typescript\bin\tsc --noEmit;if($LASTEXITCODE -ne 0){throw 'Mobile typecheck failed'}}finally{Pop-Location}
Write-Host 'DGCHARGE_UI_V2_03_R02_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host 'MOBILE_TYPESCRIPT_PASS=true';Write-Host 'DATABASE_MODIFIED=false';Write-Host 'BACKEND_MODIFIED=false';Write-Host 'DEPENDENCIES_MODIFIED=false';Write-Host 'RUNTIME_VALIDATED=false'
}catch{foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path "$Mobile\src" $f) -Force};Write-Host 'SOURCE_RESTORED=true';throw}
