import html, sys, os
OUT = sys.argv[1]
setup = open(os.path.join(OUT, 'setup_block.html'), encoding='utf-8').read()

TH = 'style="background-color:#760f0f;color:#ffffff;font-weight:bold;padding:4pt;border:1px solid #999;"'
TD = 'style="padding:4pt;border:1px solid #999;vertical-align:top;"'
CODE = 'style="font-family:\'Roboto Mono\',monospace;font-size:9pt;"'


def table(head, rows):
    h = ''.join(f'<th {TH}>{c}</th>' for c in head)
    r = ''.join('<tr>' + ''.join(f'<td {TD}>{c}</td>' for c in row) + '</tr>' for row in rows)
    return f'<table style="border-collapse:collapse;width:100%;font-size:10pt;"><tr>{h}</tr>{r}</table><p></p>'


def c(t):
    return f'<span {CODE}>{html.escape(t)}</span>'


def ul(items):
    return '<ul>' + ''.join(f'<li>{i}</li>' for i in items) + '</ul>'


def ol(items):
    return '<ol>' + ''.join(f'<li>{i}</li>' for i in items) + '</ol>'


body = f'''
<h1>Fatty's American Diner: Back-End and SQL Guide</h1>
<p>This document is the overview of the database and back-end code for the Fatty's website, Franchisee Portal and Admin Portal (ICS2607 INFOMAN + ICS2608 APPDEV, Group 5). This first tab explains how everything fits together. Each tab after it holds the full SQL for one table twice: first with gray comments that explain the code, then without comments for copying and pasting.</p>
<p>The code comes from {c("db/schema.sql")} in the {c("fattys-app")} folder (GitHub: jherobred/fattys-app). That file is the source of truth. If this document and the file differ, the file wins. The schema follows the live INFOMAN Data Dictionary (updated 2026-12-06).</p>

<h2>1. How the back end works</h2>
<p>The browser never talks to MySQL directly. It calls the Express server with {c("fetch('/api/...')")}, the server runs SQL, and JSON comes back.</p>
{ol([
 f'<b>Front end</b> ({c("frontend/")}): HTML, CSS and JavaScript pages.',
 f'<b>Back end</b> ({c("server.js")}, {c("src/")}): Node.js + Express 5. Routes check the login role, validate input, and run SQL.',
 f'<b>Database</b> ({c("db/schema.sql")}): MySQL 8, database {c("fattys_db")}, 11 tables, running on port 3399.',
])}
{table(['File', 'What it does'], [
 [c('server.js'), 'Starts Express, keeps logins in a session cookie, serves the pages, mounts the API routes, and handles errors last.'],
 [c('src/db.js'), f'MySQL connection pool. {c("withTransaction()")} makes several writes save together or not at all (used for an order plus its items).'],
 [c('src/auth.js'), f'Password hashing (scrypt with a random salt) and {c("requireRole()")}, which blocks the wrong role (401 / 403).'],
 [c('src/rules.js'), 'Status flows (which status may come next) and input checks for text, email and phone.'],
 [c('src/errors.js'), 'Turns MySQL error numbers into readable messages (see section 7).'],
 [c('src/routes/*.js'), 'The API. See section 6 for which route touches which table.'],
 [c('db/seed.js'), f'Runs {c("schema.sql")} and loads the sample data. Refuses to run on port 3306.'],
])}

<h2>2. How to run it</h2>
<p>Run these in PowerShell from the {c('fattys-app')} folder, in this order:</p>
{ol([
 f'{c("npm run db:start")}: starts the project MySQL on port 3399. It never touches the MySQL80 service.',
 f'{c("npm run seed")}: rebuilds {c("fattys_db")} from {c("schema.sql")} and loads sample data. This erases any data added through the site.',
 f'{c("npm start")}: starts the server at http://localhost:3000.',
 f'{c("npm test")}: runs the 36 API checks, then reseeds.',
])}
<p>To browse the data in MySQL Workbench, connect to {c("127.0.0.1")}, port {c("3399")}, user {c("root")}, no password.</p>

<h2>3. The 11 tables</h2>
<p>Tables are listed in creation order. A table can only be created after every table it points to, so this order matters when you run the script.</p>
{table(['#', 'Tab / table', 'What it stores', 'Primary key', 'Points to (FK)'], [
 ['1', 'USER_ACCOUNT', 'Admin and Franchisee logins', c('user_id'), '-'],
 ['2', 'BRANCH', 'Stores and Food Trucks', c('branch_id'), 'USER_ACCOUNT (owner)'],
 ['3', 'SUPPLY_CATEGORY', 'Groups of commissary supplies', c('supply_category_id'), '-'],
 ['4', 'SUPPLY_ITEM', 'Commissary catalog', c('supply_item_id'), 'SUPPLY_CATEGORY'],
 ['5', 'SUPPLY_ORDER', 'Franchisee supply orders (header)', c('supply_order_id'), 'BRANCH, USER_ACCOUNT (admin reviewer)'],
 ['6', 'SUPPLY_ORDER_ITEM', 'Lines of a supply order', c('supply_order_id + supply_item_id'), 'SUPPLY_ORDER, SUPPLY_ITEM'],
 ['7', 'MENU_CATEGORY', 'Groups on the public menu', c('menu_category_id'), '-'],
 ['8', 'MENU_ITEM', 'Food sold on the website', c('menu_item_id'), 'MENU_CATEGORY'],
 ['9', 'CUSTOMER_ORDER', 'Customer pickup orders (header)', c('customer_order_id'), 'BRANCH'],
 ['10', 'CUSTOMER_ORDER_ITEM', 'Lines of a customer order', c('customer_order_id + menu_item_id'), 'CUSTOMER_ORDER, MENU_ITEM'],
 ['11', 'FRANCHISE_INQUIRY', 'People asking to franchise', c('inquiry_id'), 'USER_ACCOUNT (admin handler)'],
])}

<h2>4. Relationships</h2>
{ul([
 'USER_ACCOUNT 1 : 1 BRANCH. A franchisee owns exactly one branch. The UNIQUE on BRANCH.user_id enforces this.',
 'BRANCH 1 : many SUPPLY_ORDER, and BRANCH 1 : many CUSTOMER_ORDER.',
 'USER_ACCOUNT (Admin) 1 : many SUPPLY_ORDER through reviewed_by, and 1 : many FRANCHISE_INQUIRY through handled_by. Both stay NULL until an admin acts.',
 'SUPPLY_CATEGORY 1 : many SUPPLY_ITEM, and MENU_CATEGORY 1 : many MENU_ITEM.',
 'SUPPLY_ORDER many : many SUPPLY_ITEM, resolved by SUPPLY_ORDER_ITEM.',
 'CUSTOMER_ORDER many : many MENU_ITEM, resolved by CUSTOMER_ORDER_ITEM.',
])}

<h2>5. Rules every table follows</h2>
{table(['Rule', 'Meaning'], [
 [c('uq_...'), 'UNIQUE constraint. No duplicates (emails, item names, branch names).'],
 [c('chk_...'), 'CHECK constraint. Blocks bad values: blank names, prices of 0 or less, wrong phone or email format, unknown status.'],
 [c('fk_...'), 'FOREIGN KEY. The value must exist in the parent table.'],
 [c('ON DELETE RESTRICT'), 'A parent row that is still used cannot be deleted. Example: a menu item on past orders.'],
 [c('ON UPDATE CASCADE'), 'If a parent id changes, the child rows follow it.'],
 ['Short codes', f'{c("co")} = customer order, {c("coi")} = customer order item, {c("soi")} = supply order item, {c("inq")} = inquiry.'],
 ['Price snapshot', f'{c("unit_price")} is copied into the order item tables when an order is placed, so later price changes do not rewrite old orders. The server takes prices from the database, never from the browser.'],
 ['Composite keys', 'The order item tables use (order id, item id) as the key, so the same item appears once per order. Duplicate cart lines are merged first.'],
])}
<p><b>Status flows</b> ({c('src/rules.js')}). A status can only move one step forward:</p>
{ul([
 'Supply order: Pending → Approved → Dispatched → Delivered',
 'Customer order: Pending → Preparing → Ready → Completed',
 'Franchise inquiry: New → Contacted → Under Review → Approved or Declined',
])}

<h2>6. API routes and the tables they use</h2>
{table(['Route file', 'Who can call it', 'Routes', 'Tables'], [
 [c('src/routes/auth.js') + '<br>/api/auth', 'Anyone', 'POST /login, POST /logout, GET /me', 'USER_ACCOUNT, BRANCH'],
 [c('src/routes/public.js') + '<br>/api', 'Anyone', 'GET /menu, GET /branches, POST /orders', 'MENU_CATEGORY, MENU_ITEM, BRANCH, CUSTOMER_ORDER, CUSTOMER_ORDER_ITEM'],
 [c('src/routes/franchisee.js') + '<br>/api/franchisee', 'Franchisee (own branch only)', 'GET /summary, GET /catalog, GET /supply-orders, GET /supply-orders/:id, POST /supply-orders', 'SUPPLY_CATEGORY, SUPPLY_ITEM, SUPPLY_ORDER, SUPPLY_ORDER_ITEM'],
 [c('src/routes/admin.js') + '<br>/api/admin', 'Admin', 'Dashboard summary, supply orders (status, packed), menu items CRUD, supply items CRUD, accounts (create, password, status), inquiries (list, status)', 'All tables except CUSTOMER_ORDER_ITEM'],
 [c('src/routes/customerOrders.js') + '<br>/api/customer-orders', 'Admin', 'GET /, GET /:id, GET /:id/proof, PUT /:id/status', 'CUSTOMER_ORDER, CUSTOMER_ORDER_ITEM, MENU_ITEM, BRANCH'],
])}
<p>The two transactions that need two roles:</p>
{ol([
 'Supply order: the franchisee places it (SUPPLY_ORDER + SUPPLY_ORDER_ITEM in one transaction), then the admin approves, packs, dispatches and delivers it.',
 'Customer order: a customer places it on the website (CUSTOMER_ORDER + CUSTOMER_ORDER_ITEM in one transaction), then the admin moves it through Preparing, Ready and Completed.',
])}

<h2>7. MySQL warnings and where to see them</h2>
{table(['Error', 'Cause', 'How to trigger it in the app'], [
 ['1452', 'Foreign key points to a row that does not exist', 'Add a menu item with a category that does not exist (fk_menu_item_cat).'],
 ['1451', 'Parent row is still used by child rows', 'Remove a menu or supply item that is on past orders.'],
 ['1062', 'Duplicate on a UNIQUE column', 'Add a menu item with a name that already exists.'],
 ['3819', 'CHECK constraint failed', 'Supply order delivery date of today (chk_supply_order_date), or opening time after closing time (chk_branch_hours).'],
 ['1048', 'NOT NULL column left empty', 'Send an order without a required field.'],
])}

<h2>8. Database setup script</h2>
<p>These lines run first in {c('schema.sql')}, before any CREATE TABLE.</p>
{setup}
<p></p>

<h2>9. Color key for the SQL tabs</h2>
{table(['Color', 'Used for'], [
 ['<span style="color:#9b30d9;font-weight:bold;">Purple</span>', 'SQL keywords and data types (CREATE, NOT NULL, VARCHAR, CHECK)'],
 ['<span style="color:#1a73e8;font-weight:bold;">Blue</span>', 'Table name being created, and functions such as TRIM'],
 ['<span style="color:#0b8f7a;font-weight:bold;">Teal</span>', 'Numbers'],
 ['<span style="color:#2e8b1e;font-weight:bold;">Green</span>', 'Text values in quotes'],
 ['<span style="color:#a0a4a8;font-style:italic;">Gray italic</span>', 'Comments that explain the code. MySQL ignores them.'],
 ['<span style="color:#b8860b;font-weight:bold;">Gold</span> / <span style="color:#c026b8;font-weight:bold;">Pink</span> / <span style="color:#0a6fe0;font-weight:bold;">Blue</span> brackets', 'Bracket nesting levels 1, 2 and 3'],
])}
'''
open(os.path.join(OUT, '00_GUIDE.html'), 'w', encoding='utf-8').write(f'<html><body style="font-family:Arial;">{body}</body></html>')
print('ok')
