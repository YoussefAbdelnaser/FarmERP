<#
  Installs a new version (e.g. the next phase). Copy the new files over the app folder first
  (keep your .env, storage and logs folders), then run:
    powershell -ExecutionPolicy Bypass -File scripts\windows\update.ps1
  A backup is taken before anything changes.
#>
. "$PSScriptRoot\common.ps1"
Set-Location $AppDir
Write-Step "Backing up before the update"
& "$PSScriptRoot\backup.ps1"
Write-Step "Stopping Farm ERP"
& "$PSScriptRoot\stop.ps1"
Write-Step "Installing packages"
& npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
Write-Step "Updating database tables"
& npx prisma migrate deploy; if ($LASTEXITCODE -ne 0) { throw "Database migration failed - your backup is in the backup folder" }
Write-Step "Building"
& npm run build; if ($LASTEXITCODE -ne 0) { throw "Build failed" }
Write-Step "Starting Farm ERP"
$port = (Read-EnvFile)['PORT']; if (-not $port) { $port = '3000' }
function Test-FarmErp { try { $null = Invoke-WebRequest -Uri "http://127.0.0.1:$port/login" -UseBasicParsing -TimeoutSec 5; return $true } catch { return $false } }
# The task can still be marked Running after stop.ps1; reset it before starting.
# Start up to 3 times and require the app to still answer 15 seconds later, because a start
# right after an update has been seen to be interrupted (task exit 0xC000013A).
$up = $false
for ($attempt = 1; $attempt -le 3 -and -not $up; $attempt++) {
  Stop-ScheduledTask -TaskName 'Farm ERP' -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
  if ($attempt -lt 3) {
    Start-ScheduledTask -TaskName 'Farm ERP' -ErrorAction SilentlyContinue
  } else {
    Write-Host "Scheduled task did not keep the app running; starting it directly."
    Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -WorkingDirectory $AppDir `
      -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "$PSScriptRoot\start.ps1")
  }
  for ($i = 0; $i -lt 30 -and -not (Test-FarmErp); $i++) { Start-Sleep -Seconds 2 }
  Start-Sleep -Seconds 15
  $up = Test-FarmErp
  if (-not $up) { Write-Host "Start attempt $attempt did not stay up; retrying." }
}
if (-not $up) { throw "Farm ERP did not start. See the latest file in the logs folder." }
Write-Step "Updated and running. Open http://localhost:$port"
