[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$status = Join-Path $repo 'tmp/supabase/demo-finance.status'
$log = Join-Path $repo 'tmp/supabase/demo-finance.log'
$node = Join-Path $repo 'tmp/supabase/node24/node_modules/node/bin/node.exe'
if (-not (Test-Path -LiteralPath $node)) { $node=(Get-Command node -ErrorAction Stop).Source }
$password = Read-Host 'Supabase database administrator password' -AsSecureString
Set-Content -LiteralPath $status -Value 'RUNNING'
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
    $env:DGCHARGE_SUPABASE_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    & $node (Join-Path $repo 'scripts/seed-demo-finance.cjs') 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) { throw 'Demo finance seeding failed; the database transaction was rolled back.' }
    Set-Content -LiteralPath $status -Value 'SUCCESS'
} catch {
    Set-Content -LiteralPath $status -Value 'FAILED'
    throw
} finally {
    Remove-Item Env:DGCHARGE_SUPABASE_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $password.Dispose()
}
