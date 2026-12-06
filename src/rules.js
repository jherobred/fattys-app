// Business rules shared by several routes. They mirror the INFOMAN Business Rules and Data Dictionary.
const { badRequest } = require('./errors');

// Each status may only move to the next step (no skipping, no going back).
const FLOWS = {
  supply:   { Pending: ['Approved'], Approved: ['Dispatched'], Dispatched: ['Delivered'], Delivered: [] },
  customer: { Pending: ['Preparing'], Preparing: ['Ready'], Ready: ['Completed'], Completed: [] },
  inquiry:  { New: ['Contacted'], Contacted: ['Under Review'], 'Under Review': ['Approved', 'Declined'], Approved: [], Declined: [] }
};

// Payment values exactly as the Data Dictionary lists them for CUSTOMER_ORDER.payment_method
const PAY_ONLINE = 'GCash / Maya / QRPh';
const PAY_CARD = 'Credit or Debit Card';

function checkNextStatus(flow, current, next) {
  const allowed = FLOWS[flow][current] || [];
  if (!allowed.includes(next)) {
    throw badRequest(`Status can't change from ${current} to ${next}. Next allowed: ${allowed.join(' or ') || 'none (final status)'}.`);
  }
}

// Input checks. The database CHECK constraints catch the same things,
// but checking here first gives the user a friendlier message.
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE = /^09[0-9]{9}$/;

function text(value, label, { min = 1, max = 100, optional = false } = {}) {
  const v = String(value ?? '').trim();
  if (!v && optional) return null;
  if (v.length < min || v.length > max) throw badRequest(`${label} must be ${min} to ${max} characters.`);
  return v;
}
function email(value, { optional = false } = {}) {
  const v = String(value ?? '').trim().toLowerCase();
  if (!v && optional) return null;
  if (!EMAIL.test(v) || v.length > 100) throw badRequest('Enter a valid email address, like name@email.com.');
  return v;
}
function phone(value) {
  const v = String(value ?? '').replace(/[\s-]/g, '');
  if (!PHONE.test(v)) throw badRequest('Mobile number must be 11 digits starting with 09, like 09171234567.');
  return v;
}
function oneOf(value, list, label) {
  if (!list.includes(value)) throw badRequest(`${label} must be one of: ${list.join(', ')}.`);
  return value;
}
function positiveInt(value, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw badRequest(`${label} must be a whole number of at least 1.`);
  return n;
}
// Checkboxes and toggles arrive as true/false, "true"/"false", 1/0 or "on".
const bool = v => v === true || v === 1 || v === '1' || v === 'true' || v === 'on';

// Cart lines arrive as [{id, quantity, notes?}]. Same item twice becomes one line,
// because the order-item tables use (order_id, item_id) as a composite primary key.
function mergeLines(lines) {
  if (!Array.isArray(lines) || lines.length === 0) throw badRequest('Add at least one item.');
  const merged = new Map();
  for (const line of lines) {
    const id = positiveInt(line.id, 'Item id');
    const qty = positiveInt(line.quantity, 'Quantity');
    const prev = merged.get(id);
    const notes = text(line.notes, 'Item note', { max: 150, optional: true }) || prev?.notes || null;
    merged.set(id, { quantity: (prev?.quantity || 0) + qty, notes });
  }
  for (const l of merged.values()) if (l.quantity > 99) throw badRequest('Quantity per item is limited to 99.');
  return merged;
}

module.exports = { FLOWS, PAY_ONLINE, PAY_CARD, checkNextStatus, text, email, phone, oneOf, positiveInt, bool, mergeLines };
