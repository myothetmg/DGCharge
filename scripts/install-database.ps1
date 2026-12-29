$ErrorActionPreference = "Stop"
$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
$sql = Join-Path $PSScriptRoot "..\database\DGCharge_Complete_Database_Draft.sql"
& $psql -U postgres -h localhost -p 5432 -d dgcharge -v ON_ERROR_STOP=1 -f $sql
if ($LASTEXITCODE -ne 0) { throw "Schema installation failed" }
