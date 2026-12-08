# Stops the running Farm ERP web server.
Stop-ScheduledTask -TaskName 'Farm ERP' -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object { $_.CommandLine -match 'next' -and $_.CommandLine -match 'start' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Write-Host "Farm ERP stopped."
