// Routes anyone can use without logging in: the menu, the branch list for the Order Now map,
// and placing a pickup order.
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const { pool, withTransaction } = require('../db');
const { badRequest } = require('../errors');
const rules = require('../rules');

const router = express.Router();

// Proof-of-payment uploads go to /uploads/proof, which is NOT served publicly.
// Only the admin can open them (see customerOrders.js).
const PROOF_DIR = path.join(__dirname, '..', '..', 'uploads', 'proof');
const upload = multer({
  storage: multer.diskStorage({
    destination: PROOF_DIR,
    // random file name so customers can't guess or overwrite each other's files
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: 5 * 1024 * 1024 },   // 5 MB
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : badRequest('Proof of payment must be a JPG, PNG or WEBP image.'), ok);
  }
});

// GET /api/menu  -> categories with their available items
router.get('/menu', async (req, res) => {
  const [categories] = await pool.query('SELECT menu_category_id, category_name FROM MENU_CATEGORY ORDER BY menu_category_id');
  const [items] = await pool.query(
    `SELECT menu_item_id, menu_category_id, item_name, description, allergens, price, image_path,
            is_best_seller, is_new
       FROM MENU_ITEM WHERE is_available = TRUE ORDER BY menu_item_id`);
  res.json({ categories, items });
});

// GET /api/branches  -> open branches for the Order Now map and branch cards
router.get('/branches', async (req, res) => {
  const [rows] = await pool.query(
    `SELECT branch_id, branch_name, branch_type, address, city,
            TIME_FORMAT(opening_time, '%H:%i') AS opening_time, TIME_FORMAT(closing_time, '%H:%i') AS closing_time,
            TIME_FORMAT(opening_time, '%l:%i %p') AS opens, TIME_FORMAT(closing_time, '%l:%i %p') AS closes
       FROM BRANCH WHERE branch_status = 'Active' ORDER BY branch_id`);
  res.json(rows);
});

// POST /api/orders  -> customer places a pickup order (multipart form because of the proof image)
router.post('/orders', upload.single('proof'), async (req, res) => {
  try {
    const branch_id = rules.positiveInt(req.body.branch_id, 'Branch');
    const customer_name = rules.text(req.body.customer_name, 'Name', { min: 2, max: 100 });
    const contact_number = rules.phone(req.body.contact_number);
    const customer_email = rules.email(req.body.customer_email, { optional: true });
    const order_notes = rules.text(req.body.order_notes, 'Order notes', { max: 255, optional: true });
    const payment_method = rules.oneOf(req.body.payment_method, [rules.PAY_ONLINE, rules.PAY_CARD], 'Payment method');
    const pickup_time = String(req.body.pickup_time || '');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(pickup_time)) throw badRequest('Choose a pickup time.');
    const lines = rules.mergeLines(JSON.parse(req.body.items || '[]'));

    // Business rule: GCash / Maya / QRPh needs a proof image, card payment must not have one.
    if (payment_method === rules.PAY_ONLINE && !req.file) throw badRequest('Upload a screenshot of your GCash, Maya or QRPh payment.');
    if (payment_method === rules.PAY_CARD && req.file) throw badRequest('Card payments do not need a proof of payment.');
    const proofPath = req.file ? '/uploads/proof/' + req.file.filename : null;

    const order = await withTransaction(async conn => {
      // The branch must be open and the pickup time must fall inside its hours.
      const [[branch]] = await conn.query(
        `SELECT branch_name, TIME_FORMAT(opening_time, '%H:%i') AS o, TIME_FORMAT(closing_time, '%H:%i') AS c
           FROM BRANCH WHERE branch_id = ? AND branch_status = 'Active'`, [branch_id]);
      if (!branch) throw badRequest('That branch is not taking orders right now.');
      if (pickup_time < branch.o || pickup_time > branch.c) {
        throw badRequest(`${branch.branch_name} is open ${branch.o} to ${branch.c}. Pick a time in that range.`);
      }

      // Prices come from the database, never from the browser, so nobody can change what they pay.
      const ids = [...lines.keys()];
      const [items] = await conn.query(
        'SELECT menu_item_id, price FROM MENU_ITEM WHERE is_available = TRUE AND menu_item_id IN (?)', [ids]);
      if (items.length !== ids.length) throw badRequest('One of the items is no longer available. Refresh the menu.');

      const [result] = await conn.query(
        `INSERT INTO CUSTOMER_ORDER (branch_id, customer_name, contact_number, customer_email, pickup_time,
                                     payment_method, proof_of_payment_path, order_notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [branch_id, customer_name, contact_number, customer_email, pickup_time, payment_method, proofPath, order_notes]);
      const orderId = result.insertId;

      const rows = items.map(i => {
        const l = lines.get(i.menu_item_id);
        return [orderId, i.menu_item_id, l.quantity, i.price, l.notes];
      });
      await conn.query(
        'INSERT INTO CUSTOMER_ORDER_ITEM (customer_order_id, menu_item_id, quantity, unit_price, item_notes) VALUES ?', [rows]);

      const total = items.reduce((sum, i) => sum + i.price * lines.get(i.menu_item_id).quantity, 0);
      return { customer_order_id: orderId, total, branch_name: branch.branch_name };
    });

    res.status(201).json({ ...order, message: `Order CO-${order.customer_order_id} placed. Show this number at the counter.` });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});   // don't keep the upload if the order failed
    throw err;
  }
});

module.exports = router;
