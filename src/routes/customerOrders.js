// Customer orders as seen by the Admin (Figma: Admin - Customer Orders).
// This is the "two roles" order transaction: a customer places an order on the public site,
// the admin moves it Pending -> Preparing -> Ready -> Completed.
const express = require('express');
const path = require('path');
const { pool } = require('../db');
const { requireRole } = require('../auth');
const { badRequest } = require('../errors');
const rules = require('../rules');

const router = express.Router();
router.use(requireRole('Admin'));

// GET /api/customer-orders?status=Pending
router.get('/', async (req, res) => {
  const params = [];
  let filter = '';
  if (req.query.status) {
    filter = 'WHERE o.order_status = ?';
    params.push(rules.oneOf(req.query.status, Object.keys(rules.FLOWS.customer), 'Status'));
  }
  const [rows] = await pool.query(
    `SELECT o.customer_order_id, o.customer_name, o.contact_number, o.customer_email,
            TIME_FORMAT(o.pickup_time, '%l:%i %p') AS pickup, o.payment_method, o.order_notes,
            o.proof_of_payment_path IS NOT NULL AS has_proof, o.date_placed, o.order_status, b.branch_name,
            SUM(oi.quantity) AS item_count, SUM(oi.quantity * oi.unit_price) AS total
       FROM CUSTOMER_ORDER o
       JOIN BRANCH b ON b.branch_id = o.branch_id
       JOIN CUSTOMER_ORDER_ITEM oi ON oi.customer_order_id = o.customer_order_id
      ${filter}
      GROUP BY o.customer_order_id
      ORDER BY o.customer_order_id DESC`, params);
  res.json(rows);
});

// GET /api/customer-orders/:id  -> one order with its items
router.get('/:id', async (req, res) => {
  const order = await findOrder(req);
  const [items] = await pool.query(
    `SELECT m.item_name, oi.quantity, oi.unit_price, oi.item_notes FROM CUSTOMER_ORDER_ITEM oi
       JOIN MENU_ITEM m ON m.menu_item_id = oi.menu_item_id WHERE oi.customer_order_id = ?`, [order.customer_order_id]);
  res.json({ ...order, items });
});

// GET /api/customer-orders/:id/proof  -> the uploaded GCash / Maya / QRPh screenshot (admin only)
router.get('/:id/proof', async (req, res) => {
  const order = await findOrder(req);
  if (!order.proof_of_payment_path) throw badRequest('This order has no proof of payment (card payment).', 404);
  res.sendFile(path.join(__dirname, '..', '..', 'uploads', 'proof', path.basename(order.proof_of_payment_path)));
});

// PUT /api/customer-orders/:id/status  { status: "Preparing" }
router.put('/:id/status', async (req, res) => {
  const order = await findOrder(req);
  rules.checkNextStatus('customer', order.order_status, req.body.status);
  await pool.query('UPDATE CUSTOMER_ORDER SET order_status = ? WHERE customer_order_id = ?', [req.body.status, order.customer_order_id]);
  res.json({ message: `Order CO-${order.customer_order_id} is now ${req.body.status}.` });
});

async function findOrder(req) {
  const id = rules.positiveInt(req.params.id, 'Order number');
  const [rows] = await pool.query(
    `SELECT o.*, b.branch_name FROM CUSTOMER_ORDER o JOIN BRANCH b ON b.branch_id = o.branch_id
      WHERE o.customer_order_id = ?`, [id]);
  if (!rows[0]) throw badRequest('Order not found.', 404);
  return rows[0];
}

module.exports = router;
