<#
  Farm ERP - first-time installation on Windows (no Docker).

  Prerequisites (normal Windows installers):
    1. Node.js 22 LTS or newer  - https://nodejs.org
    2. PostgreSQL 16 or newer   - https://www.postgresql.org/download/windows/
       (remember the password you choose for the "postgres" user during its setup)
    3. Google Drive for Desktop - https://www.google.com/drive/download/  (for backups)

  Run from the app folder:
    powershell -ExecutionPolicy Bypass -File scripts\windows\install.ps1
#>
. "$PSScriptRoot\common.ps1"
Set-Location $AppDir

# --- 1. Check prerequisites -------------------------------------------------
Write-Step "Checking Node.js"
$node = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $node) { throw "Node.js is not installed. Install Node.js 22 LTS from https://nodejs.org and run this script again." }
$nodeVersion = (& node --version).TrimStart('v')
if ([version]$nodeVersion -lt [version]'22.12.0') { throw "Node.js $nodeVersion is too old. Install Node.js 22 LTS or newer." }
Write-Host "    Node.js $nodeVersion"

Write-Step "Checking PostgreSQL"
$pgBin = Find-PgBin
Write-Host "    $pgBin"
$psql = Join-Path $pgBin 'psql.exe'

# --- 2. Create the database and its own login --------------------------------
if (Test-Path $EnvFile) {
  Write-Warn ".env already exists - keeping the existing database settings."
} else {
  Write-Step "Creating the farm database"
  $pgPassword = Read-Host "Enter the password of the PostgreSQL 'postgres' user (chosen when installing PostgreSQL)" -AsSecureString
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgPassword))

  # Stop right away if the password is wrong, instead of carrying on with a broken setup.
  & $psql -U postgres -h localhost -tAc "SELECT 1" | Out-Null
  if ($LASTEXITCODE -ne 0) { Remove-Item Env:\PGPASSWORD; throw "Could not connect to PostgreSQL as 'postgres'. Check the password and run the installer again." }

  $appPassword = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 32 | ForEach-Object { [char]$_ })
  $sessionSecret = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 48 | ForEach-Object { [char]$_ })

  $exists = & $psql -U postgres -h localhost -tAc "SELECT 1 FROM pg_roles WHERE rolname='farm_app'"
  if ($exists -ne '1') {
    & $psql -U postgres -h localhost -v ON_ERROR_STOP=1 -c "CREATE ROLE farm_app LOGIN CREATEDB PASSWORD '$appPassword';" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL command failed: CREATE ROLE farm_app" }
  } else {
    & $psql -U postgres -h localhost -v ON_ERROR_STOP=1 -c "ALTER ROLE farm_app LOGIN CREATEDB PASSWORD '$appPassword';" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL command failed: ALTER ROLE farm_app" }
  }
  $dbExists = & $psql -U postgres -h localhost -tAc "SELECT 1 FROM pg_database WHERE datname='farm_erp'"
  if ($dbExists -ne '1') {
    & $psql -U postgres -h localhost -v ON_ERROR_STOP=1 -c "CREATE DATABASE farm_erp OWNER farm_app ENCODING 'UTF8' TEMPLATE template0;" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL command failed: CREATE DATABASE farm_erp" }
  }
  Remove-Item Env:\PGPASSWORD

  # --- 3. Backup folder in Google Drive ---------------------------------------
  $defaultBackup = 'G:\My Drive\Farm ERP Backups'
  $backupDir = Read-Host "Folder for nightly backups (inside your Google Drive folder) [$defaultBackup]"
  if (-not $backupDir) { $backupDir = $defaultBackup }
  if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir -Force | Out-Null }

  $envLines = @(
    "DATABASE_URL=`"postgresql://farm_app:$appPassword@localhost:5432/farm_erp?schema=public`"",
    "SESSION_SECRET=`"$sessionSecret`"",
    "PORT=3000",
    "BACKUP_DIR=`"$backupDir`"",
    "STORAGE_DIR=`"$AppDir\storage`""
  )
  # UTF-8 without a byte-order mark: Windows PowerShell 5.1 adds one with -Encoding UTF8, and the app cannot read that.
  [IO.File]::WriteAllLines($EnvFile, [string[]]$envLines, (New-Object System.Text.UTF8Encoding $false))
  Write-Host "    Settings saved to .env (keep this file private)"
}

# --- 4. Install, migrate, build ---------------------------------------------
Write-Step "Installing application packages (a few minutes)"
& npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }

Write-Step "Creating database tables"
& npx prisma migrate deploy
if ($LASTEXITCODE -ne 0) { throw "Database migration failed" }

Write-Step "Building the application"
& npm run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }

New-Item -ItemType Directory -Path (Join-Path $AppDir 'storage') -Force | Out-Null

# --- 5. Start automatically with Windows and schedule backups ----------------
Write-Step "Registering automatic start and nightly backup"
$ps = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Seconds 0)

$startAction = New-ScheduledTaskAction -Execute $ps -WorkingDirectory $AppDir `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$AppDir\scripts\windows\start.ps1`""
Register-ScheduledTask -TaskName 'Farm ERP' -Action $startAction -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) `
  -Settings $settings -Description 'Runs the Farm ERP web application' -Force | Out-Null

$backupAction = New-ScheduledTaskAction -Execute $ps -WorkingDirectory $AppDir `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$AppDir\scripts\windows\backup.ps1`""
Register-ScheduledTask -TaskName 'Farm ERP Backup' -Action $backupAction -Trigger (New-ScheduledTaskTrigger -Daily -At '23:00') `
  -Settings $settings -Description 'Nightly Farm ERP database backup to Google Drive' -Force | Out-Null

$restoreAction = New-ScheduledTaskAction -Execute $ps -WorkingDirectory $AppDir `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$AppDir\scripts\windows\restore-test.ps1`""
Register-ScheduledTask -TaskName 'Farm ERP Restore Test' -Action $restoreAction `
  -Trigger (New-ScheduledTaskTrigger -Weekly -WeeksInterval 4 -DaysOfWeek Sunday -At '12:00') `
  -Settings $settings -Description 'Checks that the latest backup can be restored' -Force | Out-Null

Start-ScheduledTask -TaskName 'Farm ERP'
Write-Step "Waiting for the app to start"
$port = (Read-EnvFile)['PORT']; if (-not $port) { $port = '3000' }
for ($i = 0; $i -lt 30; $i++) {
  try { Invoke-WebRequest "http://localhost:$port/login" -UseBasicParsing -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep -Seconds 2 }
}
Start-Process "http://localhost:$port"
Write-Step "Done. Farm ERP is at http://localhost:$port (it starts automatically when you sign in to Windows)."
