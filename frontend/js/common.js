// Helpers used by every page (public site and portals).

// Calls our API and returns the JSON. Throws an Error with the server's message on failure,
// so pages can show it (for example the referential integrity warning).
async function api(method, url, body) {
  const opts = { method, headers: {} };
  if (body instanceof FormData) opts.body = body;            // file uploads: the browser sets the content type
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ₱1,234 style money
const peso = n => '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

// Escapes text before putting it into HTML, so a name like <script> shows as text instead of running.
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// "2026-12-09 14:03:00" -> "Dec 9, 2026"   (short: "Dec 9")
function niceDate(value, short) {
  if (!value) return '';
  const d = new Date(String(value).replace(' ', 'T'));
  return d.toLocaleDateString('en-PH', short ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
}

// Small pop-up message at the bottom of the screen. role="status" makes screen readers announce it.
function toast(message, isError) {
  let box = document.getElementById('toast');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toast';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
  }
  box.textContent = message;
  box.className = 'toast show' + (isError ? ' error' : '');
  clearTimeout(box._t);
  box._t = setTimeout(() => box.className = 'toast', 4000);
}

// Cut-out "sticker" art from the Figma Menu Hero / Featured carousels, matched by menu item name.
// Items without a sticker use their normal menu photo.
const STICKERS = {
  'XL Hot Honey Chicken Sandwich': '/img/figma/sticker-chicken.webp',
  'Mozzarella Sticks': '/img/figma/sticker-mozzarella.webp',
  'Cheesy Jalapeño Bombs': '/img/figma/sticker-jalapeno.webp'
};
// Sort that puts sticker items in the Figma carousel order (XL Chicken, Mozzarella, Jalapeño).
const stickerOrder = (a, b) => {
  const k = Object.keys(STICKERS), ia = k.indexOf(a.item_name), ib = k.indexOf(b.item_name);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
};

// Fades elements in when they scroll into view (used for menu cards and About sections).
function revealOnScroll(selector) {
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  document.querySelectorAll(selector).forEach(el => io.observe(el));
}

// ---------- Cart (kept in the browser's localStorage until checkout) ----------
const Cart = {
  read() { try { return JSON.parse(localStorage.getItem('fattys-cart')) || []; } catch { return []; } },
  write(lines) { localStorage.setItem('fattys-cart', JSON.stringify(lines)); Cart.updateBadge(true); },
  add(item) {
    const lines = Cart.read();
    const line = lines.find(l => l.id === item.menu_item_id);
    if (line) line.quantity = Math.min(99, line.quantity + 1);
    else lines.push({ id: item.menu_item_id, name: item.item_name, price: item.price, image: item.image_path, quantity: 1, notes: '' });
    Cart.write(lines);
  },
  count() { return Cart.read().reduce((n, l) => n + l.quantity, 0); },
  updateBadge(bump) {
    document.querySelectorAll('[data-cart-count]').forEach(el => {
      el.textContent = Cart.count();
      if (bump) { el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 250); }
    });
  }
};
