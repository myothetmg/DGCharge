$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
$Backup=Join-Path $Root ('backups\DM02-FINAL-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$Files=@(Get-ChildItem "$PSScriptRoot\payload" -Recurse -File)
if(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue){throw 'Stop API first'}
foreach($f in $Files){$rel=$f.FullName.Substring((Join-Path $PSScriptRoot 'payload').Length+1);$dest=Join-Path $Root $rel;$old=Join-Path "$PSScriptRoot\original" $rel;if(!(Test-Path $dest)){throw "Missing $rel"};if(([IO.File]::ReadAllText($dest).Trim() -replace "`r`n","`n") -cne ([IO.File]::ReadAllText($old).Trim() -replace "`r`n","`n")){throw "Source drift: $rel"}}
$psql=(Get-Command psql.exe -ErrorAction SilentlyContinue).Source
if(!$psql){$psql=Get-ChildItem 'C:\Program Files\PostgreSQL' -Filter psql.exe -Recurse -File | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName}
if(!$psql){throw 'psql not found'}
New-Item -ItemType Directory -Path $Backup -Force | Out-Null
Copy-Item "$PSScriptRoot\original" "$Backup\original" -Recurse
$dbInstalled=$false
try {
 foreach($f in $Files){$rel=$f.FullName.Substring((Join-Path $PSScriptRoot 'payload').Length+1);Copy-Item -LiteralPath $f.FullName -Destination (Join-Path $Root $rel) -Force}
 Push-Location "$Root\apps\api";try{& npm.cmd run build;if($LASTEXITCODE -ne 0){throw 'API build failed'}}finally{Pop-Location}
 Push-Location "$Root\apps\driver-mobile";try{& node .\node_modules\typescript\bin\tsc --noEmit;if($LASTEXITCODE -ne 0){throw 'Mobile typecheck failed'}}finally{Pop-Location}
 & $psql -X -h 127.0.0.1 -p 5432 -U postgres -d dgcharge -W -v ON_ERROR_STOP=1 -f "$PSScriptRoot\install.sql"
 if($LASTEXITCODE -ne 0){throw 'SQL install failed'};$dbInstalled=$true
 $docs=Join-Path $Root 'docs\driver-mobile';New-Item -ItemType Directory -Force $docs|Out-Null;Copy-Item "$PSScriptRoot\README.md" (Join-Path $docs 'DM02-FINAL.md') -Force
 Write-Host 'DGCHARGE_DM02_FINAL_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host 'RUNTIME_VALIDATED=false'
}catch{foreach($f in $Files){$rel=$f.FullName.Substring((Join-Path $PSScriptRoot 'payload').Length+1);Copy-Item -LiteralPath (Join-Path "$Backup\original" $rel) -Destination (Join-Path $Root $rel) -Force};if($dbInstalled){Write-Warning 'SQL installed; run rollback.sql manually'};Write-Warning 'Source restored; rebuild API before starting';throw}
