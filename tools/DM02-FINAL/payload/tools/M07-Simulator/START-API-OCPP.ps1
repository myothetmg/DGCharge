$ErrorActionPreference = "Stop"

& {
    $env:OCPP_GATEWAY_ENABLED = "true"
    $env:OCPP_SIMULATOR_ENABLED = "true"
    $env:HOST = "127.0.0.1"
    $env:PORT = "3000"
    $env:NODE_ENV = "development"

    Set-Location "D:\Projects\DGCharge"
    $env:CORS_ORIGINS = & node -e "const fs=require('node:fs');const u=require('node:util');process.stdout.write(u.parseEnv(fs.readFileSync('.env','utf8')).CORS_ORIGINS||'');"
    if ($LASTEXITCODE -ne 0 -or !$env:CORS_ORIGINS) { throw "CORS configuration missing" }
    Set-Location "D:\Projects\DGCharge\apps\api"

    Write-Host "OCPP_GATEWAY_ENABLED=true"
    Write-Host "OCPP_SIMULATOR_ENABLED=true"
    Write-Host "Starting DGCharge development API..."

    & node "D:\Projects\DGCharge\apps\api\dist\main.js"
}
