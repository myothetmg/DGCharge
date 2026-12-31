param(
 [string]$Root = (Join-Path $PSScriptRoot '..\..'),
 [Parameter(Mandatory=$true)][string]$Identity,
 [Parameter(Mandatory=$true)][ValidateSet('ocpp1.6','ocpp2.0.1')][string]$Protocol,
 [int]$Port=3000,
 [int]$Evse=1,
 [int]$Connector=1
)
$ErrorActionPreference='Stop'
$Script=Join-Path $PSScriptRoot 'simulator.cjs'
$Root=(Resolve-Path -LiteralPath $Root).Path
if (!(Test-Path (Join-Path $Root 'apps\api\package.json'))) {throw 'API project missing'}
node --check $Script
if ($LASTEXITCODE -ne 0) {throw 'Syntax check failed'}
$Secret=Read-Host 'Existing simulator charger password' -AsSecureString
$Ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secret)
try {
 $Plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($Ptr)
 $Plain | & node $Script $Root $Identity $Protocol $Port $Evse $Connector
 if ($LASTEXITCODE -ne 0) {throw 'Simulator failed'}
} finally {
 [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Ptr)
 Remove-Variable Plain -ErrorAction SilentlyContinue
 $Secret.Dispose()
}
