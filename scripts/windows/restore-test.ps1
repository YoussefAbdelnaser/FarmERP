<#
  Proves the latest backup can be restored: restores it into a temporary database,
  checks the key tables, then drops the temporary database. Your real data is not touched.
#>
. "$PSScriptRoot\common.ps1"
$vars = Read-EnvFile
$db = Get-DbSettings
$bin = Find-PgBin
$log = Join-Path $LogDir 'backup.log'
$latest = Get-ChildItem $vars['BACKUP_DIR'] -Filter 'farm_erp_*.dump' | Sort-Object Name -Descending | Select-Object -First 1
if (-not $latest) { Add-Content $log ("{0:u} RESTORE TEST FAILED no backup found" -f (Get-Date)); throw "No backup found" }

$testDb = 'farm_erp_restore_test'
$env:PGPASSWORD = $db.Password
try {
  & (Join-Path $bin 'psql.exe') -h $db.Host -p $db.Port -U $db.User -d postgres -c "DROP DATABASE IF EXISTS $testDb;" | Out-Null
  & (Join-Path $bin 'psql.exe') -h $db.Host -p $db.Port -U $db.User -d postgres -c "CREATE DATABASE $testDb;" | Out-Null
  & (Join-Path $bin 'pg_restore.exe') -h $db.Host -p $db.Port -U $db.User -d $testDb --no-owner $latest.FullName
  if ($LASTEXITCODE -ne 0) { throw "pg_restore exited with code $LASTEXITCODE" }
  $counts = & (Join-Path $bin 'psql.exe') -h $db.Host -p $db.Port -U $db.User -d $testDb -tAc `
    "SELECT (SELECT count(*) FROM accounts) || ' accounts, ' || (SELECT count(*) FROM journal_entries) || ' journal entries, ' || (SELECT count(*) FROM animals) || ' animals'"
  Add-Content $log ("{0:u} RESTORE TEST OK {1}: {2}" -f (Get-Date), $latest.Name, $counts)
} catch {
  Add-Content $log ("{0:u} RESTORE TEST FAILED {1}: {2}" -f (Get-Date), $latest.Name, $_.Exception.Message)
  throw
} finally {
  & (Join-Path $bin 'psql.exe') -h $db.Host -p $db.Port -U $db.User -d postgres -c "DROP DATABASE IF EXISTS $testDb;" | Out-Null
  Remove-Item Env:\PGPASSWORD -ErrorAction SilentlyContinue
}
