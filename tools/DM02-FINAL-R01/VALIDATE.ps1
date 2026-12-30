$ErrorActionPreference='Stop'
Push-Location 'D:\Projects\DGCharge\apps\driver-mobile'
try { & node .\node_modules\typescript\bin\tsc --noEmit; if($LASTEXITCODE -ne 0){throw 'Mobile typecheck failed'};Write-Host 'TYPESCRIPT_PASS=true' } finally {Pop-Location}
