// End-to-end API test. Re-seeds the database, starts the server on a spare port,
// then plays both roles through the real HTTP API.  Run:  npm test
const assert = require('assert');
const { execSync } = require('child_process');
const path = require('path');

execSync('node db/seed.js', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
const app = require('../server');
const { pool } = require('../src/db');

let base;
const results = [];

// A tiny client that remembers its own session cookie (like one browser).
function client() {
  let cookie = '';
  return async (method, url, body, isForm) => {
    const opts = { method, headers: {} };
    if (cookie) opts.headers.cookie = cookie;
    if (body && isForm) opts.body = body;
    else if (body) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const res = await fetch(base + url, opts);
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data };
  };
}

async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', name + ' -> ' + e.message]); }
}

async function main() {
  const server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  const guest = client(), admin = client(), fr = client(), newbie = client();
  const localDate = d => d.toLocaleDateString('en-CA');          // YYYY-MM-DD in this PC's time zone (same as MySQL CURDATE)
  const tomorrow = localDate(new Date(Date.now() + 86400000));
  const today = localDate(new Date());

  await step('Public menu lists 12 available items (French Fries add-on is hidden)', async () => {
    const r = await guest('GET', '/api/menu');
    assert.equal(r.status, 200); assert.equal(r.data.items.length, 12);
  });
  await step('Branches for the Order Now map', async () => {
    assert.equal((await guest('GET', '/api/branches')).data.length, 2);
  });
  await step('Logged-out user gets 401 on franchisee API', async () => {
    assert.equal((await guest('GET', '/api/franchisee/catalog')).status, 401);
  });
  await step('There is no public signup route (404)', async () => {
    assert.equal((await guest('POST', '/api/auth/signup', { email: 'x@y.com' })).status, 404);
  });
  await step('Wrong password is rejected (401)', async () => {
    assert.equal((await admin('POST', '/api/auth/login', { email: 'admin@fattys.ph', password: 'nope' })).status, 401);
  });
  await step('Admin account on the Franchisee tab is rejected (403)', async () => {
    assert.equal((await admin('POST', '/api/auth/login', { email: 'admin@fattys.ph', password: 'Fattys@2026', role: 'Franchisee' })).status, 403);
  });
  await step('Admin logs in on the Admin tab', async () => {
    const r = await admin('POST', '/api/auth/login', { email: 'admin@fattys.ph', password: 'Fattys@2026', role: 'Admin' });
    assert.equal(r.status, 200); assert.equal(r.data.user.role, 'Admin');
  });
  await step('Admin creates a branch account (user + branch in one transaction)', async () => {
    const r = await admin('POST', '/api/admin/accounts', { full_name: 'Liza Ramos', email: 'makati@fattys.ph', password: 'secret123',
      branch_name: "Fatty's - Makati", branch_type: 'Food Truck', address: 'Ayala Triangle Gardens', city: 'Makati City',
      opening_time: '11:00', closing_time: '21:00' });
    assert.equal(r.status, 201, JSON.stringify(r.data));
  });
  await step('Branch hours must be opening < closing (CHECK chk_branch_hours)', async () => {
    const r = await admin('POST', '/api/admin/accounts', { full_name: 'Bad Hours', email: 'bad@fattys.ph', password: 'secret123',
      branch_name: "Fatty's - Bad", branch_type: 'Store', address: 'Somewhere St.', city: 'Pasay City', opening_time: '22:00', closing_time: '10:00' });
    assert.equal(r.status, 400); assert.match(r.data.error, /chk_branch_hours/);
  });
  await step('New branch account can log in; reset password gives a new temp password', async () => {
    assert.equal((await newbie('POST', '/api/auth/login', { email: 'makati@fattys.ph', password: 'secret123', role: 'Franchisee' })).status, 200);
    const [[u]] = await pool.query("SELECT user_id FROM USER_ACCOUNT WHERE email = 'makati@fattys.ph'");
    const r = await admin('PUT', `/api/admin/accounts/${u.user_id}/password`);
    assert.equal(r.status, 200);
    const again = client();
    assert.equal((await again('POST', '/api/auth/login', { email: 'makati@fattys.ph', password: r.data.temporary_password })).status, 200);
  });
  await step('Closing a branch blocks its login and hides it from the map', async () => {
    const [[u]] = await pool.query("SELECT user_id FROM USER_ACCOUNT WHERE email = 'makati@fattys.ph'");
    assert.equal((await admin('PUT', `/api/admin/accounts/${u.user_id}/status`, { status: 'Inactive' })).status, 200);
    assert.equal((await client()('POST', '/api/auth/login', { email: 'makati@fattys.ph', password: 'secret123' })).status, 401);
    assert.equal((await guest('GET', '/api/branches')).data.length, 2);
  });

  await step('Franchisee logs in', async () => {
    assert.equal((await fr('POST', '/api/auth/login', { email: 'taguig@fattys.ph', password: 'Fattys@2026', role: 'Franchisee' })).status, 200);
  });
  await step('Franchisee is blocked from the admin API (403)', async () => {
    assert.equal((await fr('GET', '/api/admin/summary')).status, 403);
    assert.equal((await fr('GET', '/api/customer-orders')).status, 403);
  });
  await step('Franchisee dashboard summary (active orders, spend, staples)', async () => {
    const r = await fr('GET', '/api/franchisee/summary');
    assert.equal(r.status, 200); assert.equal(r.data.staples.length, 6); assert.ok(r.data.active >= 2);
  });

  let soId;
  await step('Franchisee places a supply order (duplicate lines merged, prices from DB)', async () => {
    const r = await fr('POST', '/api/franchisee/supply-orders', {
      preferred_delivery_date: tomorrow, supply_order_notes: 'Test order',
      items: [{ id: 1, quantity: 2 }, { id: 4, quantity: 3 }, { id: 1, quantity: 1 }] });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.total, 3 * 1850 + 3 * 240);
    soId = r.data.supply_order_id;
  });
  await step('Delivery date of today is rejected by CHECK chk_supply_order_date', async () => {
    const r = await fr('POST', '/api/franchisee/supply-orders', { preferred_delivery_date: today, items: [{ id: 1, quantity: 1 }] });
    assert.equal(r.status, 400); assert.match(r.data.error, /chk_supply_order_date/);
  });
  await step('Out-of-stock supply item is rejected', async () => {
    const r = await fr('POST', '/api/franchisee/supply-orders', { preferred_delivery_date: tomorrow, items: [{ id: 20, quantity: 1 }] });
    assert.equal(r.status, 400); assert.match(r.data.error, /out of stock/);
  });
  await step('Admin cannot skip Pending -> Dispatched', async () => {
    assert.equal((await admin('PUT', `/api/admin/supply-orders/${soId}/status`, { status: 'Dispatched' })).status, 400);
  });
  await step('Admin approves the supply order (reviewed_by set)', async () => {
    assert.equal((await admin('PUT', `/api/admin/supply-orders/${soId}/status`, { status: 'Approved' })).status, 200);
    const [[o]] = await pool.query('SELECT reviewed_by FROM SUPPLY_ORDER WHERE supply_order_id = ?', [soId]);
    assert.equal(o.reviewed_by, 1);
  });
  await step('Dispatch is blocked until every item is packed', async () => {
    assert.equal((await admin('PUT', `/api/admin/supply-orders/${soId}/status`, { status: 'Dispatched' })).status, 400);
    for (const id of [1, 4]) {
      assert.equal((await admin('PUT', `/api/admin/supply-orders/${soId}/items/${id}/packed`, { is_packed: true })).status, 200);
    }
    assert.equal((await admin('PUT', `/api/admin/supply-orders/${soId}/status`, { status: 'Dispatched' })).status, 200);
  });
  await step('Supply order filters: status, search', async () => {
    assert.ok((await admin('GET', '/api/admin/supply-orders?status=Dispatched')).data.every(o => o.order_status === 'Dispatched'));
    assert.ok((await admin('GET', '/api/admin/supply-orders?q=General')).data.every(o => o.branch_name.includes('General')));
  });
  await step('Franchisee sees the new status in its order history', async () => {
    assert.equal((await fr('GET', `/api/franchisee/supply-orders/${soId}`)).data.order_status, 'Dispatched');
  });

  const order = (pay, withProof, extra = {}) => {
    const f = new FormData();
    const v = { branch_id: '1', customer_name: 'Test Buyer', contact_number: '09170000000', customer_email: 'buyer@email.com',
      pickup_time: '18:00', payment_method: pay, order_notes: 'Ring the bell',
      items: JSON.stringify([{ id: 4, quantity: 2, notes: 'No pickles' }, { id: 11, quantity: 1 }]), ...extra };
    for (const k in v) f.append(k, v[k]);
    if (withProof) f.append('proof', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'proof.png');
    return guest('POST', '/api/orders', f, true);
  };
  let coId;
  await step('GCash / Maya / QRPh order without proof is rejected', async () => {
    assert.equal((await order('GCash / Maya / QRPh', false)).status, 400);
  });
  await step('Pickup time outside branch hours is rejected', async () => {
    const r = await order('Credit or Debit Card', false, { pickup_time: '08:00' });
    assert.equal(r.status, 400); assert.match(r.data.error, /open/);
  });
  await step('GCash / Maya / QRPh order with proof is accepted (DD columns saved)', async () => {
    const r = await order('GCash / Maya / QRPh', true);
    assert.equal(r.status, 201, JSON.stringify(r.data)); assert.equal(r.data.total, 520);
    coId = r.data.customer_order_id;
    const [[o]] = await pool.query('SELECT customer_email, pickup_time, order_notes FROM CUSTOMER_ORDER WHERE customer_order_id = ?', [coId]);
    assert.equal(o.pickup_time, '18:00:00'); assert.equal(o.order_notes, 'Ring the bell');
    const [[i]] = await pool.query('SELECT item_notes FROM CUSTOMER_ORDER_ITEM WHERE customer_order_id = ? AND menu_item_id = 4', [coId]);
    assert.equal(i.item_notes, 'No pickles');
  });
  await step('Card order is accepted without proof', async () => {
    assert.equal((await order('Credit or Debit Card', false)).status, 201);
  });
  await step('Admin moves the customer order to Preparing, cannot skip to Completed', async () => {
    assert.equal((await admin('PUT', `/api/customer-orders/${coId}/status`, { status: 'Completed' })).status, 400);
    assert.equal((await admin('PUT', `/api/customer-orders/${coId}/status`, { status: 'Preparing' })).status, 200);
  });
  await step('Proof image is admin-only', async () => {
    assert.equal((await guest('GET', `/api/customer-orders/${coId}/proof`)).status, 401);
    assert.equal((await admin('GET', `/api/customer-orders/${coId}/proof`)).status, 200);
  });

  await step('Referential integrity warning: menu item with category 999 (MySQL 1452)', async () => {
    const r = await admin('POST', '/api/admin/menu-items', { menu_category_id: 999, item_name: 'Ghost Burger', price: 250 });
    assert.equal(r.status, 400); assert.match(r.data.error, /Referential integrity warning.*fk_menu_item_cat/);
  });
  await step('Removing a menu item used on orders is blocked (MySQL 1451)', async () => {
    const r = await admin('DELETE', '/api/admin/menu-items/4');
    assert.equal(r.status, 409); assert.match(r.data.error, /fk_coi_item/);
  });
  await step('Admin full CRUD on a menu item, toggles saved as real booleans', async () => {
    const c = await admin('POST', '/api/admin/menu-items', { menu_category_id: 2, item_name: 'Test Burger', price: 199, is_available: 1 });
    assert.equal(c.status, 201);
    assert.equal((await admin('PUT', `/api/admin/menu-items/${c.data.menu_item_id}`, { menu_category_id: 2, item_name: 'Test Burger 2', price: 209, is_available: 0 })).status, 200);
    const [[m]] = await pool.query('SELECT is_available FROM MENU_ITEM WHERE menu_item_id = ?', [c.data.menu_item_id]);
    assert.equal(m.is_available, 0);
    assert.equal((await admin('DELETE', `/api/admin/menu-items/${c.data.menu_item_id}`)).status, 200);
  });
  await step('Supply item inline edit (price + stock toggle)', async () => {
    const r = await admin('PUT', '/api/admin/supply-items/2', { supply_category_id: 1, item_name: 'Bacon Strips', unit: '1 kg', unit_price: 800, is_in_stock: false });
    assert.equal(r.status, 200);
    const [[s]] = await pool.query('SELECT unit_price, is_in_stock FROM SUPPLY_ITEM WHERE supply_item_id = 2');
    assert.equal(s.unit_price, 800); assert.equal(s.is_in_stock, 0);
  });
  await step('Duplicate menu item name is rejected (UNIQUE)', async () => {
    assert.equal((await admin('POST', '/api/admin/menu-items', { menu_category_id: 2, item_name: "Fatty's Original", price: 200 })).status, 409);
  });
  await step('Admin moves inquiry New -> Contacted, cannot jump to Approved', async () => {
    assert.equal((await admin('PUT', '/api/admin/inquiries/1/status', { status: 'Approved' })).status, 400);
    assert.equal((await admin('PUT', '/api/admin/inquiries/1/status', { status: 'Contacted' })).status, 200);
  });
  await step('Dashboard summary has prep progress for today', async () => {
    const r = await admin('GET', '/api/admin/summary');
    assert.equal(r.status, 200); assert.ok(r.data.prep.length > 0);
  });
  await step('Logout ends the session', async () => {
    await fr('POST', '/api/auth/logout');
    assert.equal((await fr('GET', '/api/franchisee/catalog')).status, 401);
  });

  server.close(); await pool.end();
  execSync('node db/seed.js', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });   // leave clean demo data
  const fs = require('fs'), proofDir = path.join(__dirname, '..', 'uploads', 'proof');
  for (const f of fs.readdirSync(proofDir)) if (f !== 'sample-proof.png') fs.unlinkSync(path.join(proofDir, f));
  for (const [s, n] of results) console.log(s, n);
  const failed = results.filter(r => r[0] === 'FAIL').length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
