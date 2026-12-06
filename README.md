# Fatty's American Diner: website, Franchisee Portal and Admin Portal

ICS2608 (APPDEV) front-end + ICS2607 (INFOMAN) SQL, Group 5.
Node.js + Express back-end, MySQL 8 database (the 11 INFOMAN tables), plain HTML/CSS/JS front-end built from the Figma hi-fi.

## Folders

| Folder | What is in it |
|---|---|
| `server.js`, `src/` | Back end: Express server, API routes, business rules, auth |
| `db/` | Database: `schema.sql` (the 11 tables) and `seed.js` (sample data) |
| `sql-doc/` | Source of the "SQL CODES FINAL INFOMAN" Google Doc: each table's SQL with comments, and the scripts that build the Doc |
| `frontend/` | Front end: the website and portal pages, CSS, JS and images (kept in its own folder for now) |
| `scripts/` | Start and stop the project MySQL on port 3399 |
| `test/` | 36 end-to-end API checks |

## Run it

You need Node.js and MySQL Server 8.0 installed.

```powershell
cd fattys-app
```
```powershell
npm install
```
```powershell
npm run db:start
```
```powershell
npm run seed
```
```powershell
npm start
```

Open http://localhost:3000.

- `db:start` runs the project's own MySQL on port **3399** with its data in `db-data\`. It never touches the MySQL80 Windows service on port 3306.
- `seed` rebuilds `fattys_db` from `db/schema.sql` and loads sample data. Run it again any time to reset the demo.
- `npm test` runs 36 end-to-end API checks, then reseeds.
- `npm run db:stop` stops the port-3399 MySQL.

To view the data in MySQL Workbench, add a connection to `127.0.0.1`, port `3399`, user `root`, no password.

## Database only, from the command line (no Node, for the INFOMAN demo)

Two plain SQL files build the whole database: `db/schema.sql` (the 11 tables and every rule) and `db/seed-data.sql` (the sample rows, the same ones `npm run seed` loads).

**1. Start a MySQL server.** Use one of these:

- **This laptop (MySQL 8.0, port 3399).** Open a PowerShell window and leave it open. It is the server. The first time, also run the `--initialize-insecure` line once.
  ```powershell
  & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe" --no-defaults --initialize-insecure --datadir="C:\Users\J30N\School Stuff\fattys-app\db-data"
  ```
  ```powershell
  & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe" --no-defaults --datadir="C:\Users\J30N\School Stuff\fattys-app\db-data" --port=3399 --bind-address=127.0.0.1 --mysqlx=OFF --console
  ```
- **XAMPP.** Open the XAMPP Control Panel and press Start next to MySQL (MariaDB, port 3306). If port 3306 is taken, change `port=3306` to `3307` in `my.ini` under `[client]` and `[mysqld]`.

**2. Open the MySQL client** in a second window.
```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3399 -u root
```
XAMPP: `& "C:\xampp\mysql\bin\mysql.exe" -u root` (add `-P 3307` if you changed the port).

**3. Build and fill the database** at the `mysql>` prompt. Use forward slashes in the path. This wipes and recreates `fattys_db`, so run it again any time to reset.
```sql
SOURCE C:/Users/J30N/School Stuff/fattys-app/db/schema.sql;
SOURCE C:/Users/J30N/School Stuff/fattys-app/db/seed-data.sql;
USE fattys_db;
SHOW TABLES;
```

**4. Stop the server** when done (this laptop): close the server window, or run
```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqladmin.exe" -h 127.0.0.1 -P 3399 -u root shutdown
```

Tested on MySQL 8.0.46: the two `SOURCE` commands give a database identical to `npm run seed` (all 11 table checksums match). Not tested on XAMPP's MariaDB, where a failed CHECK shows error 4025 instead of 3819.

## Demo logins (Login page, footer person icon)

| Tab | Email | Password |
|---|---|---|
| Admin | admin@fattys.ph | Fattys@2026 |
| Franchisee | taguig@fattys.ph | Fattys@2026 |
| Franchisee | gentri@fattys.ph | Fattys@2026 |

## Pages (all from the Figma hi-fi)

| Figma frame | Page |
|---|---|
| Loading Page | Splash on `index.html` (2500 ms, then 400 ms ease-in-out) |
| Home | `index.html` |
| Menu – Full Menu | `menu.html` |
| About Us | `about.html` |
| Order Now | `order.html` (map, branch cards, then cart and checkout) |
| Login – Franchisee / Admin | `login.html` |
| Franchisee – Dashboard / Order Supplies / Order History | `portal/franchisee.html` |
| Admin – Dashboard / Supply Orders / Customer Orders / Commissary Catalog / Public Menu / Franchisees / Inquiries | `portal/admin.html` |

## Not built, because the Figma has no design for it yet

Contact page, FAQs, Terms & Conditions, Privacy Policy, public signup, franchise inquiry page, delivery orders.
The footer shows FAQs, Terms and Privacy as text only. "Inquire Now" opens the team's published Google Form.

The cart/checkout step after "Select Branch" has no Figma screen. It is kept because the designed Admin "Customer Orders" screen needs real orders, and it reuses the Order Now panel's styles.

See `EXPLANATION.md` for a walk-through of every file.
