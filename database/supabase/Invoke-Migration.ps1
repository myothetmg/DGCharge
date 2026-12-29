[CmdletBinding()]
param(
    [string]$CertificatePath
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$generated = Join-Path $repo 'tmp/supabase/full-migration'
if (-not $CertificatePath) {
    $CertificatePath = Join-Path $repo 'tmp/supabase/supabase-ca.crt'
}
$certificate = (Resolve-Path -LiteralPath $CertificatePath).Path
$generated = (Resolve-Path -LiteralPath $generated).Path

foreach ($file in @('02_schema.sql', '03_reference_data.sql')) {
    if (-not (Test-Path -LiteralPath (Join-Path $generated $file) -PathType Leaf)) {
        throw "Missing generated migration file $file"
    }
}

$connection = 'host=aws-1-eu-west-1.pooler.supabase.com port=5432 dbname=postgres user=postgres.yjcweccxqyoqetwwztdv sslmode=verify-full sslrootcert=/cert/ca.crt connect_timeout=15'

Write-Host 'Connecting to dgcharge-demo. psql will prompt for the Supabase database password.'
& docker run --rm -it `
    --mount "type=bind,source=$PSScriptRoot,target=/migration,readonly" `
    --mount "type=bind,source=$generated,target=/generated,readonly" `
    --mount "type=bind,source=$certificate,target=/cert/ca.crt,readonly" `
    --entrypoint psql postgis/postgis:17-3.5 `
    -X -W -v ON_ERROR_STOP=1 --single-transaction --dbname $connection `
    -f /migration/01_prepare_target.sql `
    -f /generated/02_schema.sql `
    -f /generated/03_reference_data.sql `
    -f /migration/04_validate_schema.sql

if ($LASTEXITCODE -ne 0) {
    throw 'The migration command failed. Review the psql error before retrying.'
}
Write-Host 'Database schema and reference data migrated successfully.'
