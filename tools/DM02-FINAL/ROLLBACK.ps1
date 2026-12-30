param([Parameter(Mandatory=$true)][string]$BackupPath)
$ErrorActionPreference='Stop';$Root='D:\Projects\DGCharge'
if(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue){throw 'Stop API first'}
$original=Join-Path $BackupPath 'original';if(!(Test-Path $original)){throw 'Backup missing'}
foreach($f in Get-ChildItem $original -Recurse -File){$rel=$f.FullName.Substring($original.Length+1);Copy-Item -LiteralPath $f.FullName -Destination (Join-Path $Root $rel) -Force}
Write-Host 'Source restored. Run rollback.sql with postgres against dgcharge, then npm.cmd run build in apps/api before restarting.'
