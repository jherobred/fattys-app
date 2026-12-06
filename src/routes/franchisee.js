// Franchisee Portal API (Figma: Franchisee - Dashboard, Order Supplies, Order History).
// Every route needs a logged-in Franchisee with a branch, and every query is limited to that branch.
const express = require('express');
const { pool, withTransaction } = require('../db');
const { requireRole } = require('../auth');
const { badRequest } = require('../errors');
const rules = require('../rules');

const router = express.Router();
router.use(requireRole('Franchisee'));
router.use((req, res, next) => {
  if (!req.session.user.branch_id) return res.status(403).json({ error: 'Your account has no branch yet.' });
  next();
});
const branchOf = req => req.session.user.branch_id;

// GET /api/franchisee/summary  -> the four dashboard cards + "Quick reorder staples"
router.get('/summary', async (req, res) => {
  const b = branchOf(req);
  const [[active]] = await pool.query(
    `SELECT COUNT(*) AS active, SUM(order_status = 'Pending') AS pending,
            SUM(order_status = 'Approved') AS approved, SUM(order_status = 'Dispatched') AS dispatched
       FROM SUPPLY_ORDER WHERE branch_id = ? AND order_status <> 'Delivered'`, [b]);
  const [[next]] = await pool.query(
    `SELECT supply_order_id, preferred_delivery_date FROM SUPPLY_ORDER
      WHERE branch_id = ? AND order_status <> 'Delivered' AND preferred_delivery_date >= CURDATE()
      ORDER BY preferred_delivery_date LIMIT 1`, [b]);
  // Monthly spend: everything ordered this calendar month (by date placed).
  const [[spend]] = await pool.query(
    `SELECT COALESCE(SUM(soi.quantity * soi.unit_price), 0) AS monthly_spend
       FROM SUPPLY_ORDER so JOIN SUPPLY_ORDER_ITEM soi ON soi.supply_order_id = so.supply_order_id
      WHERE so.branch_id = ? AND so.date_placed >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`, [b]);
  // Staples: the in-stock items this branch orders most often (top 6).
  const [staples] = await pool.query(
    `SELECT si.supply_item_id, si.item_name, si.unit, si.unit_price, COUNT(soi.supply_order_id) AS times
       FROM SUPPLY_ITEM si
       LEFT JOIN SUPPLY_ORDER_ITEM soi ON soi.supply_item_id = si.supply_item_id
       LEFT JOIN SUPPLY_ORDER so ON so.supply_order_id = soi.supply_order_id AND so.branch_id = ?
      WHERE si.is_in_stock = TRUE
      GROUP BY si.supply_item_id
      ORDER BY SUM(so.branch_id IS NOT NULL) DESC, si.supply_item_id
      LIMIT 6`, [b]);
  res.json({ ...active, next_delivery: next || null, monthly_spend: spend.monthly_spend, staples });
});

// GET /api/franchisee/catalog  -> supply items and categories for Order Supplies
router.get('/catalog', async (req, res) => {
  const [categories] = await pool.query('SELECT supply_category_id, category_name FROM SUPPLY_CATEGORY ORDER BY supply_category_id');
  const [items] = await pool.query(
    `SELECT supply_item_id, supply_category_id, item_name, unit, unit_price, is_in_stock
       FROM SUPPLY_ITEM ORDER BY supply_category_id, supply_item_id`);
  res.json({ categories, items });
});

// GET /api/franchisee/supply-orders  -> this branch's order history
router.get('/supply-orders', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT so.supply_order_id, so.date_placed, so.preferred_delivery_date, so.order_status,
            SUM(soi.quantity) AS item_count, SUM(soi.quantity * soi.unit_price) AS total
       FROM SUPPLY_ORDER so JOIN SUPPLY_ORDER_ITEM soi ON soi.supply_order_id = so.supply_order_id
      WHERE so.branch_id = ?
      GROUP BY so.supply_order_id ORDER BY so.supply_order_id DESC`, [branchOf(req)]);
  res.json(rows);
});

// GET /api/franchisee/supply-orders/:id  -> itemized receipt
router.get('/supply-orders/:id', async (req, res) => {
  const id = rules.positiveInt(req.params.id, 'Order number');
  const [[order]] = await pool.query(
    'SELECT * FROM SUPPLY_ORDER WHERE supply_order_id = ? AND branch_id = ?', [id, branchOf(req)]);
  if (!order) throw badRequest('Supply order not found.', 404);
  const [items] = await pool.query(
    `SELECT si.item_name, si.unit, soi.quantity, soi.unit_price, soi.is_packed
       FROM SUPPLY_ORDER_ITEM soi JOIN SUPPLY_ITEM si ON si.supply_item_id = soi.supply_item_id
      WHERE soi.supply_order_id = ?`, [id]);
  res.json({ ...order, items });
});

// POST /api/franchisee/supply-orders  { preferred_delivery_date, supply_order_notes, items:[{id, quantity}] }
// Supply transaction step 1 of 2 (role: Franchisee). The admin does step 2 in admin.js.
router.post('/supply-orders', async (req, res) => {
  const date = String(req.body.preferred_delivery_date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('Pick a preferred delivery date.');
  const notes = rules.text(req.body.supply_order_notes, 'Delivery notes', { max: 255, optional: true });
  const lines = rules.mergeLines(req.body.items);

  const result = await withTransaction(async conn => {
    const ids = [...lines.keys()];
    const [items] = await conn.query(
      'SELECT supply_item_id, item_name, unit_price, is_in_stock FROM SUPPLY_ITEM WHERE supply_item_id IN (?)', [ids]);
    if (items.length !== ids.length) throw badRequest('One of the supply items does not exist.');
    const out = items.find(i => !i.is_in_stock);
    if (out) throw badRequest(`${out.item_name} is out of stock at the commissary.`);

    // The CHECK constraint chk_supply_order_date rejects dates that are not after today.
    const [r] = await conn.query(
      'INSERT INTO SUPPLY_ORDER (branch_id, preferred_delivery_date, supply_order_notes) VALUES (?, ?, ?)',
      [branchOf(req), date, notes]);
    const rows = items.map(i => [r.insertId, i.supply_item_id, lines.get(i.supply_item_id).quantity, i.unit_price]);
    await conn.query('INSERT INTO SUPPLY_ORDER_ITEM (supply_order_id, supply_item_id, quantity, unit_price) VALUES ?', [rows]);
    const total = items.reduce((sum, i) => sum + i.unit_price * lines.get(i.supply_item_id).quantity, 0);
    return { supply_order_id: r.insertId, total };
  });
  res.status(201).json({ ...result, message: `Supply order SO-${result.supply_order_id} sent to the commissary.` });
});

module.exports = router;
