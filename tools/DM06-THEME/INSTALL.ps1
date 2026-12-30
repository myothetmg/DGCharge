$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
if(Get-NetTCPConnection -LocalPort 3000,8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop API and Expo first'}
$Files=Get-Content -Raw "$PSScriptRoot\files.json" | ConvertFrom-Json
function Normal([string]$s){return $s.TrimStart([char]0xFEFF).Replace("`r`n","`n").TrimEnd("`r","`n")}
$BaseMatches=$true;$CoreMatches=$true
foreach($f in $Files){$p=Join-Path $Root $f;if(!(Test-Path -LiteralPath $p)){throw "Missing source: $f"};$actual=Normal ([IO.File]::ReadAllText($p));if($actual -cne (Normal ([IO.File]::ReadAllText((Join-Path "$PSScriptRoot\original" $f))))){$BaseMatches=$false};if($actual -cne (Normal ([IO.File]::ReadAllText((Join-Path "$PSScriptRoot\core-baseline" $f))))){$CoreMatches=$false}}
if(!$BaseMatches -and !$CoreMatches){throw 'Source drift or mixed baseline. No files modified.'}
$Backup=Join-Path $Root ('backups\DM06-THEME-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
foreach($f in $Files){$b=Join-Path $Backup $f;New-Item -ItemType Directory -Path (Split-Path $b) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path $Root $f) -Destination $b}
try{
 foreach($f in $Files){Copy-Item -LiteralPath (Join-Path "$PSScriptRoot\payload" $f) -Destination (Join-Path $Root $f) -Force}
 & "$PSScriptRoot\VALIDATE.ps1"
 Write-Host 'DGCHARGE_DM06_THEME_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host 'DATABASE_MODIFIED=false';Write-Host 'DEPENDENCIES_MODIFIED=false';Write-Host 'RUNTIME_VALIDATED=false'
}catch{foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Root $f) -Force};Write-Host 'SOURCE_RESTORED=true';Write-Host 'Rebuild API before restart';throw}
