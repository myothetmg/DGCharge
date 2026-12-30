$ErrorActionPreference='Stop';$base='http://127.0.0.1:3000/api/v1'
$r=Invoke-RestMethod "$base/health";if(!$r.success){throw 'Health failed'}
$r=Invoke-RestMethod "$base/auth/driver/identify" -Method Post -ContentType 'application/json' -Body '{"phone":"+959000000001"}'
if(!$r.success -or $r.data.action -ne 'login'){throw 'Existing driver resolution failed'}
Write-Host 'DGCHARGE_DM02_FINAL_BASIC_API_PASS';Write-Host 'OTP_RUNTIME_VALIDATED=false'
