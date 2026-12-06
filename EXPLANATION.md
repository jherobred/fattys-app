# How the code works

The app has three layers:

1. **Front-end:** the browser runs `frontend/*.html` and `frontend/js/*.js`.
2. **Back-end:** Node.js and Express run `server.js` and `src/`.
3. **Database:** MySQL runs `db/schema.sql`.

The browser never talks to MySQL directly. It calls the back-end with `fetch('/api/...')`, the back-end runs SQL, and JSON comes back.

```
Browser (HTML/CSS/JS)  --fetch JSON-->  Express routes (src/routes)  --SQL-->  MySQL fattys_db (11 tables)
```

## Database (INFOMAN side)

| File | What it does |
|---|---|
| `db/schema.sql` | Creates the 11 tables from the Business Rules. It is updated to the live Data Dictionary: `supply_order_notes`, plus `customer_email`, `pickup_time`, `order_notes` and `item_notes`, and the payment values `'GCash / Maya / QRPh'` and `'Credit or Debit Card'`. Every PK, FK (`ON DELETE RESTRICT`), UNIQUE, CHECK and NOT NULL rule lives here. |
| `db/seed.js` | Runs `schema.sql`, then inserts the sample data taken from Figma: menu, supply catalog, branches, orders and inquiries. Passwords are stored hashed. It refuses to run against port 3306, which protects the MySQL80 service. |
| `scripts/db-start.ps1` / `db-stop.ps1` | Start and stop a separate MySQL on port 3399, with its data in `db-data\`. |

Where each INFOMAN warning shows up in the app:
- **1452 (bad foreign key):** add a menu item with a category that doesn't exist. You get "Referential integrity warning … fk_menu_item_cat".
- **1451 (row still in use):** remove a menu or supply item that appears on past orders. You get "still used by other records".
- **1062 (duplicate):** add a menu item with an existing name.
- **3819 (CHECK):** a delivery date of today fails `chk_supply_order_date`. Opening time after closing time fails `chk_branch_hours`.

## Back-end (`server.js`, `src/`)

| File | Key parts |
|---|---|
| `server.js` | Creates the Express app. `express.json()` reads JSON bodies. `express-session` keeps users logged in with an httpOnly cookie. The portal pages redirect to login if you aren't logged in with the right role. Static files are served from `frontend/`, routes are mounted under `/api`, and `errorHandler` comes last. |
| `src/db.js` | `pool` keeps a few MySQL connections ready. `withTransaction(fn)` makes sure all queries in `fn` save together or none do. It is used when one action writes two tables, such as an order plus its items. |
| `src/auth.js` | `hashPassword` and `verifyPassword` use Node's built-in `scrypt` with a random salt. `requireRole('Admin')` is middleware that returns 401 if you aren't logged in and 403 if you have the wrong role. |
| `src/errors.js` | `mysqlErrorMessage` turns MySQL error numbers into readable warnings. `errorHandler` sends them as JSON with a 4xx status. `badRequest(msg)` throws a 400 from any route. |
| `src/rules.js` | The business rules in code: status flows (Pending→Approved→Dispatched→Delivered and others), and input checks for text, email, phone and booleans. `mergeLines` combines duplicate cart lines, because the order-item tables use a composite primary key. |
| `src/routes/auth.js` | `POST /login` checks the password, the account status and the Franchisee/Admin tab. "Remember me" keeps the login for 30 days. Also `POST /logout` and `GET /me`. |
| `src/routes/public.js` | `GET /menu`, `GET /branches`, and `POST /orders`. The order route uploads the proof image with `multer`, checks the pickup time against the branch hours, takes prices from the database (never from the browser), and inserts the order and its items in one transaction. |
| `src/routes/customerOrders.js` | Admin only. Lists customer orders, serves the proof image privately, and moves the status one step at a time. |
| `src/routes/franchisee.js` | Franchisee only, and always limited to the user's own `branch_id`. Covers the dashboard numbers, the catalog, order history, the itemized receipt, and `POST /supply-orders` (transaction step 1). |
| `src/routes/admin.js` | Admin only. Covers the dashboard and prep summary, supply orders with filters, the packing toggles and status changes (transaction step 2), full CRUD for menu and supply items, creating branch accounts, resetting passwords, closing and reactivating branches, and inquiry status. |

The two "two roles" transactions the APPDEV rubric asks for:
1. **Supply order:** the franchisee orders supplies, then the admin approves, packs, dispatches and delivers them.
2. **Customer order:** a customer orders on the site, then the admin moves it through Preparing, Ready and Completed.

## Front-end (`frontend/`)

| File | Key parts |
|---|---|
| `css/style.css` | Public site styles, using Figma's colors (#C92828, #760F0F, #FEB000, #F5ECC6) and fonts (Anton for titles, Anybody for card text, Alumni Sans for the nav, footer and labels). The Home Featured and Partner sections and the Menu hero and title copy the Figma frames pixel for pixel: each is a container with Figma's aspect ratio, `--u` is one Figma pixel (`min(100cqw, 1512px) / 1512`), and every position is written as `calc(<figma px> * var(--u))`. On screens narrower than 1512 px the layout shrinks to fit. On wider screens it stays at Figma's exact size, centered (`margin-left` adds the side space), and only the backgrounds stretch to the edges. It holds every animation: splash (2500 ms, then a 400 ms fade), Featured carousel (250 ms ease-in-out), Menu hero (450 ms), the hover-expanding category rail, the scrolling marquee, scroll reveals and button hovers. Media queries cover tablets (≤1100px and ≤900px) and phones (≤600px). Reduced-motion settings turn the animations off. |
| `css/portal.css` | Portal layout: dark sidebar, cream workspace, tables, chips, toggles, tabs, the receipt row and print styles for the packing slip. |
| `js/common.js` | `api()` is a fetch wrapper that throws the server's error message. Also `peso()`, `esc()` (stops HTML injection), `toast()`, the `Cart` (stored in localStorage), and `STICKERS` (the Figma cut-out stickers in `img/figma/`). |
| `js/layout.js` | Draws the Figma header (Home, Menu, About, Order Now, basket count) and footer on every public page, plus the mobile menu button. |
| `index.html` | Splash, hero (the nav sits transparent on top of it, as in Figma), the Featured carousel and Partner With Us. In the carousel the three tiles stay still; `FEATURED` holds each food image's own left/center/right spot, side opacity and blur, and the caption text exactly as written in the Figma variants. Moving an image between `pos-left`, `pos-center` and `pos-right` animates `left`, `top`, `opacity` and `filter` in 250 ms. |
| `menu.html` | Hero carousel (each sticker has its Figma box in `BOX` and crossfades in 450 ms; the four TASTY words, starbursts, stars and Buy Now sit at their Figma positions), the wave title, the category rail (icon → pill on hover → yellow when active), and menu cards with + to add to the cart. |
| `about.html` | Hero, Our Journey timeline, the FRESH · HOT · FATTY marquee, Mission and Vision. |
| `order.html` + `js/order.js` | Leaflet/OpenStreetMap map. Branch addresses from the database are turned into map points with OpenStreetMap's Nominatim geocoder (cached in the browser), shown as burger pins and branch cards. "Select Branch" opens the cart and checkout: name, mobile, optional email, a pickup time inside the branch hours, payment, proof upload for GCash/Maya/QRPh, and notes. |
| `login.html` | Figma split login with Franchisee/Admin tabs, Remember me, and the Forgot password message. |
| `js/portal.js` | Shared portal shell: checks the login, runs Logout, switches views by `#hash` with a fade-in, and builds the status dropdowns, which only offer the allowed next status. |
| `js/franchisee.js` | Dashboard (cards, Reorder staples), Order Supplies (search, category chips, quantity steppers, summary and submit), and Order History (chips with counts and an expandable receipt). |
| `js/admin.js` | Dashboard, Supply Orders (filters, CSV export, packing slip, Delivery panel, print), Customer Orders (refreshes every 15 s, proof links), Commissary & Menu (tabs, inline price edit, toggles, add/edit/remove), and Franchisees & Inquiries (create account, reset password, close/reactivate, inquiry status, CSV export). |

## Test

`test/smoke.js` reseeds the database, starts the server on a free port, and runs 36 checks through the real HTTP API. They cover login rules, role blocking, both transactions, every INFOMAN warning type, CRUD, uploads and logout. Then it reseeds again so the demo data is clean.

## Images (`frontend/img/figma/`)

Every logo, sticker, tile, icon and sparkle was copied out of the Figma file as a transparent PNG (Copy as PNG, nothing in the file was changed) and converted to WebP, so there are no white boxes around them.
- `hero.webp` is the Figma Home hero with the nav text, logo and button painted out, because the real nav is drawn on top of it.
- `starburst.svg` is traced from the yellow Menu starburst, and `star.svg` is the Figma star vector. Both are used as CSS masks so their color comes from CSS.
- The old hand-cut images are kept in `fattys-backup-2026-12-06/old-img/`.
