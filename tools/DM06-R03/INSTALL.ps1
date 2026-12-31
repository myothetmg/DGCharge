$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
if(Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop Expo first'}
$Files=Get-Content -Raw "$PSScriptRoot\files.json" | ConvertFrom-Json
function Normal([string]$s){return $s.TrimStart([char]0xFEFF).Replace("`r`n","`n").TrimEnd("`r","`n")}
foreach($f in $Files){$p=Join-Path $Root $f;if(!(Test-Path -LiteralPath $p)){throw "Missing source: $f"};if((Normal ([IO.File]::ReadAllText($p))) -cne (Normal ([IO.File]::ReadAllText((Join-Path "$PSScriptRoot\original" $f))))){throw "Source drift: $f. No files modified."}}
$New=Get-Content -Raw "$PSScriptRoot\new.json" | ConvertFrom-Json
foreach($f in $New){if(Test-Path -LiteralPath (Join-Path $Root $f)){throw "New file already exists: $f"}}
$Backup=Join-Path $Root ('backups\DM06-R03-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
foreach($f in $Files){$b=Join-Path $Backup $f;New-Item -ItemType Directory -Path (Split-Path $b) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path $Root $f) -Destination $b}
try{
 foreach($f in $Files){Copy-Item -LiteralPath (Join-Path "$PSScriptRoot\payload" $f) -Destination (Join-Path $Root $f) -Force}
 foreach($f in $New){Copy-Item -LiteralPath (Join-Path "$PSScriptRoot\payload" $f) -Destination (Join-Path $Root $f)}
 & "$PSScriptRoot\VALIDATE.ps1"
 Write-Host 'DGCHARGE_DM06_R03_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host 'DATABASE_MODIFIED=false';Write-Host 'DEPENDENCIES_MODIFIED=false';Write-Host 'RUNTIME_VALIDATED=false'
}catch{foreach($f in $New){Remove-Item -LiteralPath (Join-Path $Root $f) -Force -ErrorAction SilentlyContinue};foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Root $f) -Force};Write-Host 'SOURCE_RESTORED=true';throw}
