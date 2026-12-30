$ErrorActionPreference = "Stop"

& {
    $env:OCPP_GATEWAY_ENABLED = "true"
    $env:OCPP_SIMULATOR_ENABLED = "true"
    $env:HOST = "127.0.0.1"
    $env:PORT = "3000"
    $env:NODE_ENV = "development"

    Set-Location "D:\Projects\DGCharge\apps\api"

    Write-Host "OCPP_GATEWAY_ENABLED=true"
    Write-Host "OCPP_SIMULATOR_ENABLED=true"
    Write-Host "Starting DGCharge development API..."

    & node "D:\Projects\DGCharge\apps\api\dist\main.js"
}
