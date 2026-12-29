$dgRuntime = "D:\DGCharge-Tools\node24"

if (-not (Test-Path "$dgRuntime\node.exe")) {
    throw "DGCharge Node.js 24 runtime not found."
}

$env:Path = "$dgRuntime;" + (
    (
        $env:Path -split ";" |
        Where-Object {
            $_.TrimEnd("\") -ine $dgRuntime
        }
    ) -join ";"
)

$dgVersion = (& node --version).Trim()

if ($dgVersion -notmatch '^v24\.') {
    throw "DGCharge runtime activation failed."
}

Set-Location "D:\Projects\DGCharge"

Write-Host "DGCharge Node.js runtime activated."
Write-Host "NODE=$dgVersion"
Write-Host "NPM=$(& npm.cmd --version)"
