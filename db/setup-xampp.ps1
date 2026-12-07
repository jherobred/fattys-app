# Fatty's database: one-step setup on any Windows PC with (or without) XAMPP.
# Run in PowerShell (as Administrator if XAMPP must be installed):
#   irm https://raw.githubusercontent.com/jherobred/fattys-app/main/db/setup-xampp.ps1 | iex
# Everything it changes stays on THIS computer: it installs XAMPP if missing, downloads the
# two SQL files to C:\fattys, sets XAMPP's port and strict mode, builds fattys_db, and opens MySQL.

$ErrorActionPreference = 'Stop'
$repo = 'https://raw.githubusercontent.com/jherobred/fattys-app/main/db'

# 1. Find XAMPP, or install it
$X = @('C:\xampp', 'D:\xampp', 'E:\xampp', "$env:ProgramFiles\xampp") | Where-Object { Test-Path "$_\mysql\bin\mysqld.exe" } | Select-Object -First 1
if (-not $X) {
    Write-Host 'XAMPP not found. Installing XAMPP 8.2 with winget (a few minutes)...'
    winget install --id ApacheFriends.Xampp.8.2 -e --accept-package-agreements --accept-source-agreements
    $X = @('C:\xampp', 'D:\xampp') | Where-Object { Test-Path "$_\mysql\bin\mysqld.exe" } | Select-Object -First 1
    if (-not $X) { throw 'XAMPP install did not finish. Install it from https://www.apachefriends.org and run this again.' }
}
Write-Host "XAMPP folder: $X"
$bin = "$X\mysql\bin"; $ini = "$bin\my.ini"

# 2. Download the database files
New-Item -ItemType Directory -Force C:\fattys | Out-Null
Invoke-WebRequest "$repo/schema.sql" -OutFile C:\fattys\schema.sql -UseBasicParsing
Invoke-WebRequest "$repo/seed-data.sql" -OutFile C:\fattys\seed-data.sql -UseBasicParsing
Write-Host 'Downloaded schema.sql and seed-data.sql to C:\fattys'

# 3. Pick the port: 3306 unless another (non-XAMPP) MySQL already uses it
$running = Get-Process mysqld -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$X*" }
$port = 3306
if (-not $running) {
    $busy = Get-NetTCPConnection -LocalPort 3306 -State Listen -ErrorAction SilentlyContinue
    if ($busy) { $port = 3307 }
} else {
    $port = [int]((Select-String -Path $ini -Pattern '^port=(\d+)' | Select-Object -First 1).Matches.Groups[1].Value)
}

# 4. Back up my.ini once, then set the port and strict mode (this PC only)
if (-not (Test-Path "$ini.fattys-backup")) { Copy-Item $ini "$ini.fattys-backup" }
$strict = 'sql_mode=STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'
$text = Get-Content $ini
$text = $text -replace '^port=\d+', "port=$port" -replace '^sql_mode=.*', $strict
if (-not ($text -match '^sql_mode=')) { $text = $text -replace '^\[mysqld\]$', "[mysqld]`r`n$strict" }
Set-Content -Path $ini -Value $text -Encoding ascii

# 5. Start (or restart) XAMPP's MySQL so the settings apply
if ($running) { & "$bin\mysqladmin.exe" -u root -h 127.0.0.1 -P $port shutdown; Start-Sleep 4 }
Start-Process "$bin\mysqld.exe" -ArgumentList "--defaults-file=`"$ini`"", '--standalone' -WindowStyle Hidden
Write-Host "Starting MySQL on port $port..."
$ok = $false
foreach ($i in 1..20) { Start-Sleep 1; if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { $ok = $true; break } }
if (-not $ok) { throw "MySQL did not start. Open the XAMPP Control Panel, press Start next to MySQL, and run this again." }

# 6. Build fattys_db (11 tables + sample data)
& "$bin\mysql.exe" -u root -h 127.0.0.1 -P $port --default-character-set=utf8mb4 -e "SOURCE C:/fattys/schema.sql; SOURCE C:/fattys/seed-data.sql;"
& "$bin\mysql.exe" -u root -h 127.0.0.1 -P $port -e "SELECT @@version AS server, @@sql_mode AS sql_mode; SELECT COUNT(*) AS tables_in_fattys_db FROM information_schema.tables WHERE table_schema='fattys_db';"

# 7. Open the MySQL prompt inside fattys_db
Write-Host "`nReady. Next time, connect with:  & `"$bin\mysql.exe`" -u root -P $port fattys_db`n"
& "$bin\mysql.exe" -u root -h 127.0.0.1 -P $port --default-character-set=utf8mb4 fattys_db
