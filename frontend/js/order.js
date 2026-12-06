// Order Now page (Figma: "Order Now" frame).
// Step 1: map + branch cards from the database. Step 2: after "Select Branch", the cart and pickup checkout.
const listBox = document.getElementById('branch-list');
const checkoutBox = document.getElementById('checkout');
let branches = [], markers = {}, map;

// ---------------- map (Leaflet + OpenStreetMap tiles) ----------------
function setupMap() {
  map = L.map('map', { scrollWheelZoom: false }).setView([14.38, 120.99], 10);   // Cavite / Metro Manila area
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
}

// The database stores the branch address, not coordinates, so we ask OpenStreetMap's Nominatim
// geocoder where the address is. Results are cached in the browser so each address is looked up once.
async function locate(branch) {
  const key = 'geo:' + branch.address;
  const cached = localStorage.getItem(key);
  if (cached) return JSON.parse(cached);
  for (const q of [branch.address, branch.city + ', Philippines']) {
    const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ph&q=' + encodeURIComponent(q);
    const res = await fetch(url).then(r => r.json()).catch(() => []);
    if (res[0]) {
      const pos = [Number(res[0].lat), Number(res[0].lon)];
      localStorage.setItem(key, JSON.stringify(pos));
      return pos;
    }
  }
  return null;
}

async function placePins() {
  const points = [];
  for (const b of branches) {
    const pos = await locate(b);
    if (!pos) continue;
    points.push(pos);
    const icon = L.divIcon({ className: '', html: '<div class="pin"><span></span></div>', iconSize: [44, 44], iconAnchor: [22, 22] });
    markers[b.branch_id] = L.marker(pos, { icon, title: b.branch_name, keyboard: true }).addTo(map)
      .bindPopup(`<strong>${esc(b.branch_name)}</strong><br>${esc(b.opens)} – ${esc(b.closes)}`)
      .on('click', () => focusCard(b.branch_id));
  }
  if (points.length) map.fitBounds(points, { padding: [60, 60], maxZoom: 13 });
}

function focusCard(id) {
  document.querySelectorAll('.branch-card').forEach(c => c.classList.toggle('focus', c.dataset.id === String(id)));
  document.querySelector(`.branch-card[data-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------------- step 1: branch cards (Figma: "Order Branch Card") ----------------
function drawBranches() {
  listBox.innerHTML = branches.map(b => `
    <article class="branch-card" data-id="${b.branch_id}">
      <h3>${esc(b.branch_name)}</h3>
      <p>${esc(b.address)}</p>
      <p>${esc(b.branch_type)} · Open daily ${esc(b.opens)} – ${esc(b.closes)}</p>
      <button class="btn btn-yellow" data-select="${b.branch_id}">Select Branch</button>
    </article>`).join('') || '<p class="empty">No branches are open right now.</p>';
}
listBox.addEventListener('mouseover', e => {
  const card = e.target.closest('.branch-card');
  if (card && markers[card.dataset.id]) markers[card.dataset.id].getElement()?.firstChild.classList.add('active');
});
listBox.addEventListener('mouseout', e => {
  const card = e.target.closest('.branch-card');
  if (card && markers[card.dataset.id]) markers[card.dataset.id].getElement()?.firstChild.classList.remove('active');
});
listBox.addEventListener('click', e => {
  const card = e.target.closest('.branch-card');
  if (!card) return;
  const m = markers[card.dataset.id];
  if (m) { map.flyTo(m.getLatLng(), 15, { duration: .6 }); m.openPopup(); }
  if (e.target.matches('[data-select]')) selectBranch(Number(card.dataset.id));
});

// ---------------- step 2: cart + checkout ----------------
function selectBranch(id) {
  localStorage.setItem('fattys-branch', id);
  const b = branches.find(x => x.branch_id === id);
  listBox.hidden = true;
  checkoutBox.hidden = false;
  drawCheckout(b);
}

// Pickup times every 15 minutes inside the branch hours (and not in the past for today).
function pickupTimes(b) {
  const toMin = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes() + 20;   // 20 min prep time
  const out = [];
  for (let m = Math.ceil(Math.max(toMin(b.opening_time), nowMin) / 15) * 15; m <= toMin(b.closing_time); m += 15) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0'), mm = String(m % 60).padStart(2, '0');
    const label = new Date(2000, 0, 1, m / 60, m % 60).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
    out.push(`<option value="${hh}:${mm}">${label}</option>`);
  }
  return out.join('');
}

function drawCheckout(b) {
  const times = pickupTimes(b);
  checkoutBox.innerHTML = `
    <h2>Your Order</h2>
    <p>Pickup at <strong>${esc(b.branch_name)}</strong> · <button class="link-btn" id="change">Change branch</button></p>
    <div id="cart-lines"></div>
    <div class="total-row"><span>Total</span><span id="cart-total">₱0</span></div>
    <p><a href="menu.html">+ Add items from the menu</a></p>
    <form id="checkout-form" novalidate>
      <div class="field"><label for="customer_name">Your name</label>
        <input type="text" id="customer_name" name="customer_name" required minlength="2" maxlength="100" autocomplete="name"></div>
      <div class="field"><label for="contact_number">Mobile number</label>
        <p class="hint" id="m-hint">11 digits starting with 09, for example <i>09171234567</i>.</p>
        <input type="tel" id="contact_number" name="contact_number" required pattern="09[0-9]{9}" maxlength="11" inputmode="numeric" autocomplete="tel" aria-describedby="m-hint"></div>
      <div class="field"><label for="customer_email">Email (optional)</label>
        <input type="email" id="customer_email" name="customer_email" maxlength="100" autocomplete="email"></div>
      <div class="field"><label for="pickup_time">Pickup time</label>
        ${times ? `<select id="pickup_time" name="pickup_time" required>${times}</select>`
                : `<p class="form-msg error">This branch is closed for the rest of today.</p>`}</div>
      <fieldset class="field"><legend>Payment</legend>
        <label class="choice"><input type="radio" name="payment_method" value="GCash / Maya / QRPh" checked> GCash / Maya / QRPh</label>
        <label class="choice"><input type="radio" name="payment_method" value="Credit or Debit Card"> Credit or Debit Card</label></fieldset>
      <div class="field" id="proof-field"><label for="proof">Proof of payment</label>
        <p class="hint" id="p-hint">Pay the total by GCash, Maya or QRPh, then upload the screenshot (JPG, PNG or WEBP, up to 5 MB).</p>
        <input type="file" id="proof" name="proof" accept="image/jpeg,image/png,image/webp" aria-describedby="p-hint"></div>
      <div class="field"><label for="order_notes">Order notes (optional)</label>
        <textarea id="order_notes" name="order_notes" rows="2" maxlength="255"></textarea></div>
      <button class="btn btn-maroon" type="submit" id="place" style="width: 100%" ${times ? '' : 'disabled'}>Place Order</button>
      <p class="form-msg error" id="checkout-msg" role="alert"></p>
    </form>`;
  document.getElementById('change').onclick = () => { checkoutBox.hidden = true; listBox.hidden = false; };
  const form = document.getElementById('checkout-form');
  const syncProof = () => {
    const online = form.payment_method.value === 'GCash / Maya / QRPh';
    document.getElementById('proof-field').hidden = !online;
    form.proof.required = online;
  };
  form.addEventListener('change', e => { if (e.target.name === 'payment_method') syncProof(); });
  syncProof();
  drawCart();
  form.addEventListener('submit', e => placeOrder(e, b));
}

function drawCart() {
  const box = document.getElementById('cart-lines');
  const lines = Cart.read();
  box.innerHTML = lines.length ? lines.map((l, i) => `
    <div class="cart-line">
      <img src="${esc(l.image || 'img/figma/logo-full.webp')}" alt="" width="64" height="48">
      <div><strong>${esc(l.name)}</strong><br>${peso(l.price)}</div>
      <div class="stepper">
        <button type="button" data-i="${i}" data-d="-1" aria-label="Remove one ${esc(l.name)}">−</button>
        <output>${l.quantity}</output>
        <button type="button" data-i="${i}" data-d="1" aria-label="Add one ${esc(l.name)}">+</button>
      </div>
      <input class="note" type="text" data-note="${i}" maxlength="150" placeholder="Note for this item (optional)" value="${esc(l.notes)}" aria-label="Note for ${esc(l.name)}">
    </div>`).join('') : '<p class="empty">Your cart is empty. <a href="menu.html">Browse the menu</a>.</p>';
  document.getElementById('cart-total').textContent = peso(lines.reduce((s, l) => s + l.price * l.quantity, 0));
  const place = document.getElementById('place');
  if (place && !lines.length) place.disabled = true;
  box.onclick = e => {
    const btn = e.target.closest('button[data-i]'); if (!btn) return;
    const all = Cart.read(), line = all[btn.dataset.i];
    line.quantity = Math.min(99, line.quantity + Number(btn.dataset.d));
    if (line.quantity < 1) all.splice(btn.dataset.i, 1);
    Cart.write(all); drawCart();
  };
  box.onchange = e => {
    if (!e.target.dataset.note) return;
    const all = Cart.read(); all[e.target.dataset.note].notes = e.target.value; Cart.write(all);
  };
}

async function placeOrder(e, b) {
  e.preventDefault();
  const form = e.target, msg = document.getElementById('checkout-msg'), btn = document.getElementById('place');
  msg.textContent = '';
  if (!Cart.count()) { msg.textContent = 'Your cart is empty.'; return; }
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const data = new FormData(form);                                  // includes the proof file
  if (form.payment_method.value !== 'GCash / Maya / QRPh') data.delete('proof');
  data.set('branch_id', b.branch_id);
  data.set('items', JSON.stringify(Cart.read().map(l => ({ id: l.id, quantity: l.quantity, notes: l.notes }))));
  btn.disabled = true;
  try {
    const r = await api('POST', '/api/orders', data);
    Cart.write([]);
    checkoutBox.innerHTML = `<h2>Order CO-${r.customer_order_id} placed!</h2>
      <p>Total <strong>${peso(r.total)}</strong>. Pick it up at <strong>${esc(r.branch_name)}</strong> at
      ${esc(form.pickup_time.selectedOptions[0].textContent)}. Show your order number at the counter.</p>
      <a class="btn btn-maroon" href="menu.html">Back to Menu</a>`;
  } catch (err) {
    msg.textContent = err.message;
    btn.disabled = false;
  }
}

// ---------------- start ----------------
setupMap();
api('GET', '/api/branches').then(list => {
  branches = list;
  drawBranches();
  placePins();
  const saved = Number(localStorage.getItem('fattys-branch'));
  if (Cart.count() && branches.some(b => b.branch_id === saved)) selectBranch(saved);   // coming back with a cart
}).catch(err => listBox.innerHTML = `<p class="empty">${esc(err.message)}</p>`);
