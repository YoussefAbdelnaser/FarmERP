# Starts the Farm ERP web server. Run by the "Farm ERP" scheduled task at Windows sign-in.
. "$PSScriptRoot\common.ps1"
$ErrorActionPreference = 'Continue'  # Node writes warnings to stderr; they must not stop the server
Set-Location $AppDir
$port = (Read-EnvFile)['PORT']; if (-not $port) { $port = '3000' }
$env:NODE_ENV = 'production'
$log = Join-Path $LogDir ("app-{0:yyyy-MM}.log" -f (Get-Date))
# Listens on this computer only. To open it from a phone on the farm Wi-Fi later, change 127.0.0.1 to 0.0.0.0.
& cmd.exe /c "npx next start -p $port -H 127.0.0.1 >> `"$log`" 2>&1"
