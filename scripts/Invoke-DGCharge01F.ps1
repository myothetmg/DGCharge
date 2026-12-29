#requires -Version 5.1
# Interactive, Windows PowerShell 5.1. No execution-policy or credential changes.
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$root='D:\Projects\DGCharge'
$base='D:\DGCharge-Recovery\01F-20261226-235324'
$previous=Join-Path $base 'previous-release'
$bin='C:\Program Files\PostgreSQL\18\bin'
$node='D:\DGCharge-Tools\node24\node.exe'
$cluster=Join-Path $base 'isolated'
$bundle=Join-Path $base '01F-reviewed-main.sql'
$validation=Join-Path $root 'scripts\admin-01f-validate.sql'
$liveDb='dgcharge'
$livePort='5432'
$liveId='7721773128836526484'
$testId='7723666588793804348'
$oldSchema='31d5f2838e38ef378d9d29e7fe90a96787a4caecb11f8faa4d5fc98af08dfb93'
# The original cluster retains seven pre-existing CHECK expressions that pg_restore
# reprints with different casts. Use the accepted schema with those original lines.
$newSchema='84e5354ecedcfc41729d6633c13787958d6c6aea7c985ea50c0eedea2af7362f'
$bundleHash='8F33CDB911237884AF1DBD0B67A205A02816D7E284B4D3D4B65E607C614C6950'
$utf8=New-Object System.Text.UTF8Encoding($false,$true)
$work=Join-Path 'D:\DGCharge-Recovery' ('01F-release-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
$secret=$null
$testKey=$null
$startedCluster=$false
$paused=$false
$attempted=$false
$verified=$false
$failed=$false
$before=''
$lock=$null
$phase='preflight'
function Pass-Step([string]$Message){Write-Host "[PASS] $Message" -ForegroundColor Green}
function Require-Check([bool]$Condition,[string]$Message){if(!$Condition){throw $Message}}
function File-Digest([string]$File){(Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash}
function Write-PlainUtf8([string]$File,[string]$Text){
    [IO.File]::WriteAllText($File,$Text,$utf8)
    $bytes=[IO.File]::ReadAllBytes($File)
    Require-Check ($bytes.Length -gt 3 -and !($bytes[0] -eq 239 -and $bytes[1] -eq 187 -and $bytes[2] -eq 191)) 'Empty or BOM-prefixed file'
}
function Schema-Digest([string]$File){
    $text=[IO.File]::ReadAllText($File,$utf8).Replace([string][char]13,'')
    $text=$text -creplace '(?m)^\\(?:un)?restrict [a-zA-Z0-9]+$',''
    $sha=[Security.Cryptography.SHA256]::Create()
    try{[BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($text))).Replace('-','')}finally{$sha.Dispose()}
}
# All arguments here are fixed switches, generated local paths, or internal SQL.
# No shell, no password file, no persistent PGPASSWORD, and no password in argv.
function Invoke-PgTool([string]$Tool,[string[]]$Arguments,[switch]$TestCluster,[switch]$Offline){
    $si=New-Object System.Diagnostics.ProcessStartInfo
    $si.FileName=Join-Path $bin ($Tool+'.exe')
    $si.WorkingDirectory=$root
    $si.UseShellExecute=$false
    $si.CreateNoWindow=$true
    $si.RedirectStandardOutput=$true
    $si.RedirectStandardError=$true
    $si.Arguments=($Arguments | ForEach-Object {
        if($_.Contains('"') -or $_.EndsWith('\')){throw 'Unexpected argument'}
        '"'+$_+'"'
    }) -join ' '
    foreach($k in @($si.EnvironmentVariables.Keys)){if($k -like 'PG*'){$si.EnvironmentVariables.Remove($k)}}
    $si.EnvironmentVariables['PGCLIENTENCODING']='UTF8'
    $si.EnvironmentVariables['PGCONNECT_TIMEOUT']='8'
    $si.EnvironmentVariables['PGHOST']='127.0.0.1'
    $si.EnvironmentVariables['PGUSER']='postgres'
    $si.EnvironmentVariables['PGPORT']=if($TestCluster){'56183'}else{$livePort}
    $si.EnvironmentVariables['PGDATABASE']=if($TestCluster){'postgres'}else{$liveDb}
    $proc=New-Object System.Diagnostics.Process
    $proc.StartInfo=$si
    try{
        $ptr=[IntPtr]::Zero
        try{
            if(!$Offline){
                if($TestCluster){$si.EnvironmentVariables['PGPASSWORD']=$testKey}
                else{
                    $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
                    $si.EnvironmentVariables['PGPASSWORD']=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
                }
            }
            [void]$proc.Start()
        }finally{
            $si.EnvironmentVariables.Remove('PGPASSWORD')
            if($ptr -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
        }
        $outTask=$proc.StandardOutput.ReadToEndAsync()
        $errTask=$proc.StandardError.ReadToEndAsync()
        $proc.WaitForExit()
        $output=$outTask.GetAwaiter().GetResult()
        $errText=$errTask.GetAwaiter().GetResult()
        if($proc.ExitCode -ne 0){
            $cause=($errText -split '\r?\n' | Where-Object {$_ -match 'ERROR:|FATAL:|error:'} | Select-Object -First 1)
            if($cause -match 'password|secret|token|key material'){$cause='Authentication or sensitive operation failed'}
            throw "$Tool exited $($proc.ExitCode). $cause"
        }
        return $output.Trim()
    }finally{$proc.Dispose()}
}
function Read-Sql([string]$Sql,[string]$Database=$liveDb,[switch]$TestCluster){
    Invoke-PgTool 'psql' @('-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d',$Database,'-c',$Sql) -TestCluster:$TestCluster
}
function Get-IdentityState {
    Read-Sql "SELECT system_identifier::text||':'||current_database()||':'||host(inet_server_addr())||':'||inet_server_port()||':'||(current_setting('server_version_num')::int/10000)||':'||pg_is_in_recovery()::text FROM pg_control_system()"
}
function Get-ArchiveCounts([string]$Database=$liveDb,[switch]$TestCluster){
    Read-Sql "SELECT concat_ws(':',(SELECT count(*) FROM public.users),(SELECT count(*) FROM public.roles),(SELECT count(*) FROM public.payments),(SELECT count(*) FROM public.wallet_transactions),(SELECT count(*) FROM public.user_sessions),(SELECT count(*) FROM public.user_station_assignments),(SELECT count(*) FROM public.role_permissions),(SELECT count(*) FROM public.user_roles))" $Database -TestCluster:$TestCluster
}
function Get-LiveSchema([string]$Label){
    $file=Join-Path $work ($Label+'.sql')
    [void](Invoke-PgTool 'pg_dump' @('-w','--schema-only','-E','UTF8','-f',$file))
    Schema-Digest $file
}
function Get-ReleaseState([string]$Label){
    Require-Check ((Get-IdentityState) -eq "$($liveId):$($liveDb):127.0.0.1:$($livePort):18:false") 'Wrong cluster, database, host, port, version or standby'
    $schema=Get-LiveSchema $Label
    $defs=Read-Sql "SELECT concat_ws(':',count(*),count(*) FILTER(WHERE permission_code IN ('cash.report','cash.verify'))) FROM public.permissions"
    if($before -and (Get-ArchiveCounts) -ne $before){throw 'Protected row counts changed. Investigate before restart.'}
    if($schema -eq $oldSchema -and $defs -eq '60:0'){return 'baseline'}
    if($schema -eq $newSchema -and $defs -eq '62:2'){
        [void](Invoke-PgTool 'psql' @('-X','-w','-v','ON_ERROR_STOP=1','-f',$validation))
        return 'accepted'
    }
    throw 'Unknown or partially applied release. API must remain paused for investigation.'
}
function Stop-VerificationCluster {
    if($script:startedCluster){
        & "$bin\pg_ctl.exe" -D $cluster -m smart -w -t 60 stop
        if($LASTEXITCODE -ne 0){throw 'Isolated cluster did not stop cleanly'}
        $script:startedCluster=$false
    }
}
function Confirm-Backup([string]$Archive){
    $sum=File-Digest $Archive
    $toc=Invoke-PgTool 'pg_restore' @('-l',$Archive) -Offline
    Require-Check ($toc -match 'TABLE DATA public users ' -and $toc -match 'TABLE DATA public wallet_transactions ') 'Archive lacks required table data'
    $schema=Join-Path $work 'schema.sql'
    [void](Invoke-PgTool 'pg_restore' @('--schema-only','-f',$schema,$Archive) -Offline)
    Require-Check ((Schema-Digest $schema) -eq $oldSchema) 'Archive schema drift'
    $testDb='restore01f_'+(Get-Date -Format 'yyyyMMddHHmmssfff')
    [void](Invoke-PgTool 'createdb' @('-w','-T','template0',$testDb) -TestCluster)
    [void](Invoke-PgTool 'pg_restore' @('-w','-e','-d',$testDb,$Archive) -TestCluster)
    Require-Check ((Get-ArchiveCounts $testDb -TestCluster) -eq $before) 'Restored database row counts differ'
    Require-Check ((Read-Sql 'SELECT count(*) FROM public.permissions' $testDb -TestCluster) -eq '60') 'Restored permission count differs'
    Require-Check ((File-Digest $Archive) -eq $sum) 'Archive checksum changed'
    Write-PlainUtf8 (Join-Path $work 'verification.txt') ("Restored database $testDb"+[Environment]::NewLine+"database.dump $sum"+[Environment]::NewLine+"schema.sql $(File-Digest $schema)")
    Pass-Step "Full restore, schema, counts and SHA-256 verified. Archive $sum"
}
function Get-ApiOwner {
    $owners=@(Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique)
    Require-Check ($owners.Count -eq 1) 'Expected exactly one DGCharge listener on port 3000'
    $app=Get-CimInstance Win32_Process -Filter "ProcessId=$($owners[0])"
    $health=Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/v1/health' -TimeoutSec 5
    $page=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/admin/users' -TimeoutSec 5
    Require-Check ($app.ExecutablePath -eq $node -and $app.CommandLine -match 'dist[\\/]main\.js' -and $health.data.service -eq 'dgcharge-api' -and $page.Content.Trim() -eq [IO.File]::ReadAllText((Join-Path $previous 'apps\admin\dist\index.html')).Trim()) 'Could not verify previous API identity. No process stopped.'
    return $app.ProcessId
}
function Start-ReleaseApi([string]$Release){
    $apiRoot=Join-Path $Release 'apps\api'
    Require-Check (!(Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue)) 'Port 3000 is occupied. Refusing to replace another process.'
    $log=Join-Path $work 'api'
    $server=Start-Process -FilePath $node -ArgumentList '--env-file=D:\Projects\DGCharge\.env dist/main.js' -WorkingDirectory $apiRoot -WindowStyle Hidden -RedirectStandardOutput "$log.out.log" -RedirectStandardError "$log.err.log" -PassThru
    for($i=0;$i -lt 30;$i++){
        Start-Sleep -Seconds 1
        if($server.HasExited){throw 'API exited. Inspect the recovery logs.'}
        try{
            $health=Invoke-RestMethod 'http://127.0.0.1:3000/api/v1/health/database' -TimeoutSec 3
            $page=Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:3000/admin/users' -TimeoutSec 3
            $owners=@(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction Stop | Select-Object -ExpandProperty OwningProcess)
            if($owners -contains $server.Id -and $health.data.schema_ready -and $page.Content.Trim() -eq [IO.File]::ReadAllText((Join-Path $Release 'apps\admin\dist\index.html')).Trim()){
                Pass-Step "API database health and UI verified on port 3000, PID $($server.Id), release $Release"
                return
            }
        }catch{continue}
    }
    throw 'API startup or release verification timed out. Check the recovery logs.'
}
try{
    $lock=[IO.File]::Open((Join-Path $base '01F-release.lock'),[IO.FileMode]::OpenOrCreate,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
    [void](New-Item -ItemType Directory -Path $work)
    Write-Host "Recovery folder: $work"
    foreach($release in @($root,$previous)){
        foreach($item in @('apps\api\dist\main.js','apps\admin\dist\index.html')){
            Require-Check (Test-Path -LiteralPath (Join-Path $release $item) -PathType Leaf) "Missing $release\$item"
        }
    }
    Require-Check ((File-Digest $bundle) -eq $bundleHash) 'Approved bundle checksum mismatch'
    Require-Check ((File-Digest $validation) -eq '6AA6C5C307D1451A4C99CB8FF7FD3FF637414412F876E3B95CF983490C6BE949') 'Validation SQL hash mismatch'
    $approved=[IO.File]::ReadAllText($bundle,$utf8)
    Require-Check ($approved.StartsWith('\set ON_ERROR_STOP on') -and [regex]::Matches($approved,'(?m)^BEGIN;\r?$').Count -eq 1 -and [regex]::Matches($approved,'(?m)^COMMIT;\r?$').Count -eq 1 -and $approved.TrimEnd().EndsWith('COMMIT;')) 'Unexpected transaction boundaries'
    Require-Check ((File-Digest (Join-Path $root 'database\migrations\001_administration.sql')) -eq '43398AABDAAEC01B2118A6057974364CBF76E1B390CC834EF02741DD13DBA81A') 'Migration 001 drift'
    Require-Check ((File-Digest (Join-Path $root 'database\migrations\002_cash_permissions.sql')) -eq '5CFB1A412EAAAE278F178964A9F955FDBF03CBB50714687FAB7FA0FFE54075C4') 'Migration 002 drift'
    Require-Check ((File-Digest (Join-Path $root 'database\migrations\003_signed_replay_and_scope.sql')) -eq '4AAD9A72AEC7838A2FC1B74BE51A45924648C220EC56B27A121F345F27F55FC9') 'Migration 003 drift'
    $secret=Read-Host 'PostgreSQL administrator password (local only)' -AsSecureString
    Require-Check ($secret.Length -gt 0) 'Password was empty'
    $state=Get-ReleaseState 'preflight'
    Require-Check ($state -eq 'baseline') 'Release already installed. No migration executed.'
    Pass-Step 'Verified primary cluster, schema, migration hash and unmigrated state'
    $owner=Get-ApiOwner
    $testKey=[IO.File]::ReadAllText((Join-Path $base 'test-password')).Trim()
    Require-Check ($testKey.Length -gt 0 -and !(Test-Path -LiteralPath (Join-Path $cluster 'postmaster.pid'))) 'Isolated restore cluster unavailable or already in use'
    & "$bin\pg_ctl.exe" -D $cluster -l (Join-Path $work 'restore-server.log') -o '-p 56183 -h 127.0.0.1' -w -t 60 start
    if($LASTEXITCODE -ne 0){throw 'Isolated cluster startup failed'}
    $startedCluster=$true
    $isolatedId=Read-Sql "SELECT system_identifier::text||':'||inet_server_port() FROM pg_control_system()" 'postgres' -TestCluster
    Require-Check ($isolatedId -eq "$($testId):56183") 'Wrong isolated cluster'
    $phase='pause API'
    Require-Check ((Get-ApiOwner) -eq $owner) 'API process changed'
    Stop-Process -Id $owner -ErrorAction Stop
    $paused=$true
    Wait-Process -Id $owner -Timeout 15 -ErrorAction SilentlyContinue
    Require-Check (!(Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) 'API still listening'
    Pass-Step 'Previous API paused'
    $phase='backup and restore'
    $snapshot=Read-Sql 'SELECT pg_current_snapshot()::text'
    Require-Check ($snapshot -match '^\d+:\d+:$') 'Transactions in progress. Pause other writers.'
    $before=Get-ArchiveCounts
    $archive=Join-Path $work 'database.dump'
    [void](Invoke-PgTool 'pg_dump' @('-w','-Fc','-E','UTF8','-f',$archive))
    Require-Check ((Get-Item -LiteralPath $archive).Length -gt 0) 'Empty backup'
    Confirm-Backup $archive
    Stop-VerificationCluster
    $phase='transaction guard'
    Require-Check ((Read-Sql 'SELECT pg_current_snapshot()::text') -eq $snapshot) 'Intervening transaction. Backup no longer current.'
    $guard=@'
DO $guard$
BEGIN
 IF (SELECT system_identifier::text FROM pg_control_system()) <> '__ID__'
 OR pg_is_in_recovery() OR pg_current_snapshot()::text <> '__SNAP__'
 THEN RAISE EXCEPTION 'Database identity or transaction snapshot changed'; END IF;
END $guard$;
'@
    $guard=$guard.Replace('__ID__',$liveId).Replace('__SNAP__',$snapshot)
    $checks=[IO.File]::ReadAllText($validation,$utf8)
    $verify=[regex]::Match($checks,'(?s)DO \$checks\$.*?END \$checks\$;')
    Require-Check $verify.Success 'Missing security assertions'
    $inputFile=Join-Path $work 'guarded.sql'
    $sql=$approved.Insert($approved.LastIndexOf('COMMIT;'),$verify.Value+[Environment]::NewLine)
    $sql=$sql.Insert($sql.IndexOf('BEGIN;')+6,[Environment]::NewLine+$guard)
    Write-PlainUtf8 $inputFile $sql
    Require-Check ([IO.File]::ReadAllText($inputFile,$utf8) -ceq $sql) 'Generated SQL differs'
    Pass-Step 'UTF-8 without BOM. Single approved transaction plus identity, snapshot and security assertions.'
    $phase='migration'
    Require-Check ((File-Digest $bundle) -eq $bundleHash -and (File-Digest $validation) -eq '6AA6C5C307D1451A4C99CB8FF7FD3FF637414412F876E3B95CF983490C6BE949') 'Approved inputs changed'
    $attempted=$true
    [void](Invoke-PgTool 'psql' @('-X','-w','-v','ON_ERROR_STOP=1','-f',$inputFile))
    $phase='post-commit verification'
    Require-Check ((Get-ReleaseState 'committed') -eq 'accepted') 'Expected complete migration'
    $verified=$true
    Pass-Step 'Complete accepted schema, counts, scope guard, IAM ownership, PUBLIC revocation and replay checks'
}catch{
    $failed=$true
    Write-Host "[FAIL] $phase - $($_.Exception.Message)" -ForegroundColor Red
}finally{
    try{Stop-VerificationCluster}catch{$failed=$true;Write-Host "[FAIL] $($_.Exception.Message)" -ForegroundColor Red}
    if($paused){
        try{
            if($verified){$state='accepted'}
            elseif(!$attempted){
                # No migration SQL was sent. A failed backup cannot have partially applied this bundle.
                $state='baseline'
                Pass-Step 'No migration SQL submitted'
            }else{
                $state=Get-ReleaseState 'reconciled'
                Pass-Step "Reconnected and verified $state state. No partial migration."
            }
            if($state -eq 'accepted'){Start-ReleaseApi $root}
            elseif($state -eq 'baseline'){Start-ReleaseApi $previous}
            else{throw 'Unverified database state'}
        }catch{
            $failed=$true
            Write-Host "[FAIL] Automatic recovery unsafe or unavailable. Check database and API before retrying. $($_.Exception.Message)" -ForegroundColor Red
        }
    }
    if($secret){$secret.Dispose()}
    $testKey=$null
    if($lock){$lock.Dispose()}
}
if($failed){throw "FAIL - review $work before retrying"}
Pass-Step 'Batch 01F migration and API restart complete'
