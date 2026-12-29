[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$repo=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$status=Join-Path $repo 'tmp/supabase/infrastructure-permissions.status'
$log=Join-Path $repo 'tmp/supabase/infrastructure-permissions.log'
$node=Join-Path $repo 'tmp/supabase/node24/node_modules/node/bin/node.exe'
if(-not (Test-Path -LiteralPath $node)) {$node=(Get-Command node -ErrorAction Stop).Source}
$password=Read-Host 'Supabase database administrator password' -AsSecureString
Set-Content -LiteralPath $status -Value 'RUNNING'
$pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
    $env:DGCHARGE_SUPABASE_ADMIN_PASSWORD=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    & $node (Join-Path $repo 'scripts/apply-infrastructure-permissions.cjs') 2>&1 | Tee-Object -FilePath $log
    if($LASTEXITCODE -ne 0){throw 'Infrastructure permission migration failed; see the migration status log.'}
    Set-Content -LiteralPath $status -Value 'SUCCESS'
} catch {
    Set-Content -LiteralPath $status -Value 'FAILED'
    throw
} finally {
    Remove-Item Env:DGCHARGE_SUPABASE_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $password.Dispose()
}
