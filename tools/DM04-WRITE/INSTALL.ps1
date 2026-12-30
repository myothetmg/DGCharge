$ErrorActionPreference='Stop'
$Root='D:\Projects\DGCharge'
$Files=@('apps/api/src/modules/driver-home/driver-home.ts','apps/driver-mobile/src/app/(tabs)/profile.tsx','apps/api/src/modules/fleets/vehicles.ts')
if(Get-NetTCPConnection -LocalPort 3000,8081 -State Listen -ErrorAction SilentlyContinue){throw 'Stop API and Expo first'}
$Backup=Join-Path $Root ('backups\DM04-WRITE-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$Utf8=[Text.UTF8Encoding]::new($false)
foreach($f in $Files[0..1]){if(([IO.File]::ReadAllText((Join-Path $Root $f)).Trim() -replace "`r`n","`n") -cne ([IO.File]::ReadAllText((Join-Path "$PSScriptRoot\original" $f)).Trim() -replace "`r`n","`n")){throw "Source drift: $f"}}
$Patched=& "$PSScriptRoot\PATCH-VEHICLES.ps1" -Source ([IO.File]::ReadAllText((Join-Path $Root $Files[2])))
foreach($f in $Files){$b=Join-Path $Backup $f;New-Item -ItemType Directory -Path (Split-Path $b) -Force|Out-Null;Copy-Item -LiteralPath (Join-Path $Root $f) -Destination $b}
$Psql=Get-Command psql.exe -ErrorAction SilentlyContinue|Select-Object -ExpandProperty Source -First 1
if(!$Psql){$Psql=Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe','C:\Program Files (x86)\PostgreSQL\*\bin\psql.exe','D:\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue|Sort-Object FullName -Descending|Select-Object -ExpandProperty FullName -First 1}
if(!$Psql){throw 'psql not found'}
try{
 foreach($f in $Files[0..1]){Copy-Item -LiteralPath (Join-Path "$PSScriptRoot\payload" $f) -Destination (Join-Path $Root $f) -Force}
 [IO.File]::WriteAllText((Join-Path $Root $Files[2]),[string]$Patched,$Utf8)
 & "$PSScriptRoot\VALIDATE.ps1"
 # Generate exact inverse only for newly required grants. No role permission changes.
 $sql=@'
SELECT format('GRANT UPDATE (%I) ON public.vehicles TO dgcharge_app;',col) FROM unnest(ARRAY['plate_number','brand','model','updated_by','updated_at','deleted_at']) AS x(col) WHERE NOT has_column_privilege('dgcharge_app','public.vehicles',col,'UPDATE');
'@
 $grants=@(& $Psql -X -h 127.0.0.1 -p 5432 -U postgres -d dgcharge -W -v ON_ERROR_STOP=1 -At -c $sql)
 if($LASTEXITCODE -ne 0){throw 'Grant inspection failed'}
 foreach($g in $grants){if($g -notmatch '^GRANT UPDATE \((plate_number|brand|model|updated_by|updated_at|deleted_at)\) ON public\.vehicles TO dgcharge_app;$'){throw 'Unexpected grant output'}}
 $guard="DO `$`$ BEGIN IF current_database()<>'dgcharge' THEN RAISE EXCEPTION 'Wrong database'; END IF; END `$`$;"
 $undo=@($grants|ForEach-Object {$_ -replace '^GRANT','REVOKE' -replace ' TO dgcharge_app;',' FROM dgcharge_app;'})
 [IO.File]::WriteAllLines((Join-Path $Backup 'rollback-grants.sql'),[string[]](@('BEGIN;',$guard)+$undo+@('COMMIT;')),$Utf8)
 [IO.File]::WriteAllLines((Join-Path $Backup 'apply-grants.sql'),[string[]](@('BEGIN;',$guard)+$grants+@('COMMIT;')),$Utf8)
 & $Psql -X -h 127.0.0.1 -p 5432 -U postgres -d dgcharge -W -v ON_ERROR_STOP=1 -f (Join-Path $Backup 'apply-grants.sql')
 if($LASTEXITCODE -ne 0){throw 'Grant migration failed'}
 Write-Host 'DGCHARGE_DM04_WRITE_INSTALL_PASS';Write-Host "BACKUP_PATH=$Backup";Write-Host "NEW_COLUMN_GRANTS=$($grants.Count)";Write-Host 'ROLE_PERMISSIONS_MODIFIED=false';Write-Host 'RUNTIME_VALIDATED=false'
}catch{foreach($f in $Files){Copy-Item -LiteralPath (Join-Path $Backup $f) -Destination (Join-Path $Root $f) -Force};Write-Host 'SOURCE_RESTORED=true';Write-Host "BACKUP_PATH=$Backup";Write-Host 'Rebuild API before restarting. If grant commit status is uncertain inspect rollback-grants.sql.';throw}
