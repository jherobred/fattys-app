# Fatty's American Diner: database demo context (INFOMAN Group 5)

Everything an assistant needs to help with the INFOMAN database presentation. All SQL outputs below were run on the real database (MySQL 8.0.46) and copied from MySQL.

## Links
- Repo: https://github.com/jherobred/fattys-app (`db/schema.sql`, `db/seed-data.sql`, `sql-doc/sql/*.sql` = each table with comments)
- Google Doc "SQL CODES FINAL INFOMAN": https://docs.google.com/document/d/1iaoUadTj3ob_cHa7rIfTlzR1b1drU9EnDuVoOPowHFY/edit (Guide tab, one tab per table, full schema tabs)
- Interactive reviewer: https://claude.ai/artifact/K5tT3a1rg9GSYfmDRevb6E (owner-only unless shared)

## The presentation task (from the instructions)
10-15 minutes. Use a local server or the command line (not an IDE-like tool). Each member gets a table and shows Add, Update, Delete, plus a drawn task:
a. warning for incorrect datatype · b. not following proper format · c. adding a record with no matching foreign key · d. duplicate record · e. required data left blank · f. deleting/updating a record that does not exist. Q&A may follow.

## Setup from the command line (Windows, MySQL 8.0, port 3399)
1. Start the server (leave this PowerShell window open):
   `& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe" --no-defaults --datadir="C:\Users\J30N\School Stuff\fattys-app\db-data" --port=3399 --bind-address=127.0.0.1 --mysqlx=OFF --console`
2. Open the client in a second window:
   `& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -h 127.0.0.1 -P 3399 -u root --default-character-set=utf8mb4`
3. At `mysql>`:
   `SOURCE C:/Users/J30N/School Stuff/fattys-app/db/schema.sql;`
   `SOURCE C:/Users/J30N/School Stuff/fattys-app/db/seed-data.sql;`
   `USE fattys_db;`
4. Stop: `& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqladmin.exe" -h 127.0.0.1 -P 3399 -u root shutdown`
- Practice safely: `START TRANSACTION;` … `ROLLBACK;` (the client autocommits otherwise).
- XAMPP alternative: `C:\xampp\mysql\bin\mysql.exe -u root` (MariaDB, port 3306), same SOURCE lines. Untested; MariaDB shows CHECK failures as error 4025 instead of 3819.

## The 11 tables (creation order = parents before children)
| Table | PK | FK -> parent | UNIQUE | CHECK rules |
|---|---|---|---|---|
| USER_ACCOUNT | user_id | none | email | name not blank, email format, role Admin/Franchisee, status Active/Inactive |
| BRANCH | branch_id | user_id -> USER_ACCOUNT (also UNIQUE: 1:1) | user_id, branch_name | type Store/Food Truck, opening < closing, status Active/Closed |
| SUPPLY_CATEGORY | supply_category_id | none | category_name | name not blank |
| SUPPLY_ITEM | supply_item_id | supply_category_id | item_name | name not blank, unit_price > 0 |
| SUPPLY_ORDER | supply_order_id | branch_id, reviewed_by -> USER_ACCOUNT | none | status Pending/Approved/Dispatched/Delivered, delivery date > order date |
| SUPPLY_ORDER_ITEM | (supply_order_id, supply_item_id) | both | the PK pair | quantity >= 1, unit_price > 0 |
| MENU_CATEGORY | menu_category_id | none | category_name | name not blank |
| MENU_ITEM | menu_item_id | menu_category_id | item_name | name not blank, price > 0 |
| CUSTOMER_ORDER | customer_order_id | branch_id | none | name not blank, contact 09+9 digits, email optional/valid, 2 payment values, proof rule, status Pending/Preparing/Ready/Completed |
| CUSTOMER_ORDER_ITEM | (customer_order_id, menu_item_id) | both | the PK pair | quantity >= 1, unit_price > 0 |
| FRANCHISE_INQUIRY | inquiry_id | handled_by -> USER_ACCOUNT | none | name not blank, email, phone 09+9 digits, setup Store/Food Truck, status New/Contacted/Under Review/Approved/Declined |

Every FK is ON DELETE RESTRICT ON UPDATE CASCADE. All tables ENGINE=InnoDB.

## Who is in the database
- Accounts (USER_ACCOUNT) exist only for Admins and Franchisees.
- Admin: USER_ACCOUNT row; SUPPLY_ORDER.reviewed_by; FRANCHISE_INQUIRY.handled_by.
- Franchisee: USER_ACCOUNT row; BRANCH.user_id (1:1); reached through branch_id in SUPPLY_ORDER and CUSTOMER_ORDER.
- Customer: no table, no account (guest checkout). Their details are columns of CUSTOMER_ORDER (customer_name, contact_number, customer_email, pickup_time, payment_method, proof_of_payment_path, order_notes); lines in CUSTOMER_ORDER_ITEM.
- Franchise applicant: no account; details in FRANCHISE_INQUIRY.
- "Only Admins in reviewed_by/handled_by, only Franchisees in BRANCH.user_id" is enforced by the back end, not MySQL (FKs only check existence; CHECK can't read another table). Tested: setting reviewed_by to a franchisee is accepted on the CLI.
- ERD reading order: USER_ACCOUNT -> BRANCH (hub) -> supply side (SUPPLY_ORDER -> SUPPLY_ORDER_ITEM -> SUPPLY_ITEM -> SUPPLY_CATEGORY) and customer side (CUSTOMER_ORDER -> CUSTOMER_ORDER_ITEM -> MENU_ITEM -> MENU_CATEGORY); FRANCHISE_INQUIRY hangs off USER_ACCOUNT (admin).

## CRUD templates
```sql
INSERT INTO table_name (col1, col2) VALUES (val1, val2);
SELECT col1, col2 FROM table_name WHERE col = val;
UPDATE table_name SET col = val WHERE key_col = id;   -- always WHERE
DELETE FROM table_name WHERE key_col = id;            -- always WHERE
```
Text/dates/times in single quotes; apostrophe doubled ('Fatty''s'). Leave out AUTO_INCREMENT ids and defaulted columns. _ITEM tables need both key columns in WHERE. Parents before children when inserting; children before parents when deleting.

## How to build any warning task (pattern)
Write one valid INSERT, then change exactly one value. `DESCRIBE table;` shows where:
- a (type): Type int/decimal/date/time -> put a word ('two', 'next week') -> 1366 or 1292. Never 2.5 into INT (rounded to 3, no error).
- b (format): `SHOW CREATE TABLE` chk_ rule -> do the opposite (price 0, phone 08..., email without @, closing before opening, delivery date CURDATE()) -> 3819. No chk_ format rule (CATEGORY tables): text over VARCHAR(50) -> 1406.
- c (FK): Key MUL -> put 99 -> 1452. Parent-only tables (USER_ACCOUNT, both CATEGORY tables): DELETE a parent still used -> 1451.
- d (duplicate): Key UNI -> copy an existing value -> 1062. No UNIQUE (SUPPLY_ORDER, CUSTOMER_ORDER, FRANCHISE_INQUIRY): reuse an existing PK id. _ITEM tables: repeat an existing pair.
- e (blank): Null NO with no default -> NULL (1048) or leave the column out (1364). '' or '   ' -> 3819 (TRIM CHECK).
- f (not found): UPDATE/DELETE ... WHERE id = 999 -> "Query OK, 0 rows affected" (+ "Rows matched: 0"). Not an error; the zero is the warning. Back end turns it into 404 "not found".
Memory line: Word, Wrong, Ninety-nine, Twin, Nothing, Nine-ninety-nine.
MySQL checks in this order and reports the first failure: each value's type and NOT NULL (in typed order), then CHECK, then UNIQUE, then FOREIGN KEY.
Works on empty tables: a, b, c (insert 99), e, f. Needs data: d, and c via delete (1451).

## Verified commands for every table (a-f)
USER_ACCOUNT
- a `INSERT INTO USER_ACCOUNT (full_name, email, password_hash, role, created_at) VALUES ('Rico Lim', 'makati@fattys.ph', 'demo-hash', 'Franchisee', 'yesterday');` -> 1292 Incorrect datetime value
- b `INSERT INTO USER_ACCOUNT (full_name, email, password_hash, role) VALUES ('Rico Lim', 'makati.fattys.ph', 'demo-hash', 'Franchisee');` -> 3819 chk_user_email
- c `DELETE FROM USER_ACCOUNT WHERE user_id = 2;` -> 1451 (fk_branch_user)
- d `INSERT INTO USER_ACCOUNT (full_name, email, password_hash, role) VALUES ('Copy Cat', 'admin@fattys.ph', 'demo-hash', 'Admin');` -> 1062
- e `INSERT INTO USER_ACCOUNT (full_name, email, password_hash, role) VALUES (NULL, 'makati@fattys.ph', 'demo-hash', 'Franchisee');` -> 1048
- f `UPDATE USER_ACCOUNT SET full_name = 'Nobody' WHERE user_id = 999;` -> 0 rows
- Note: chk_user_email REGEXP is case-insensitive ('Test@Fattys.ph' is accepted).

BRANCH
- a `UPDATE BRANCH SET opening_time = 'ten am' WHERE branch_id = 1;` -> 1292
- b `UPDATE BRANCH SET opening_time = '22:00', closing_time = '10:00' WHERE branch_id = 1;` -> 3819 chk_branch_hours
- c `INSERT INTO BRANCH (user_id, branch_name, branch_type, address, city, opening_time, closing_time) VALUES (99, 'Fatty''s - Makati', 'Store', '123 Ayala Ave', 'Makati City', '10:00', '22:00');` -> 1452
- d same but `(1, 'Fatty''s - Taguig', …)` -> 1062
- e leave out address -> 1364
- f `DELETE FROM BRANCH WHERE branch_id = 999;` -> 0 rows

SUPPLY_CATEGORY
- a `INSERT INTO SUPPLY_CATEGORY (supply_category_id, category_name) VALUES ('eight', 'Beverages');` -> 1366
- b `INSERT INTO SUPPLY_CATEGORY (category_name) VALUES ('Beverages, juices, sodas, bottled water and other drinks');` -> 1406
- c `DELETE FROM SUPPLY_CATEGORY WHERE supply_category_id = 1;` -> 1451
- d `INSERT INTO SUPPLY_CATEGORY (category_name) VALUES ('Dairy');` -> 1062
- e `INSERT INTO SUPPLY_CATEGORY (category_name) VALUES ('   ');` -> 3819
- f `UPDATE SUPPLY_CATEGORY SET category_name = 'Frozen' WHERE supply_category_id = 999;` -> 0 rows

SUPPLY_ITEM (columns: supply_category_id, item_name, unit, unit_price)
- a unit_price 'three hundred' -> 1366 · b unit_price -5 -> 3819 · c supply_category_id 99 -> 1452 · d item_name 'Beef Patty 80g' -> 1062 · e unit NULL -> 1048 · f `DELETE FROM SUPPLY_ITEM WHERE supply_item_id = 999;` -> 0 rows

SUPPLY_ORDER (columns: branch_id, preferred_delivery_date)
- a date 'next week' -> 1292 · b date CURDATE() -> 3819 · c branch_id 99 (date CURDATE() + INTERVAL 3 DAY) -> 1452 · d supply_order_id 1 given -> 1062 PRIMARY · e date NULL -> 1048 · f UPDATE … WHERE supply_order_id = 999 -> 0 rows

SUPPLY_ORDER_ITEM (columns: supply_order_id, supply_item_id, quantity, unit_price)
- a (5, 6, 'two', 520.00) -> 1366 · b (5, 6, 0, 520.00) -> 3819 · c (5, 999, 2, 520.00) -> 1452 · d (5, 1, 2, 1850.00) -> 1062 '5-1' · e (5, 6, NULL, 520.00) -> 1048 · f DELETE … WHERE supply_order_id = 999 AND supply_item_id = 1 -> 0 rows

MENU_CATEGORY
- a ('six', 'Desserts') with menu_category_id -> 1366 · b name over 50 chars -> 1406 · c `DELETE FROM MENU_CATEGORY WHERE menu_category_id = 2;` -> 1451 · d 'Burgers' -> 1062 · e '' -> 3819 · f DELETE … 999 -> 0 rows

MENU_ITEM (columns: menu_category_id, item_name, price)
- a ('Burgers', 'Double Smash', 320.00) -> 1366 · b (2, 'Double Smash', 0) -> 3819 · c (99, 'Double Smash', 320.00) -> 1452 · d (2, 'Fatty''s Original', 200.00) -> 1062 · e (2, NULL, 320.00) -> 1048 or leave item_name out -> 1364 · f UPDATE … WHERE menu_item_id = 999 -> 0 rows

CUSTOMER_ORDER (columns: branch_id, customer_name, contact_number, pickup_time, payment_method; card payment needs no proof)
- a pickup_time 'lunch' -> 1292 · b contact '08171112233' -> 3819 chk_co_contact (a dashed '0917-111-2233' gives 1406 instead) · c branch_id 99 -> 1452 · d customer_order_id 1 given -> 1062 · e contact NULL -> 1048 · f DELETE … 999 -> 0 rows

CUSTOMER_ORDER_ITEM (columns: customer_order_id, menu_item_id, quantity, unit_price)
- a (2, 4, 'one', 200.00) -> 1366 · b (2, 4, -1, 200.00) -> 3819 · c (999, 4, 1, 200.00) -> 1452 · d (2, 3, 1, 150.00) -> 1062 '2-3' · e leave out quantity -> 1364 · f UPDATE … WHERE customer_order_id = 2 AND menu_item_id = 999 -> 0 rows

FRANCHISE_INQUIRY (columns: applicant_name, email, phone, preferred_location, preferred_setup)
- a date_received 'last Monday' -> 1292 · b phone '9171234567' -> 3819 chk_inq_phone · c handled_by 99 -> 1452 · d inquiry_id 1 given -> 1062 · e preferred_location NULL -> 1048 · f DELETE … 999 -> 0 rows

## Real session transcript (MENU_ITEM, full flow)
```
mysql> START TRANSACTION;
mysql> SELECT menu_item_id, menu_category_id, item_name, price FROM MENU_ITEM WHERE menu_category_id = 2;
-> 3 rows: 4 Fatty's Original 200.00 | 5 Fatty's Bacon Original 260.00 | 6 Fatty's Special 280.00
mysql> INSERT INTO MENU_ITEM (menu_category_id, item_name, description, price) VALUES (2, 'Double Smash', 'Two smashed patties, double cheese', 320.00);
Query OK, 1 row affected
mysql> INSERT INTO MENU_ITEM (menu_category_id, item_name, price) VALUES ('Burgers', 'Triple Smash', 420.00);
ERROR 1366 (HY000): Incorrect integer value: 'Burgers' for column 'menu_category_id' at row 1
mysql> INSERT INTO MENU_ITEM (menu_category_id, item_name, price) VALUES (2, 'Triple Smash', 0);
ERROR 3819 (HY000): Check constraint 'chk_menu_item_price' is violated.
mysql> INSERT INTO MENU_ITEM (menu_category_id, item_name, price) VALUES (99, 'Triple Smash', 420.00);
ERROR 1452 (23000): Cannot add or update a child row: a foreign key constraint fails (... CONSTRAINT `fk_menu_item_cat` ...)
mysql> INSERT INTO MENU_ITEM (menu_category_id, item_name, price) VALUES (2, 'Double Smash', 320.00);
ERROR 1062 (23000): Duplicate entry 'Double Smash' for key 'menu_item.uq_menu_item_name'
mysql> INSERT INTO MENU_ITEM (menu_category_id, item_name, price) VALUES (2, NULL, 420.00);
ERROR 1048 (23000): Column 'item_name' cannot be null
mysql> SELECT ... -> 4 rows (Double Smash id 14 added; no bad rows)
mysql> UPDATE MENU_ITEM SET price = 299.00 WHERE item_name = 'Double Smash';
Query OK, 1 row affected / Rows matched: 1  Changed: 1  Warnings: 0
mysql> UPDATE MENU_ITEM SET price = 99.00 WHERE menu_item_id = 999;
Query OK, 0 rows affected / Rows matched: 0  Changed: 0  Warnings: 0
mysql> DELETE FROM MENU_ITEM WHERE item_name = 'Double Smash';
Query OK, 1 row affected
mysql> DELETE FROM MENU_ITEM WHERE menu_item_id = 999;
Query OK, 0 rows affected
mysql> ROLLBACK;
```
Error number meanings: 1366 wrong number · 1292 wrong date/time · 1406 too long · 3819 CHECK · 1452 child with no parent · 1451 parent still used · 1062 duplicate · 1048 NULL in NOT NULL · 1364 required column left out.

## Back end (for Q&A)
Node.js + Express 5 (`server.js`, `src/`), front end in `frontend/`. Browser -> fetch('/api/...') -> Express route -> SQL with `?` placeholders (no SQL injection) -> JSON. `src/db.js` withTransaction() saves an order and its items together or not at all. `src/errors.js` maps 1452/1451/1062/3819/1048 to website messages. `src/rules.js` holds status flows (one step forward only) and input checks. Passwords stored as scrypt hashes. Prices are read from the database, never from the browser.

## Likely Q&A answers
- CHAR(11) for phones: keeps the leading 0. DECIMAL for money: exact, unlike FLOAT.
- Deleting an ordered menu item: blocked by 1451 (ON DELETE RESTRICT); mark it unavailable instead.
- _ITEM tables: M:N bridges with composite PKs; unit_price is a price snapshot.
- Normalized to 3NF: one thing per table, repeats moved to _ITEM tables, category names stored once.
- TRIM(name) <> '' exists because NOT NULL lets '' through.
- AUTO_INCREMENT ids skip after failed or rolled-back inserts; find new rows by name.
