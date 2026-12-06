// Login, logout and "who am I". There is no public signup: the Figma login says
// "Need access? Contact the commissary admin.", and the admin creates branch accounts.
const express = require('express');
const { pool } = require('../db');
const { verifyPassword } = require('../auth');
const { badRequest } = require('../errors');

const router = express.Router();

// POST /api/auth/login  { email, password, role: 'Franchisee' | 'Admin', remember }
router.post('/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const [rows] = await pool.query(
    `SELECT u.user_id, u.full_name, u.password_hash, u.role, u.account_status, b.branch_id, b.branch_name
       FROM USER_ACCOUNT u LEFT JOIN BRANCH b ON b.user_id = u.user_id
      WHERE u.email = ?`, [email]);
  const user = rows[0];

  // Same message for "no such email" and "wrong password", so attackers can't tell which emails exist.
  if (!user || !verifyPassword(password, user.password_hash)) throw badRequest('Wrong email or password.', 401);
  if (user.account_status !== 'Active') throw badRequest('This account is inactive. Contact the commissary admin.', 403);
  // The Franchisee / Admin tab on the login page must match the account's role.
  if (req.body.role && req.body.role !== user.role) {
    throw badRequest(`This is ${user.role === 'Admin' ? 'an Admin' : 'a Franchisee'} account. Switch to the ${user.role} tab.`, 403);
  }

  // New session id after login (prevents session fixation), then store who is logged in.
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Could not start a session.' });
    req.session.user = {
      user_id: user.user_id, full_name: user.full_name, role: user.role,
      branch_id: user.branch_id, branch_name: user.branch_name
    };
    // "Remember me": keep the login for 30 days. Otherwise the cookie ends when the browser closes.
    req.session.cookie.maxAge = req.body.remember ? 30 * 24 * 60 * 60 * 1000 : null;
    res.json({ user: req.session.user, redirect: user.role === 'Admin' ? '/portal/admin.html' : '/portal/franchisee.html' });
  });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('fattys.sid');
    res.json({ message: 'Logged out.' });
  });
});

// GET /api/auth/me  -> used by the portal pages to check the login on load
router.get('/me', (req, res) => {
  res.json({ user: req.session.user || null });
});

module.exports = router;
