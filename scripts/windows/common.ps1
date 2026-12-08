# Shared helpers for the Farm ERP Windows scripts. Compatible with Windows PowerShell 5.1.
$ErrorActionPreference = 'Stop'
$AppDir = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$EnvFile = Join-Path $AppDir '.env'
$LogDir = Join-Path $AppDir 'logs'
if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir | Out-Null }

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "!!  $msg" -ForegroundColor Yellow }

function Read-EnvFile {
  $vars = @{}
  if (Test-Path $EnvFile) {
    foreach ($raw in Get-Content $EnvFile) {
      $line = $raw.TrimStart([char]0xFEFF)  # tolerate a byte-order mark
      if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$') { $vars[$Matches[1]] = $Matches[2] }
    }
  }
  return $vars
}

# Returns @{ Host; Port; User; Password; Database } parsed from DATABASE_URL
function Get-DbSettings {
  $vars = Read-EnvFile
  $url = $vars['DATABASE_URL']
  if (-not $url) { throw "DATABASE_URL is missing from $EnvFile. Run install.ps1 first." }
  if ($url -notmatch '^postgresql://([^:]+):([^@]+)@([^:/]+):(\d+)/([^?]+)') { throw "Cannot read DATABASE_URL" }
  return @{
    User = [uri]::UnescapeDataString($Matches[1]); Password = [uri]::UnescapeDataString($Matches[2])
    Host = $Matches[3]; Port = $Matches[4]; Database = $Matches[5]
  }
}

# Finds the PostgreSQL bin folder (psql.exe, pg_dump.exe, pg_restore.exe).
function Find-PgBin {
  $cmd = Get-Command psql.exe -ErrorAction SilentlyContinue
  if ($cmd) { return (Split-Path $cmd.Source) }
  $roots = @("$env:ProgramFiles\PostgreSQL", "${env:ProgramFiles(x86)}\PostgreSQL")
  foreach ($root in $roots) {
    if (Test-Path $root) {
      $dir = Get-ChildItem $root -Directory | Sort-Object { [int]($_.Name -replace '\D', '0') } -Descending |
        Where-Object { Test-Path (Join-Path $_.FullName 'bin\psql.exe') } | Select-Object -First 1
      if ($dir) { return (Join-Path $dir.FullName 'bin') }
    }
  }
  throw "PostgreSQL was not found. Install PostgreSQL 16 or newer from https://www.postgresql.org/download/windows/"
}
