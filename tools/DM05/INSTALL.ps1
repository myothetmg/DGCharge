$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
if(Get-NetTCPConnection -LocalPort 3000,8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop API and Expo first'}
$Files=@('apps/api/src/modules/driver-home/driver-home.ts','apps/driver-mobile/src/app/(tabs)/stations.tsx')
$Backup=Join-Path $Root ('backups\DM05-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$source=[IO.File]::ReadAllText((Join-Path $Root $Files[0]))
$anchor=" @Get('home') @Header('Cache-Control','no-store')"
if(!$source.Contains($anchor) -or $source.Contains("@Get('stations')")){throw 'Unexpected backend source or already installed'}
$old=[IO.File]::ReadAllText((Join-Path $Root $Files[1]))
if(!$old.Contains("t('stations.pending')")){throw 'Station screen source drift'}
foreach($f in $Files){$b=Join-Path $Backup $f;New-Item -ItemType Directory -Path (Split-Path $b) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path $Root $f) -Destination $b}
try{
 [IO.File]::WriteAllText((Join-Path $Root $Files[0]),$source.Replace($anchor,([IO.File]::ReadAllText("$PSScriptRoot\stations-method.txt")+"`n"+$anchor)),[Text.UTF8Encoding]::new($false))
 Copy-Item -LiteralPath "$PSScriptRoot\stations.tsx" -Destination (Join-Path $Root $Files[1]) -Force
 & "$PSScriptRoot\VALIDATE.ps1"
 Write-Host 'DGCHARGE_DM05_CORE_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host 'DATABASE_MODIFIED=false';Write-Host 'DEPENDENCIES_MODIFIED=false';Write-Host 'RUNTIME_VALIDATED=false'
}catch{foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Root $f) -Force};Write-Host 'SOURCE_RESTORED=true';Write-Host 'Rebuild API before restart';throw}
