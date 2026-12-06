# Starts the project's own MySQL server on port 3399.
# It uses the MySQL 8.0 program that is already installed, but keeps its data in .\db-data,
# so the MySQL80 Windows service (port 3306) and its databases are never touched.
$bin  = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe"
$data = Join-Path $PSScriptRoot "..\db-data" | Resolve-Path -ErrorAction SilentlyContinue
if (-not $data) {
    $data = Join-Path $PSScriptRoot "..\db-data"
    Write-Host "First run: creating an empty data folder at $data"
    Start-Process -Wait -WindowStyle Hidden -FilePath $bin -ArgumentList '--no-defaults', '--initialize-insecure', "--datadir=`"$data`""
}
if (Get-NetTCPConnection -LocalPort 3399 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host "MySQL is already running on port 3399."
    exit 0
}
Start-Process -WindowStyle Hidden -FilePath $bin -ArgumentList '--no-defaults', "--datadir=`"$data`"", '--port=3399', '--bind-address=127.0.0.1', '--mysqlx=OFF'
Start-Sleep -Seconds 5
if (Get-NetTCPConnection -LocalPort 3399 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host "MySQL is running on 127.0.0.1:3399"
} else {
    Write-Host "MySQL did not start. Check the .err file inside db-data."
    exit 1
}
