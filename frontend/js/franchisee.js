// Franchisee Portal views (Figma: Franchisee - Dashboard, Order Supplies, Order History).
// Each view is a function that fills <main id="view">. Data comes from /api/franchisee/* (scoped to this branch by the server).

const picked = new Map();   // supply_item_id -> quantity, kept while moving between views
let catalog = null;
const pill = s => `<span class="pill ${esc(s)}">${esc(s)}</span>`;

// ---------------- Dashboard ----------------
async function dashboard(main) {
  const [s, orders] = await Promise.all([api('GET', '/api/franchisee/summary'), api('GET', '/api/franchisee/supply-orders')]);
  const month = new Date().toLocaleDateString('en-PH', { month: 'short' });
  const lastDay = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  main.innerHTML = Portal.header('Dashboard', "Welcome back — here's your branch at a glance.") + `
    <div class="stats">
      <div class="stat"><div class="label">Active orders</div><div class="num">${s.active || 0}</div>${s.pending || 0} pending · ${s.dispatched || 0} dispatched</div>
      <div class="stat"><div class="label">Next delivery date</div><div class="num">${s.next_delivery ? niceDate(s.next_delivery.preferred_delivery_date, true).toUpperCase() : '—'}</div>${s.next_delivery ? 'Order #SO-' + s.next_delivery.supply_order_id : 'No upcoming delivery'}</div>
      <div class="stat"><div class="label">Monthly spend</div><div class="num">${peso(s.monthly_spend)}</div>${month} 1 – ${month} ${lastDay}</div>
      <a class="cta" href="#supplies"><strong>+ Place a new supply order</strong><span>Browse the commissary catalog →</span></a>
    </div>
    <div class="grid-2">
      <section class="panel">
        <div class="top" style="margin-bottom: 12px"><h2>Recent Supply Orders</h2><a class="link" href="#history">View all →</a></div>
        ${orders.length ? `<div class="table-wrap"><table><thead><tr><th>Order #</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th></tr></thead><tbody>
          ${orders.slice(0, 5).map(o => `<tr><td>SO-${o.supply_order_id}</td><td>${niceDate(o.date_placed, true)}</td><td>${o.item_count}</td>
            <td>${peso(o.total)}</td><td>${pill(o.order_status)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No supply orders yet.</p>'}
      </section>
      <section class="panel"><h2>Quick Reorder Staples</h2>
        ${s.staples.map(i => `<div class="staple"><div><strong>${esc(i.item_name)}</strong><small>${esc(i.unit)} · ${peso(i.unit_price)}</small></div>
          <button class="btn small" data-reorder="${i.supply_item_id}">Reorder</button></div>`).join('')}
      </section>
    </div>`;
  // "Reorder" adds one of the item to the order and opens Order Supplies
  main.querySelectorAll('[data-reorder]').forEach(b => b.onclick = () => {
    const id = Number(b.dataset.reorder);
    picked.set(id, (picked.get(id) || 0) + 1);
    location.hash = 'supplies';
  });
}

// ---------------- Order Supplies (supply transaction step 1: Franchisee creates the order) ----------------
async function supplies(main) {
  catalog = catalog || await api('GET', '/api/franchisee/catalog');
  const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('en-CA');
  main.innerHTML = Portal.header('Order Supplies', 'Select quantities from the commissary catalog.') + `
    <div class="grid-2">
      <div>
        <div class="panel">
          <label class="search-box"><strong>Search</strong><input type="search" id="q" placeholder="Search the commissary catalog…" aria-label="Search the commissary catalog"></label>
          <div class="toolbar" role="group" aria-label="Category filter" style="margin: 16px 0 0">
            <button class="chip" aria-pressed="true" data-cat="">All</button>
            ${catalog.categories.map(c => `<button class="chip" aria-pressed="false" data-cat="${c.supply_category_id}">${esc(c.category_name)}</button>`).join('')}
          </div>
        </div>
        <div class="catalog" id="catalog"></div>
      </div>
      <form class="panel summary" id="supply-form">
        <div class="top" style="margin-bottom: 8px"><h2 style="margin: 0">Order Summary</h2><span class="tag">STICKY</span></div>
        <p><small class="tag">BRANCH</small><br><strong style="font-size: 22px">${esc(Portal.user.branch_name)}</strong></p>
        <label class="f">Preferred delivery date<span>Must be after today.</span>
          <input type="date" name="preferred_delivery_date" min="${tomorrow}" required></label>
        <label class="f">Delivery notes<textarea name="supply_order_notes" rows="3" maxlength="255" placeholder="Gate code, receiving hours…"></textarea></label>
        <hr style="border: 0; border-top: 2px solid var(--sand)">
        <div class="sum-row"><span>Items selected</span><strong id="sum-count">0</strong></div>
        <div class="sum-row"><span>Subtotal</span><strong id="sum-sub">₱0</strong></div>
        <div class="sum-total"><span>Total</span><span id="sum-total">₱0</span></div>
        <button class="btn dark" style="width: 100%" type="submit">Submit Order</button>
        <p class="msg" id="supply-msg" role="alert"></p>
      </form>
    </div>`;

  let cat = '';
  const draw = () => {
    const q = main.querySelector('#q').value.toLowerCase();
    const items = catalog.items.filter(i => (!cat || i.supply_category_id === Number(cat)) && i.item_name.toLowerCase().includes(q));
    main.querySelector('#catalog').innerHTML = items.map(i => {
      const qty = picked.get(i.supply_item_id) || 0, off = i.is_in_stock ? '' : 'disabled';
      return `<div class="supply ${qty ? 'picked' : ''}">
        <div class="thumb" aria-hidden="true"></div>
        <div><div class="name">${esc(i.item_name)}</div><div class="meta">${esc(i.unit)} · ${peso(i.unit_price)}${i.is_in_stock ? '' : ' · <strong>Out of stock</strong>'}</div></div>
        <div class="stepper">
          <button type="button" data-id="${i.supply_item_id}" data-d="-1" aria-label="Less ${esc(i.item_name)}" ${off}>−</button>
          <input type="number" min="0" max="99" value="${qty}" data-id="${i.supply_item_id}" aria-label="${esc(i.item_name)} quantity" ${off}>
          <button type="button" class="plus" data-id="${i.supply_item_id}" data-d="1" aria-label="More ${esc(i.item_name)}" ${off}>+</button>
        </div></div>`;
    }).join('') || '<p class="empty">No items match.</p>';
    let count = 0, total = 0;
    for (const [id, qty] of picked) {
      const item = catalog.items.find(i => i.supply_item_id === id);
      count += qty; total += qty * item.unit_price;
    }
    main.querySelector('#sum-count').textContent = count;
    main.querySelector('#sum-sub').textContent = peso(total);
    main.querySelector('#sum-total').textContent = peso(total);
  };
  const setQty = (id, qty) => {
    qty = Math.max(0, Math.min(99, qty || 0));
    if (qty) picked.set(id, qty); else picked.delete(id);
  };
  main.querySelector('.toolbar').addEventListener('click', e => {
    const chip = e.target.closest('.chip'); if (!chip) return;
    main.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    cat = chip.dataset.cat; draw();
  });
  main.querySelector('#q').addEventListener('input', draw);
  main.querySelector('#catalog').addEventListener('click', e => {
    const b = e.target.closest('button[data-d]'); if (!b) return;
    const id = Number(b.dataset.id);
    setQty(id, (picked.get(id) || 0) + Number(b.dataset.d)); draw();
  });
  main.querySelector('#catalog').addEventListener('change', e => {
    if (e.target.matches('input')) { setQty(Number(e.target.dataset.id), Number(e.target.value)); draw(); }
  });
  main.querySelector('#supply-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target, msg = main.querySelector('#supply-msg');
    msg.className = 'msg';
    if (!picked.size) { msg.className = 'msg error'; msg.textContent = 'Add at least one item.'; return; }
    if (!form.checkValidity()) { form.reportValidity(); return; }
    try {
      const r = await api('POST', '/api/franchisee/supply-orders', {
        preferred_delivery_date: form.preferred_delivery_date.value,
        supply_order_notes: form.supply_order_notes.value,
        items: [...picked].map(([id, quantity]) => ({ id, quantity }))
      });
      picked.clear();
      toast(r.message);
      location.hash = 'history';
    } catch (err) { msg.className = 'msg error'; msg.textContent = err.message; }
  });
  draw();
}

// ---------------- Order History (status chips with counts + expandable itemized receipt) ----------------
let historyFilter = '';
async function history(main) {
  const orders = await api('GET', '/api/franchisee/supply-orders');
  const count = s => orders.filter(o => !s || o.order_status === s).length;
  const rows = orders.filter(o => !historyFilter || o.order_status === historyFilter);
  main.innerHTML = Portal.header('Order History', 'Every supply order your branch has placed.') + `
    <div class="toolbar" role="group" aria-label="Status filter">
      ${['', 'Pending', 'Approved', 'Dispatched', 'Delivered'].map(s =>
        `<button class="chip" data-filter="${s}" aria-pressed="${s === historyFilter}">${s || 'All'} <small>${count(s)}</small></button>`).join('')}
    </div>
    <div class="table-wrap"><table><thead><tr><th>Order #</th><th>Date Placed</th><th>Delivery Date</th><th>Items</th><th>Total</th><th>Status</th><th>Receipt</th></tr></thead>
    <tbody>${rows.map(o => `<tr><td>SO-${o.supply_order_id}</td><td>${niceDate(o.date_placed, true)}</td><td>${niceDate(o.preferred_delivery_date, true)}</td>
      <td>${o.item_count}</td><td>${peso(o.total)}</td><td>${pill(o.order_status)}</td>
      <td><button class="link" data-receipt="${o.supply_order_id}" aria-expanded="false">View receipt <span class="chev">⌄</span></button></td></tr>`).join('')
      || '<tr><td colspan="7" class="empty">No orders with this status.</td></tr>'}</tbody></table></div>`;
  main.querySelector('.toolbar').onclick = e => {
    const c = e.target.closest('[data-filter]'); if (!c) return;
    historyFilter = c.dataset.filter; Portal.show();
  };
  main.querySelector('tbody').onclick = async e => {
    const b = e.target.closest('[data-receipt]'); if (!b) return;
    const row = b.closest('tr');
    if (b.getAttribute('aria-expanded') === 'true') {                // "Hide receipt"
      row.nextElementSibling.remove();
      b.setAttribute('aria-expanded', 'false'); b.firstChild.textContent = 'View receipt ';
      return;
    }
    const o = await api('GET', '/api/franchisee/supply-orders/' + b.dataset.receipt);
    const total = o.items.reduce((s, i) => s + i.quantity * i.unit_price, 0);
    row.insertAdjacentHTML('afterend', `<tr class="receipt"><td colspan="7"><h3>Itemized receipt · SO-${o.supply_order_id}</h3>
      <table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit</th><th class="num">Line Total</th></tr></thead><tbody>
      ${o.items.map(i => `<tr><td>${esc(i.item_name)} (${esc(i.unit)})</td><td class="num">${i.quantity}</td><td class="num">${peso(i.unit_price)}</td><td class="num">${peso(i.quantity * i.unit_price)}</td></tr>`).join('')}
      <tr><th>TOTAL</th><td></td><td></td><th class="num">${peso(total)}</th></tr></tbody></table>
      ${o.supply_order_notes ? `<p>Notes: ${esc(o.supply_order_notes)}</p>` : ''}</td></tr>`);
    b.setAttribute('aria-expanded', 'true'); b.firstChild.textContent = 'Hide receipt ';
  };
}

Portal.start({ dashboard, supplies, history }, 'dashboard');
