// Admin Portal API (Commissary Admin). Every route needs role = Admin.
// Figma screens: Admin - Dashboard, Supply Orders, Commissary & Menu, Franchisees & Inquiries.
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { pool, withTransaction } = require('../db');
const { requireRole, hashPassword } = require('../auth');
const { badRequest } = require('../errors');
const rules = require('../rules');

const router = express.Router();
router.use(requireRole('Admin'));
const adminId = req => req.session.user.user_id;

// Menu photos uploaded by the admin go to frontend/img/menu so the menu page can show them.
const menuUpload = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, '..', '..', 'frontend', 'img', 'menu'),
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : badRequest('Menu photo must be a JPG, PNG or WEBP image.'), ok);
  }
});

// ===================== Dashboard =====================
router.get('/summary', async (req, res) => {
  const [[c]] = await pool.query(`
    SELECT (SELECT COUNT(*) FROM SUPPLY_ORDER WHERE order_status = 'Pending') AS pending_supply,
           (SELECT COUNT(*) FROM SUPPLY_ORDER WHERE preferred_delivery_date = CURDATE() AND order_status <> 'Delivered') AS due_today,
           (SELECT COUNT(DISTINCT branch_id) FROM SUPPLY_ORDER WHERE preferred_delivery_date = CURDATE() AND order_status <> 'Delivered') AS due_today_branches,
           (SELECT COUNT(*) FROM CUSTOMER_ORDER WHERE order_status = 'Pending') AS pending_customer,
           (SELECT COUNT(*) FROM CUSTOMER_ORDER WHERE order_status IN ('Preparing', 'Ready')) AS in_progress_customer,
           (SELECT COUNT(*) FROM FRANCHISE_INQUIRY WHERE inquiry_status = 'New') AS new_inquiries`);
  // "Today's commissary prep summary": for orders delivering today, how much is packed vs ordered.
  const [prep] = await pool.query(`
    SELECT si.item_name, si.unit, SUM(soi.quantity) AS ordered, SUM(soi.quantity * soi.is_packed) AS packed
      FROM SUPPLY_ORDER_ITEM soi
      JOIN SUPPLY_ORDER so ON so.supply_order_id = soi.supply_order_id
      JOIN SUPPLY_ITEM si ON si.supply_item_id = soi.supply_item_id
     WHERE so.preferred_delivery_date = CURDATE() AND so.order_status IN ('Approved', 'Dispatched')
     GROUP BY si.supply_item_id ORDER BY ordered DESC`);
  res.json({ ...c, prep });
});

// ===================== Supply orders (transaction step 2 of 2) =====================
// GET /api/admin/supply-orders?status=Pending&date=today|week&q=taguig
router.get('/supply-orders', async (req, res) => {
  const where = [], params = [];
  if (req.query.status) {
    where.push('so.order_status = ?');
    params.push(rules.oneOf(req.query.status, Object.keys(rules.FLOWS.supply), 'Status'));
  }
  if (req.query.date === 'today') where.push('so.preferred_delivery_date = CURDATE()');
  if (req.query.date === 'week') where.push('so.preferred_delivery_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 7 DAY');
  if (req.query.q) {
    where.push("(CONCAT('SO-', so.supply_order_id) LIKE ? OR b.branch_name LIKE ?)");
    params.push(`%${req.query.q}%`, `%${req.query.q}%`);
  }
  const [rows] = await pool.query(
    `SELECT so.supply_order_id, b.branch_name, so.date_placed, so.preferred_delivery_date, so.order_status,
            SUM(soi.quantity) AS item_count, SUM(soi.quantity * soi.unit_price) AS total
       FROM SUPPLY_ORDER so
       JOIN BRANCH b ON b.branch_id = so.branch_id
       JOIN SUPPLY_ORDER_ITEM soi ON soi.supply_order_id = so.supply_order_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      GROUP BY so.supply_order_id ORDER BY so.supply_order_id DESC`, params);
  res.json(rows);
});

router.get('/supply-orders/:id', async (req, res) => {
  const id = rules.positiveInt(req.params.id, 'Order number');
  const [[order]] = await pool.query(
    `SELECT so.*, b.branch_name, b.address, u.full_name AS reviewed_by_name
       FROM SUPPLY_ORDER so JOIN BRANCH b ON b.branch_id = so.branch_id
       LEFT JOIN USER_ACCOUNT u ON u.user_id = so.reviewed_by
      WHERE so.supply_order_id = ?`, [id]);
  if (!order) throw badRequest('Supply order not found.', 404);
  const [items] = await pool.query(
    `SELECT soi.supply_item_id, si.item_name, si.unit, soi.quantity, soi.unit_price, soi.is_packed
       FROM SUPPLY_ORDER_ITEM soi JOIN SUPPLY_ITEM si ON si.supply_item_id = soi.supply_item_id
      WHERE soi.supply_order_id = ?`, [id]);
  res.json({ ...order, items });
});

// PUT /api/admin/supply-orders/:id/status  { status }  -> Pending -> Approved -> Dispatched -> Delivered
router.put('/supply-orders/:id/status', async (req, res) => {
  const id = rules.positiveInt(req.params.id, 'Order number');
  const [[order]] = await pool.query('SELECT order_status FROM SUPPLY_ORDER WHERE supply_order_id = ?', [id]);
  if (!order) throw badRequest('Supply order not found.', 404);
  rules.checkNextStatus('supply', order.order_status, req.body.status);
  if (req.body.status === 'Dispatched') {
    const [[{ unpacked }]] = await pool.query(
      'SELECT COUNT(*) AS unpacked FROM SUPPLY_ORDER_ITEM WHERE supply_order_id = ? AND is_packed = FALSE', [id]);
    if (unpacked > 0) throw badRequest(`Pack all items first (${unpacked} left on the packing slip).`);
  }
  // reviewed_by records which admin approved it (FK to USER_ACCOUNT).
  await pool.query(
    'UPDATE SUPPLY_ORDER SET order_status = ?, reviewed_by = COALESCE(reviewed_by, ?) WHERE supply_order_id = ?',
    [req.body.status, adminId(req), id]);
  res.json({ message: `SO-${id} is now ${req.body.status}.` });
});

// PUT /api/admin/supply-orders/:id/items/:itemId/packed  { is_packed }
router.put('/supply-orders/:id/items/:itemId/packed', async (req, res) => {
  const [r] = await pool.query(
    `UPDATE SUPPLY_ORDER_ITEM soi JOIN SUPPLY_ORDER so ON so.supply_order_id = soi.supply_order_id
        SET soi.is_packed = ?
      WHERE soi.supply_order_id = ? AND soi.supply_item_id = ? AND so.order_status = 'Approved'`,
    [rules.bool(req.body.is_packed), req.params.id, req.params.itemId]);
  if (r.affectedRows === 0) throw badRequest('Items can be packed only while the order is Approved.');
  res.json({ message: 'Packing slip updated.' });
});

// ===================== Public Customer Menu (CRUD) =====================
router.get('/menu-categories', async (req, res) => {
  const [rows] = await pool.query('SELECT menu_category_id, category_name FROM MENU_CATEGORY ORDER BY menu_category_id');
  res.json(rows);
});

router.get('/menu-items', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT m.*, c.category_name FROM MENU_ITEM m JOIN MENU_CATEGORY c ON c.menu_category_id = m.menu_category_id
      ORDER BY m.menu_category_id, m.menu_item_id`);
  res.json(rows);
});

function menuValues(body, file) {
  const price = Number(body.price);
  if (!(price > 0) || price > 99999999.99) throw badRequest('Price must be more than 0.');
  return {
    menu_category_id: Number(body.menu_category_id),   // the FK check happens in MySQL (error 1452)
    item_name: rules.text(body.item_name, 'Item name', { min: 2, max: 100 }),
    description: rules.text(body.description, 'Description', { max: 255, optional: true }),
    allergens: rules.text(body.allergens, 'Allergens', { max: 255, optional: true }),
    price,
    is_available: rules.bool(body.is_available),
    is_best_seller: rules.bool(body.is_best_seller),
    is_new: rules.bool(body.is_new),
    ...(file ? { image_path: '/img/menu/' + file.filename } : {})
  };
}

router.post('/menu-items', menuUpload.single('image'), async (req, res) => {
  const [r] = await pool.query('INSERT INTO MENU_ITEM SET ?', [menuValues(req.body, req.file)]);
  res.status(201).json({ menu_item_id: r.insertId, message: 'Menu item added.' });
});

router.put('/menu-items/:id', menuUpload.single('image'), async (req, res) => {
  const [r] = await pool.query('UPDATE MENU_ITEM SET ? WHERE menu_item_id = ?', [menuValues(req.body, req.file), req.params.id]);
  if (r.affectedRows === 0) throw badRequest('Menu item not found.', 404);
  res.json({ message: 'Menu item updated.' });
});

// DELETE fails with MySQL error 1451 if the item appears on any customer order (FK RESTRICT).
// errors.js turns that into: "This record is still used by other records..."
router.delete('/menu-items/:id', async (req, res) => {
  const [r] = await pool.query('DELETE FROM MENU_ITEM WHERE menu_item_id = ?', [req.params.id]);
  if (r.affectedRows === 0) throw badRequest('Menu item not found.', 404);
  res.json({ message: 'Menu item removed.' });
});

// ===================== Commissary Supply Catalog (CRUD) =====================
router.get('/supply-categories', async (req, res) => {
  const [rows] = await pool.query('SELECT supply_category_id, category_name FROM SUPPLY_CATEGORY ORDER BY supply_category_id');
  res.json(rows);
});

router.get('/supply-items', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT s.*, c.category_name FROM SUPPLY_ITEM s JOIN SUPPLY_CATEGORY c ON c.supply_category_id = s.supply_category_id
      ORDER BY s.supply_category_id, s.supply_item_id`);
  res.json(rows);
});

function supplyValues(body) {
  const unit_price = Number(body.unit_price);
  if (!(unit_price > 0) || unit_price > 99999999.99) throw badRequest('Unit price must be more than 0.');
  return {
    supply_category_id: Number(body.supply_category_id),
    item_name: rules.text(body.item_name, 'Item name', { min: 2, max: 100 }),
    unit: rules.text(body.unit, 'Unit', { max: 30 }),
    unit_price,
    is_in_stock: rules.bool(body.is_in_stock)
  };
}

router.post('/supply-items', async (req, res) => {
  const [r] = await pool.query('INSERT INTO SUPPLY_ITEM SET ?', [supplyValues(req.body)]);
  res.status(201).json({ supply_item_id: r.insertId, message: 'Supply item added.' });
});

router.put('/supply-items/:id', async (req, res) => {
  const [r] = await pool.query('UPDATE SUPPLY_ITEM SET ? WHERE supply_item_id = ?', [supplyValues(req.body), req.params.id]);
  if (r.affectedRows === 0) throw badRequest('Supply item not found.', 404);
  res.json({ message: 'Supply item updated.' });
});

router.delete('/supply-items/:id', async (req, res) => {
  const [r] = await pool.query('DELETE FROM SUPPLY_ITEM WHERE supply_item_id = ?', [req.params.id]);
  if (r.affectedRows === 0) throw badRequest('Supply item not found.', 404);
  res.json({ message: 'Supply item removed.' });
});

// ===================== Active Franchisees =====================
router.get('/accounts', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.user_id, u.full_name, u.email, u.account_status,
            b.branch_id, b.branch_name, b.branch_type, b.city, b.branch_status
       FROM USER_ACCOUNT u LEFT JOIN BRANCH b ON b.user_id = u.user_id
      WHERE u.role = 'Franchisee' ORDER BY b.branch_status, u.user_id`);
  res.json(rows);
});

// POST /api/admin/accounts  -> "Create Branch Account": franchisee login + its branch in one transaction.
// Branch type, address, city and hours are extra fields because BRANCH requires them (NOT NULL).
router.post('/accounts', async (req, res) => {
  const time = /^\d{2}:\d{2}$/;
  if (!time.test(req.body.opening_time || '') || !time.test(req.body.closing_time || '')) throw badRequest('Enter opening and closing times.');
  const password = String(req.body.password || '');
  if (password.length < 8) throw badRequest('Temporary password must be at least 8 characters.');
  const user = {
    full_name: rules.text(req.body.full_name, 'Owner name', { min: 2, max: 100 }),
    email: rules.email(req.body.email),
    password_hash: hashPassword(password),
    role: 'Franchisee'
  };
  const branch = {
    branch_name: rules.text(req.body.branch_name, 'Branch name', { min: 2, max: 100 }),
    branch_type: rules.oneOf(req.body.branch_type, ['Store', 'Food Truck'], 'Branch type'),
    address: rules.text(req.body.address, 'Address', { min: 5, max: 255 }),
    city: rules.text(req.body.city, 'City', { min: 2, max: 60 }),
    opening_time: req.body.opening_time,
    closing_time: req.body.closing_time       // CHECK chk_branch_hours: opening must be before closing
  };
  const id = await withTransaction(async conn => {
    const [u] = await conn.query('INSERT INTO USER_ACCOUNT SET ?', [user]);
    await conn.query('INSERT INTO BRANCH SET ?', [{ ...branch, user_id: u.insertId }]);
    return u.insertId;
  });
  res.status(201).json({ user_id: id, message: `Branch account created for ${branch.branch_name}.` });
});

// PUT /api/admin/accounts/:id/password  -> "Reset password": makes a new temporary password and shows it once.
router.put('/accounts/:id/password', async (req, res) => {
  const temp = crypto.randomBytes(6).toString('base64url');          // e.g. "q3Xv-9aB"
  const [r] = await pool.query("UPDATE USER_ACCOUNT SET password_hash = ? WHERE user_id = ? AND role = 'Franchisee'",
    [hashPassword(temp), req.params.id]);
  if (r.affectedRows === 0) throw badRequest('Franchisee account not found.', 404);
  res.json({ temporary_password: temp, message: 'Password reset. Give the owner this temporary password.' });
});

// PUT /api/admin/accounts/:id/status  { status: 'Active' | 'Inactive' }  -> "Reactivate" / close the branch
router.put('/accounts/:id/status', async (req, res) => {
  const status = rules.oneOf(req.body.status, ['Active', 'Inactive'], 'Status');
  const id = rules.positiveInt(req.params.id, 'User');
  await withTransaction(async conn => {
    const [r] = await conn.query("UPDATE USER_ACCOUNT SET account_status = ? WHERE user_id = ? AND role = 'Franchisee'", [status, id]);
    if (r.affectedRows === 0) throw badRequest('Franchisee account not found.', 404);
    await conn.query('UPDATE BRANCH SET branch_status = ? WHERE user_id = ?', [status === 'Active' ? 'Active' : 'Closed', id]);
  });
  res.json({ message: status === 'Active' ? 'Branch reactivated.' : 'Branch closed and login disabled.' });
});

// ===================== Franchise inquiries =====================
router.get('/inquiries', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT i.*, u.full_name AS handled_by_name FROM FRANCHISE_INQUIRY i
       LEFT JOIN USER_ACCOUNT u ON u.user_id = i.handled_by ORDER BY i.inquiry_id DESC`);
  res.json(rows);
});

// PUT /api/admin/inquiries/:id/status  { status }  -> New -> Contacted -> Under Review -> Approved/Declined
router.put('/inquiries/:id/status', async (req, res) => {
  const id = rules.positiveInt(req.params.id, 'Inquiry');
  const [[inq]] = await pool.query('SELECT inquiry_status FROM FRANCHISE_INQUIRY WHERE inquiry_id = ?', [id]);
  if (!inq) throw badRequest('Inquiry not found.', 404);
  rules.checkNextStatus('inquiry', inq.inquiry_status, req.body.status);
  await pool.query('UPDATE FRANCHISE_INQUIRY SET inquiry_status = ?, handled_by = ? WHERE inquiry_id = ?',
    [req.body.status, adminId(req), id]);
  res.json({ message: `Inquiry is now ${req.body.status}.` });
});

module.exports = router;
