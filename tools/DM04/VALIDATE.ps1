$ErrorActionPreference='Stop'
Push-Location 'D:\Projects\DGCharge\apps\api'
try{& npm.cmd run build;if($LASTEXITCODE -ne 0){throw 'API build failed'}}finally{Pop-Location}
Push-Location 'D:\Projects\DGCharge\apps\driver-mobile'
try{& node .\node_modules\typescript\bin\tsc --noEmit;if($LASTEXITCODE -ne 0){throw 'Mobile typecheck failed'}}finally{Pop-Location}
Write-Host 'TYPESCRIPT_PASS=true'
