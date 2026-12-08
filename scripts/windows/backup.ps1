<#
  Nightly backup: dumps the database (and uploaded files) into the Google Drive folder set in .env (BACKUP_DIR).
  Keeps the last 30 daily backups plus the first backup of each month for 12 months.
#>
. "$PSScriptRoot\common.ps1"
$vars = Read-EnvFile
$backupDir = $vars['BACKUP_DIR']
if (-not $backupDir) { throw "BACKUP_DIR is not set in .env" }
if (-not (Test-Path $backupDir)) { New-Item -ItemType Directory -Path $backupDir -Force | Out-Null }

$db = Get-DbSettings
$pgDump = Join-Path (Find-PgBin) 'pg_dump.exe'
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$target = Join-Path $backupDir "farm_erp_$stamp.dump"
$log = Join-Path $LogDir 'backup.log'

try {
  $env:PGPASSWORD = $db.Password
  & $pgDump -h $db.Host -p $db.Port -U $db.User -d $db.Database -F c -Z 6 -f $target
  if ($LASTEXITCODE -ne 0) { throw "pg_dump exited with code $LASTEXITCODE" }
  Remove-Item Env:\PGPASSWORD

  $storage = $vars['STORAGE_DIR']
  if ($storage -and (Test-Path $storage) -and (Get-ChildItem $storage -Recurse -File | Select-Object -First 1)) {
    Compress-Archive -Path (Join-Path $storage '*') -DestinationPath (Join-Path $backupDir "farm_files_$stamp.zip") -Force
  }

  # Retention: 30 newest + the first backup of each of the last 12 months.
  $all = Get-ChildItem $backupDir -Filter 'farm_erp_*.dump' | Sort-Object Name -Descending
  $keep = @{}
  $all | Select-Object -First 30 | ForEach-Object { $keep[$_.Name] = $true }
  $all | Group-Object { $_.Name.Substring(9, 7) } | Sort-Object Name -Descending | Select-Object -First 12 |
    ForEach-Object { $keep[($_.Group | Sort-Object Name | Select-Object -First 1).Name] = $true }
  foreach ($f in $all) {
    if (-not $keep.ContainsKey($f.Name)) {
      Remove-Item $f.FullName
      $zip = Join-Path $backupDir ($f.Name -replace '^farm_erp_', 'farm_files_' -replace '\.dump$', '.zip')
      if (Test-Path $zip) { Remove-Item $zip }
    }
  }
  $size = [math]::Round((Get-Item $target).Length / 1MB, 2)
  Add-Content $log ("{0:u} OK {1} ({2} MB)" -f (Get-Date), $target, $size)
} catch {
  Add-Content $log ("{0:u} FAILED {1}" -f (Get-Date), $_.Exception.Message)
  throw
}
