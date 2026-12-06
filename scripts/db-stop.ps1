# Stops only the project's MySQL (the one listening on port 3399), not the MySQL80 service.
$conn = Get-NetTCPConnection -LocalPort 3399 -State Listen -ErrorAction SilentlyContinue
if (-not $conn) { Write-Host "MySQL on port 3399 is not running."; exit 0 }
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqladmin.exe" --host=127.0.0.1 --port=3399 --user=root shutdown
Write-Host "Stopped MySQL on port 3399."
