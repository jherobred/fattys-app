// Builds the database from scratch: runs schema.sql (the 11 INFOMAN tables, matching the live
// Data Dictionary), then fills them with sample data taken from the Figma hi-fi screens.
// Run with:  npm run seed     (only touches the MySQL on port 3399, never the MySQL80 service)
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { hashPassword } = require('../src/auth');

const DEMO_PASSWORD = 'Fattys@2026';   // demo logins for the defense, listed in README.md

async function main() {
  const port = Number(process.env.DB_PORT || 3399);
  if (port === 3306) throw new Error('Refusing to seed port 3306 (the MySQL80 service). schema.sql drops fattys_db.');

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1', port,
    user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
    multipleStatements: true          // lets us run the whole schema.sql file in one call
  });
  await conn.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  await conn.query('USE fattys_db');
  const pw = () => hashPassword(DEMO_PASSWORD);

  // ---------- accounts and branches (Figma: Order Now branch cards) ----------
  await conn.query(
    `INSERT INTO USER_ACCOUNT (full_name, email, password_hash, role) VALUES
     ('Commissary Admin', 'admin@fattys.ph',  ?, 'Admin'),
     ('Juan Dela Cruz',   'taguig@fattys.ph', ?, 'Franchisee'),
     ('Maria Santos',     'gentri@fattys.ph', ?, 'Franchisee')`, [pw(), pw(), pw()]);
  await conn.query(
    `INSERT INTO BRANCH (user_id, branch_name, branch_type, address, city, opening_time, closing_time) VALUES
     (2, 'Fatty''s - Taguig',        'Store',      'Ayala Malls Arca South, Taguig City',             'Taguig City',   '10:00:00', '22:00:00'),
     (3, 'Fatty''s - General Trias', 'Food Truck', 'Fatty''s American Diner, General Trias, Cavite', 'General Trias', '16:00:00', '23:00:00')`);

  // ---------- commissary supply catalog (Figma: Order Supplies + Commissary Supply Catalog) ----------
  await conn.query(`INSERT INTO SUPPLY_CATEGORY (category_name) VALUES
    ('Proteins'), ('Buns & Bread'), ('Dairy'), ('Produce'), ('Sauces'), ('Sides'), ('Packaging')`);
  // [category, name, unit, price, in stock]
  const supplies = [
    [1, 'Beef Patty 80g', 'Box of 40', 1850, 1], [1, 'Bacon Strips', '1 kg', 780, 1], [1, 'Hotdog Franks', 'Pack of 24', 620, 1],
    [2, 'Burger Buns', '12 pcs', 240, 1], [2, 'Hotdog Buns', '12 pcs', 210, 1],
    [3, 'American Cheese Slices', '1 kg', 520, 1], [3, 'Mozzarella Sticks', '1 kg', 680, 0],
    [4, 'Onions', '1 kg', 90, 1], [4, 'Lettuce', '500 g', 120, 1], [4, 'Pickle Slices', '1 L', 260, 1],
    [5, 'Love Sauce', '1 L', 350, 1], [5, 'Nacho Cheese Sauce', '1 L', 310, 1], [5, 'Hot Honey Glaze', '1 L', 380, 1], [5, 'Marinara Dip', '1 L', 240, 1],
    [6, 'Jalapeño Bombs', '1 kg', 590, 1], [6, 'Crinkle Fries', '2.5 kg', 430, 1], [6, 'Tortilla Chips', '1 kg', 280, 1],
    [7, 'Burger Wrappers', '500 pcs', 450, 1], [7, 'Takeout Boxes', '100 pcs', 720, 1], [7, 'Paper Cups 12oz', '50 pcs', 190, 0]
  ];
  await conn.query('INSERT INTO SUPPLY_ITEM (supply_category_id, item_name, unit, unit_price, is_in_stock) VALUES ?', [supplies]);

  // ---------- public menu (Figma: Menu - Full Menu + Admin - Public Menu) ----------
  await conn.query(`INSERT INTO MENU_CATEGORY (category_name) VALUES
    ('What''s New'), ('Burgers'), ('Hotdogs'), ('Sides'), ('Milkshakes')`);
  // [category, name, description, allergens, price, image, available, best seller, new]
  const menu = [
    [1, 'XL Hot Honey Chicken Sandwich', 'XL crispy chicken, pickles and hot honey glaze on a toasted bun.', 'Wheat, egg', 250, 'xl-hot-honey-chicken.jpg', 1, 0, 1],
    [1, 'Cheesy Jalapeño Bombs', 'Crispy golden bites filled with rich, creamy cheese and a kick of jalapeño heat.', 'Wheat, milk', 120, 'cheesy-jalapeno-bombs.jpg', 1, 0, 1],
    [1, 'Mozzarella Sticks', 'Golden, crispy mozzarella sticks with a stretchy cheese center, served with marinara dipping sauce.', 'Wheat, milk', 150, 'mozzarella-sticks.jpg', 1, 1, 1],
    [2, "Fatty's Original", "Single patty, cheese, onions, pickles, Fatty's signature Love Sauce.", 'Wheat, milk, egg', 200, 'fattys-original.jpg', 1, 1, 0],
    [2, "Fatty's Bacon Original", "Single patty, bacon, cheese, pickles, onions, Fatty's signature Love Sauce.", 'Wheat, milk, egg', 260, 'fattys-bacon-original.jpg', 1, 0, 0],
    [2, "Fatty's Special", "Double patty, double cheese, bacon, onion, pickle, Fatty's signature Love Sauce.", 'Wheat, milk, egg', 280, 'fattys-special.jpg', 1, 0, 0],
    [3, 'Bacon Wrapped Hotdog', "Bacon wrapped hotdog, onions, pickles, Fatty's signature Love Sauce.", 'Wheat, egg', 200, 'bacon-wrapped-hotdog.jpg', 1, 0, 0],
    [4, "Fatty's Nacho Supreme", "Nachos, burger bits, bacon bits, cheese sauce, Fatty's signature Love Sauce.", 'Milk, egg', 190, 'fattys-nacho-supreme.jpg', 1, 0, 0],
    [4, "Fatty's Fries Supreme", "Fries, burger bits, bacon bits, cheese sauce, Fatty's signature Love Sauce.", 'Milk, egg', 190, 'fattys-fries-supreme.jpg', 1, 1, 0],
    [4, "Fatty's French Fries", 'Crinkle fries with our secret seasoning. Add-on.', null, 30, null, 0, 0, 0],
    [5, 'Vanilla Milkshake', 'Thick, creamy classic vanilla bean milkshake blended to smooth diner perfection.', 'Milk', 120, 'vanilla-milkshake.jpg', 1, 0, 1],
    [5, 'Chocolate Milkshake', 'Rich, velvety chocolate milkshake spun with decadent cocoa and creamy soft-serve.', 'Milk', 120, 'chocolate-milkshake.jpg', 1, 0, 1],
    [5, 'Strawberry Milkshake', 'Sweet, refreshing strawberry milkshake blended with real berry flavor and creamy vanilla base.', 'Milk', 120, 'strawberry-milkshake.jpg', 1, 0, 1]
  ].map(r => { if (r[5]) r[5] = '/img/menu/' + r[5]; return r; });
  await conn.query(`INSERT INTO MENU_ITEM (menu_category_id, item_name, description, allergens, price,
    image_path, is_available, is_best_seller, is_new) VALUES ?`, [menu]);

  // ---------- sample supply orders (Figma: Order History statuses) ----------
  await conn.query(`INSERT INTO SUPPLY_ORDER (branch_id, reviewed_by, date_placed, preferred_delivery_date, supply_order_notes, order_status) VALUES
    (1, 1, NOW() - INTERVAL 30 DAY, CURDATE() - INTERVAL 22 DAY, 'Use the loading bay entrance', 'Delivered'),
    (1, 1, NOW() - INTERVAL 16 DAY, CURDATE() - INTERVAL 9 DAY,  NULL, 'Delivered'),
    (1, 1, NOW() - INTERVAL 5 DAY,  CURDATE(),                   'Receiving hours 8 to 10 AM', 'Dispatched'),
    (2, 1, NOW() - INTERVAL 2 DAY,  CURDATE(),                   'Truck is parked behind the bazaar stage', 'Approved'),
    (1, NULL, NOW(),                CURDATE() + INTERVAL 3 DAY,  'Gate code at the loading bay', 'Pending'),
    (2, NULL, NOW(),                CURDATE() + INTERVAL 4 DAY,  NULL, 'Pending')`);
  await conn.query(`INSERT INTO SUPPLY_ORDER_ITEM (supply_order_id, supply_item_id, quantity, unit_price, is_packed) VALUES
    (1, 1, 4, 1850, 1), (1, 4, 8, 240, 1), (1, 6, 2, 520, 1),
    (2, 1, 3, 1850, 1), (2, 4, 6, 240, 1), (2, 16, 4, 430, 1), (2, 11, 2, 350, 1),
    (3, 1, 3, 1850, 1), (3, 4, 6, 240, 1), (3, 6, 2, 520, 1), (3, 16, 4, 430, 1), (3, 11, 2, 350, 1),
    (4, 1, 2, 1850, 1), (4, 4, 4, 240, 0), (4, 16, 3, 430, 0), (4, 11, 2, 350, 0),
    (5, 1, 3, 1850, 0), (5, 4, 6, 240, 0), (5, 11, 2, 350, 0),
    (6, 3, 2, 620, 0), (6, 5, 4, 210, 0)`);

  // ---------- sample customer orders (Figma: Admin - Customer Orders) ----------
  await conn.query(`INSERT INTO CUSTOMER_ORDER (branch_id, customer_name, contact_number, customer_email, pickup_time,
      payment_method, proof_of_payment_path, order_notes, order_status) VALUES
    (1, 'Ana Reyes', '09171234567', 'ana.reyes@email.com', '18:30:00', 'GCash / Maya / QRPh', '/uploads/proof/sample-proof.png', 'Extra Love Sauce please', 'Preparing'),
    (2, 'Ben Cruz',  '09181112222', NULL,                  '19:00:00', 'Credit or Debit Card', NULL, NULL, 'Pending'),
    (1, 'Carla Lim', '09201234567', NULL,                  '12:15:00', 'GCash / Maya / QRPh', '/uploads/proof/sample-proof.png', NULL, 'Completed')`);
  await conn.query(`INSERT INTO CUSTOMER_ORDER_ITEM (customer_order_id, menu_item_id, quantity, unit_price, item_notes) VALUES
    (1, 4, 2, 200, 'No onions'), (1, 11, 1, 120, NULL),
    (2, 9, 1, 190, NULL), (2, 3, 2, 150, NULL),
    (3, 1, 1, 250, NULL), (3, 13, 1, 120, NULL)`);

  // ---------- sample franchise inquiries (Figma: Admin - Inquiries) ----------
  await conn.query(`INSERT INTO FRANCHISE_INQUIRY (applicant_name, email, phone, preferred_location, preferred_setup, message, date_received, inquiry_status, handled_by) VALUES
    ('Carlo Mendoza', 'carlo@email.com',  '09181234567', 'Makati City', 'Food Truck', 'Interested in a truck for office areas.', NOW() - INTERVAL 1 DAY, 'New', NULL),
    ('Liza Ramos',    'liza@email.com',   '09191234567', 'Pasig City',  'Store',      NULL, NOW() - INTERVAL 3 DAY, 'New', NULL),
    ('Mark Tan',      'mark@email.com',   '09201112233', 'Cebu City',   'Store',      'Mall kiosk near IT Park.', NOW() - INTERVAL 6 DAY, 'Contacted', 1),
    ('Joy Villanueva','joy@email.com',    '09221234567', 'Davao City',  'Food Truck', NULL, NOW() - INTERVAL 8 DAY, 'Under Review', 1),
    ('Paolo Garcia',  'paolo@email.com',  '09231234567', 'Baguio City', 'Store',      NULL, NOW() - INTERVAL 10 DAY, 'Declined', 1)`);

  await conn.end();
  console.log('Database fattys_db created and seeded on port', port);
  console.log('Demo logins (password ' + DEMO_PASSWORD + '): admin@fattys.ph, taguig@fattys.ph, gentri@fattys.ph');
}

main().catch(err => { console.error(err.message); process.exit(1); });
