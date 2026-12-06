// Admin Portal views (Figma: Admin - Dashboard, Supply Orders, Customer Orders, Commissary & Menu,
// Franchisees & Inquiries). All data comes from /api/admin/* and /api/customer-orders.
const pill = s => `<span class="pill ${esc(s)}">${esc(s)}</span>`;
const editor = () => document.getElementById('editor');
let liveTimer = null;     // Customer Orders auto-refresh

// Downloads rows as a CSV file (Figma: "Export" / "Export CSV" buttons). Runs in the browser, no server call.
function downloadCsv(name, rows) {
  if (!rows.length) return toast('Nothing to export.', true);
  const cols = Object.keys(rows[0]);
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: name });
  a.click(); URL.revokeObjectURL(a.href);
}

// ---------------- Dashboard ----------------
async function dashboard(main) {
  const [s, queue] = await Promise.all([api('GET', '/api/admin/summary'), api('GET', '/api/admin/supply-orders')]);
  const open = queue.filter(o => o.order_status === 'Pending' || o.order_status === 'Approved').slice(0, 5);
  main.innerHTML = Portal.header('Dashboard', 'Commissary operations overview.') + `
    <div class="stats">
      <div class="stat"><div class="label">Pending supply orders</div><div class="num">${s.pending_supply}</div>Awaiting approval</div>
      <div class="stat"><div class="label">Deliveries due today</div><div class="num">${s.due_today}</div>Across ${s.due_today_branches} branch${s.due_today_branches === 1 ? '' : 'es'}</div>
      <div class="stat"><div class="label">Pending customer orders</div><div class="num">${s.pending_customer}</div>Pickup · ${s.in_progress_customer} in progress</div>
      <div class="stat"><div class="label">New franchise inquiries</div><div class="num">${s.new_inquiries}</div>Not contacted yet</div>
    </div>
    <div class="grid-2">
      <section class="panel">
        <div class="top" style="margin-bottom: 12px"><h2 style="margin: 0">Incoming Supply Orders Queue</h2><a class="link" href="#supply">View all →</a></div>
        ${open.length ? `<div class="table-wrap"><table><thead><tr><th>Order #</th><th>Branch</th><th>Items</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
          ${open.map(o => `<tr><td>SO-${o.supply_order_id}</td><td>${esc(o.branch_name)}</td><td>${o.item_count}</td><td>${peso(o.total)}</td>
            <td>${pill(o.order_status)}</td><td><a class="link" href="#supply" data-slip="${o.supply_order_id}">Review</a></td></tr>`).join('')}
          </tbody></table></div>` : '<p class="empty">No orders waiting.</p>'}
      </section>
      <section class="panel"><h2>Today's Commissary Prep Summary</h2>
        ${s.prep.map(p => `<div class="sum-row" style="color: inherit"><strong>${esc(p.item_name)}</strong><strong>${p.packed} / ${p.ordered} × ${esc(p.unit)}</strong></div>
          <div class="bar" role="img" aria-label="${p.packed} of ${p.ordered} packed"><i style="width: ${Math.round(p.packed / p.ordered * 100)}%"></i></div>`).join('')
          || '<p class="empty">No deliveries scheduled today.</p>'}
        <p class="empty" style="padding: 0">Progress = prepared vs. ordered for today's deliveries</p>
      </section>
    </div>`;
}

// ---------------- Supply Orders + packing slip (supply transaction step 2: Admin processes) ----------------
let sFilter = { status: '', date: '', q: '' }, openSlip = null;
async function supply(main) {
  const qs = new URLSearchParams(Object.entries(sFilter).filter(([, v]) => v)).toString();
  const rows = await api('GET', '/api/admin/supply-orders' + (qs ? '?' + qs : ''));
  if (!rows.some(r => r.supply_order_id === openSlip)) openSlip = rows[0]?.supply_order_id || null;
  main.innerHTML = Portal.header('Supply Orders', 'Review, approve and dispatch franchisee supply orders.') + `
    <div class="toolbar no-print">
      <select id="f-status" aria-label="Status filter">${['', 'Pending', 'Approved', 'Dispatched', 'Delivered'].map(s =>
        `<option value="${s}" ${s === sFilter.status ? 'selected' : ''}>Status: ${s || 'All'}</option>`).join('')}</select>
      <select id="f-date" aria-label="Delivery date filter">${[['', 'Any'], ['today', 'Today'], ['week', 'Next 7 days']].map(([v, l]) =>
        `<option value="${v}" ${v === sFilter.date ? 'selected' : ''}>Delivery date: ${l}</option>`).join('')}</select>
      <label class="search-box"><strong>Search</strong><input id="f-q" type="search" value="${esc(sFilter.q)}" placeholder="Order # or branch" aria-label="Search by order number or branch"></label>
      <button class="btn" id="export">Export</button>
    </div>
    <section class="panel no-print">${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Order #</th><th>Branch</th><th>Delivery</th><th>Items</th><th>Total</th><th>Status (editable)</th><th>Packing slip</th></tr></thead><tbody>
      ${rows.map(o => `<tr class="${o.supply_order_id === openSlip ? 'selected' : ''}"><td>SO-${o.supply_order_id}</td><td>${esc(o.branch_name)}</td>
        <td>${niceDate(o.preferred_delivery_date, true)}</td><td>${o.item_count}</td><td>${peso(o.total)}</td>
        <td>${Portal.statusSelect('supply', o.order_status, `data-so="${o.supply_order_id}"`)}</td>
        <td><button class="link" data-slip="${o.supply_order_id}">Open slip →</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">No supply orders match.</p>'}</section>
    <div id="slip"></div>`;
  main.querySelector('#f-status').onchange = e => { sFilter.status = e.target.value; Portal.show(); };
  main.querySelector('#f-date').onchange = e => { sFilter.date = e.target.value; Portal.show(); };
  let t; main.querySelector('#f-q').oninput = e => { clearTimeout(t); t = setTimeout(() => { sFilter.q = e.target.value; Portal.show().then(() => {
    const q = document.getElementById('f-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 350); };
  main.querySelector('#export').onclick = () => downloadCsv('supply-orders.csv', rows.map(o => ({
    order: 'SO-' + o.supply_order_id, branch: o.branch_name, placed: o.date_placed, delivery: o.preferred_delivery_date,
    items: o.item_count, total: o.total, status: o.order_status })));
  if (openSlip) await drawSlip(openSlip);
}

async function drawSlip(id) {
  const o = await api('GET', '/api/admin/supply-orders/' + id).catch(() => null);
  const box = document.getElementById('slip');
  if (!o || !box) return;
  const packedAll = o.items.every(i => i.is_packed);
  box.innerHTML = `<div class="grid-2">
    <section class="panel"><h2>Packing Slip · SO-${o.supply_order_id}</h2>
      <div class="table-wrap"><table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Packed</th></tr></thead><tbody>
      ${o.items.map(i => `<tr><td>${esc(i.item_name)}</td><td>${i.quantity}</td><td>${esc(i.unit)}</td>
        <td><input type="checkbox" class="toggle" data-pack="${i.supply_item_id}" ${i.is_packed ? 'checked' : ''}
             ${o.order_status === 'Approved' ? '' : 'disabled'} aria-label="${esc(i.item_name)} packed"></td></tr>`).join('')}
      </tbody></table></div>
      ${o.order_status === 'Pending' ? '<p class="empty no-print">Approve the order to start packing.</p>' : ''}</section>
    <section class="panel"><h2>Delivery</h2>
      <p><small class="tag">BRANCH</small><br><strong>${esc(o.branch_name)}</strong><br>${esc(o.address)}</p>
      <p><small class="tag">DELIVERY DATE</small><br><strong>${niceDate(o.preferred_delivery_date)}</strong></p>
      <p><small class="tag">NOTES</small><br>${esc(o.supply_order_notes || 'None')}</p>
      <p><small class="tag">STATUS</small><br>${pill(o.order_status)} ${o.reviewed_by_name ? '· reviewed by ' + esc(o.reviewed_by_name) : ''}</p>
      <div class="no-print" style="display: grid; gap: 10px">
        ${o.order_status === 'Pending' ? `<button class="btn dark" data-move="Approved">Approve order</button>` : ''}
        ${o.order_status === 'Approved' ? `<button class="btn dark" data-move="Dispatched" ${packedAll ? '' : 'disabled'}>Mark as dispatched</button>
          ${packedAll ? '' : '<p class="empty" style="padding: 0">Pack every item first.</p>'}` : ''}
        ${o.order_status === 'Dispatched' ? `<button class="btn dark" data-move="Delivered">Mark as delivered</button>` : ''}
        <button class="btn" onclick="window.print()">Print packing slip</button>
      </div></section></div>`;
  box.onchange = async e => {
    const t = e.target.closest('[data-pack]'); if (!t) return;
    try { await api('PUT', `/api/admin/supply-orders/${id}/items/${t.dataset.pack}/packed`, { is_packed: t.checked }); drawSlip(id); }
    catch (err) { toast(err.message, true); t.checked = !t.checked; }
  };
  box.onclick = async e => {
    const b = e.target.closest('[data-move]'); if (!b) return;
    await moveSupply(id, b.dataset.move);
  };
}

async function moveSupply(id, status) {
  try { toast((await api('PUT', `/api/admin/supply-orders/${id}/status`, { status })).message); }
  catch (err) { toast(err.message, true); }
  Portal.show();
}

// ---------------- Customer Orders (customer transaction: Admin updates status) ----------------
let cFilter = '';
async function customers(main) {
  const rows = await api('GET', '/api/customer-orders' + (cFilter ? '?status=' + cFilter : ''));
  main.innerHTML = Portal.header('Customer Orders', 'Live orders from the public site.') + `
    <div class="toolbar" role="group" aria-label="Status filter">
      ${['', 'Pending', 'Preparing', 'Ready', 'Completed'].map(s =>
        `<button class="chip" data-filter="${s}" aria-pressed="${s === cFilter}">${s || 'All'}</button>`).join('')}
      <span class="live">Live · updates automatically</span>
    </div>
    <section class="panel">${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Order #</th><th>Customer</th><th>Type</th><th>Items</th><th>Total</th><th>Payment</th><th>Proof of payment</th><th>Status</th></tr></thead><tbody>
      ${rows.map(o => `<tr><td>CO-${o.customer_order_id}</td>
        <td>${esc(o.customer_name)}<br><small>${esc(o.contact_number)} · ${esc(o.branch_name)}</small>${o.order_notes ? `<br><small>Note: ${esc(o.order_notes)}</small>` : ''}</td>
        <td>Pickup<br><small>${esc(o.pickup)}</small></td><td>${o.item_count}</td><td>${peso(o.total)}</td><td><span class="pay">${esc(o.payment_method)}</span></td>
        <td>${o.has_proof ? `<a class="link" href="/api/customer-orders/${o.customer_order_id}/proof" target="_blank" rel="noopener">View proof ↗</a>` : '— (card)'}</td>
        <td>${Portal.statusSelect('customer', o.order_status, `data-co="${o.customer_order_id}"`)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="empty">No customer orders.</p>'}</section>`;
  main.querySelector('.toolbar').onclick = e => {
    const c = e.target.closest('[data-filter]'); if (!c) return;
    cFilter = c.dataset.filter; Portal.show();
  };
  // "Live · updates automatically": refresh every 15 s while this view is open and no dropdown is in use
  clearInterval(liveTimer);
  liveTimer = setInterval(() => {
    if (location.hash !== '#customers') return clearInterval(liveTimer);
    if (!document.activeElement?.matches('select')) Portal.show();
  }, 15000);
}

// ---------------- Commissary & Menu (CRUD with inline price edit and toggles) ----------------
let catTab = 'supply', catSearch = '', catCategory = '';
async function catalog(main) {
  const isSupply = catTab === 'supply';
  const [rows, cats] = await Promise.all(isSupply
    ? [api('GET', '/api/admin/supply-items'), api('GET', '/api/admin/supply-categories')]
    : [api('GET', '/api/admin/menu-items'), api('GET', '/api/admin/menu-categories')]);
  const idOf = r => isSupply ? r.supply_item_id : r.menu_item_id;
  const catId = r => isSupply ? r.supply_category_id : r.menu_category_id;
  const shown = rows.filter(r => r.item_name.toLowerCase().includes(catSearch.toLowerCase()) && (!catCategory || String(catId(r)) === catCategory));

  main.innerHTML = Portal.header('Commissary & Menu', 'Manage supply prices, stock and the public menu.') + `
    <div class="tabs" role="tablist">
      <button role="tab" data-tab="supply" aria-selected="${isSupply}">Commissary Supply Catalog</button>
      <button role="tab" data-tab="menu" aria-selected="${!isSupply}">Public Customer Menu</button>
    </div>
    <div class="toolbar">
      <label class="search-box"><strong>Search</strong><input id="c-q" type="search" value="${esc(catSearch)}" placeholder="Search ${isSupply ? 'catalog' : 'menu'} items…" aria-label="Search items"></label>
      <select id="c-cat" aria-label="Category filter"><option value="">Category: All</option>${cats.map(c => {
        const id = isSupply ? c.supply_category_id : c.menu_category_id;
        return `<option value="${id}" ${String(id) === catCategory ? 'selected' : ''}>${esc(c.category_name)}</option>`; }).join('')}</select>
      <button class="btn dark" id="add">+ Add ${isSupply ? 'Item' : 'Menu Item'}</button>
    </div>
    <div class="table-wrap"><table><thead><tr><th>${isSupply ? 'Item' : 'Dish'}</th><th>Category</th>${isSupply ? '<th>Unit</th>' : ''}
      <th>${isSupply ? 'Unit price' : 'Price'} (edit)</th><th>${isSupply ? 'In stock' : 'Available'}</th><th>Actions</th></tr></thead><tbody>
      ${shown.map(r => `<tr><td>${esc(r.item_name)}</td><td>${esc(r.category_name)}</td>${isSupply ? `<td>${esc(r.unit)}</td>` : ''}
        <td><button class="price-pill" data-price="${idOf(r)}" aria-label="Edit price of ${esc(r.item_name)}">${peso(isSupply ? r.unit_price : r.price)}</button></td>
        <td><input type="checkbox" class="toggle" data-flag="${idOf(r)}" ${(isSupply ? r.is_in_stock : r.is_available) ? 'checked' : ''} aria-label="${isSupply ? 'In stock' : 'Available'}: ${esc(r.item_name)}"></td>
        <td><button class="link" data-edit="${idOf(r)}">Edit</button> <button class="link" data-del="${idOf(r)}">Remove</button></td></tr>`).join('')
        || `<tr><td colspan="6" class="empty">No items match.</td></tr>`}
    </tbody></table></div>`;

  const find = id => rows.find(r => idOf(r) === Number(id));
  const base = isSupply ? '/api/admin/supply-items/' : '/api/admin/menu-items/';
  // Sends the whole row back with one field changed (PUT replaces the record).
  const save = async (row, change) => {
    const body = isSupply
      ? { supply_category_id: row.supply_category_id, item_name: row.item_name, unit: row.unit, unit_price: row.unit_price, is_in_stock: row.is_in_stock, ...change }
      : { menu_category_id: row.menu_category_id, item_name: row.item_name, description: row.description, allergens: row.allergens, price: row.price,
          is_available: row.is_available, is_best_seller: row.is_best_seller, is_new: row.is_new, ...change };
    try { toast((await api('PUT', base + idOf(row), body)).message); } catch (err) { toast(err.message, true); }
    Portal.show();
  };

  main.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { catTab = b.dataset.tab; catCategory = ''; Portal.show(); });
  main.querySelector('#c-cat').onchange = e => { catCategory = e.target.value; Portal.show(); };
  let t; main.querySelector('#c-q').oninput = e => { clearTimeout(t); t = setTimeout(() => { catSearch = e.target.value; Portal.show().then(() => {
    const q = document.getElementById('c-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 300); };
  main.querySelector('#add').onclick = () => isSupply ? supplyForm(null, cats) : menuForm(null, cats);
  main.querySelector('tbody').onclick = e => {
    const t = e.target;
    if (t.dataset.edit) isSupply ? supplyForm(find(t.dataset.edit), cats) : menuForm(find(t.dataset.edit), cats);
    if (t.dataset.del) remove(base + t.dataset.del, find(t.dataset.del).item_name);
    if (t.dataset.price) {                                     // inline price edit: click the pill, type, Enter
      const row = find(t.dataset.price);
      t.outerHTML = `<input class="price-input" type="number" min="1" step="0.01" value="${isSupply ? row.unit_price : row.price}" data-editing="${t.dataset.price}" aria-label="New price">`;
      const input = main.querySelector('[data-editing]');
      input.focus(); input.select();
      let done = false;                                       // Enter and blur both fire; save only once
      const commit = () => {
        if (done) return; done = true;
        const v = Number(input.value);
        if (v > 0) save(row, isSupply ? { unit_price: v } : { price: v }); else Portal.show();
      };
      input.onkeydown = k => { if (k.key === 'Enter') commit(); if (k.key === 'Escape') Portal.show(); };
      input.onblur = commit;
    }
  };
  main.querySelector('tbody').onchange = e => {
    if (!e.target.dataset.flag) return;
    const row = find(e.target.dataset.flag);
    save(row, isSupply ? { is_in_stock: e.target.checked } : { is_available: e.target.checked });
  };
}

// DELETE. If MySQL blocks it (error 1451, item used on past orders) the server's warning is shown.
async function remove(url, name) {
  if (!confirm(`Remove "${name}"? This cannot be undone.`)) return;
  try { toast((await api('DELETE', url)).message); Portal.show(); }
  catch (err) { toast(err.message + ' Turn off its toggle to hide it instead.', true); }
}

function menuForm(item, cats) {
  const d = editor();
  d.innerHTML = `<form><h2>${item ? 'Edit' : 'Add'} Menu Item</h2>
    <label class="f">Name<input name="item_name" required maxlength="100" value="${esc(item?.item_name)}"></label>
    <div class="row">
      <label class="f">Category<select name="menu_category_id">${cats.map(c =>
        `<option value="${c.menu_category_id}" ${item?.menu_category_id === c.menu_category_id ? 'selected' : ''}>${esc(c.category_name)}</option>`).join('')}</select></label>
      <label class="f">Price (₱)<input name="price" type="number" min="1" step="0.01" required value="${item?.price ?? ''}"></label>
    </div>
    <label class="f">Description<textarea name="description" maxlength="255" rows="2">${esc(item?.description)}</textarea></label>
    <label class="f">Allergens<input name="allergens" maxlength="255" value="${esc(item?.allergens)}"></label>
    <label class="f">Photo<span>JPG, PNG or WEBP. Leave empty to keep the current photo.</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp"></label>
    <label class="check"><input type="checkbox" name="is_available" ${!item || item.is_available ? 'checked' : ''}> Available on the public menu</label>
    <label class="check"><input type="checkbox" name="is_best_seller" ${item?.is_best_seller ? 'checked' : ''}> Best seller</label>
    <label class="check"><input type="checkbox" name="is_new" ${item?.is_new ? 'checked' : ''}> New (also shows in What's New)</label>
    <p class="toolbar"><button class="btn dark" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button></p>
    <p class="msg error" role="alert"></p></form>`;
  d.showModal();
  const form = d.querySelector('form');
  form.querySelector('[data-close]').onclick = () => d.close();
  form.onsubmit = async e => {
    e.preventDefault();
    if (!form.checkValidity()) return form.reportValidity();
    const fd = new FormData(form);
    for (const k of ['is_available', 'is_best_seller', 'is_new']) fd.set(k, form[k].checked);
    if (!form.image.files.length) fd.delete('image');
    try {
      const r = await api(item ? 'PUT' : 'POST', '/api/admin/menu-items' + (item ? '/' + item.menu_item_id : ''), fd);
      d.close(); toast(r.message); Portal.show();
    } catch (err) { form.querySelector('.msg').textContent = err.message; }
  };
}

function supplyForm(item, cats) {
  const d = editor();
  d.innerHTML = `<form><h2>${item ? 'Edit' : 'Add'} Supply Item</h2>
    <label class="f">Name<input name="item_name" required maxlength="100" value="${esc(item?.item_name)}"></label>
    <div class="row">
      <label class="f">Category<select name="supply_category_id">${cats.map(c =>
        `<option value="${c.supply_category_id}" ${item?.supply_category_id === c.supply_category_id ? 'selected' : ''}>${esc(c.category_name)}</option>`).join('')}</select></label>
      <label class="f">Unit<span>e.g. Box of 40</span><input name="unit" required maxlength="30" value="${esc(item?.unit)}"></label>
    </div>
    <label class="f">Unit price (₱)<input name="unit_price" type="number" min="1" step="0.01" required value="${item?.unit_price ?? ''}"></label>
    <label class="check"><input type="checkbox" name="is_in_stock" ${!item || item.is_in_stock ? 'checked' : ''}> In stock</label>
    <p class="toolbar"><button class="btn dark" type="submit">Save</button><button class="btn" type="button" data-close>Cancel</button></p>
    <p class="msg error" role="alert"></p></form>`;
  d.showModal();
  const form = d.querySelector('form');
  form.querySelector('[data-close]').onclick = () => d.close();
  form.onsubmit = async e => {
    e.preventDefault();
    if (!form.checkValidity()) return form.reportValidity();
    const body = Object.fromEntries(new FormData(form));
    body.is_in_stock = form.is_in_stock.checked;
    try {
      const r = await api(item ? 'PUT' : 'POST', '/api/admin/supply-items' + (item ? '/' + item.supply_item_id : ''), body);
      d.close(); toast(r.message); Portal.show();
    } catch (err) { form.querySelector('.msg').textContent = err.message; }
  };
}

// ---------------- Franchisees & Inquiries ----------------
let peopleTab = 'accounts', pSearch = '', iStatus = '';
async function people(main) {
  const [accounts, inquiries] = await Promise.all([api('GET', '/api/admin/accounts'), api('GET', '/api/admin/inquiries')]);
  const q = pSearch.toLowerCase();
  const acc = accounts.filter(a => `${a.branch_name} ${a.full_name} ${a.email}`.toLowerCase().includes(q));
  const inq = inquiries.filter(i => `${i.applicant_name} ${i.email} ${i.preferred_location}`.toLowerCase().includes(q) && (!iStatus || i.inquiry_status === iStatus));
  const isAcc = peopleTab === 'accounts';
  main.innerHTML = Portal.header('Franchisees & Inquiries', 'Branch accounts and franchise leads.') + `
    <div class="tabs" role="tablist">
      <button role="tab" data-tab="accounts" aria-selected="${isAcc}">Active Franchisees</button>
      <button role="tab" data-tab="inquiries" aria-selected="${!isAcc}">Franchise Inquiries</button>
    </div>
    ${isAcc ? `<div class="grid-2">
      <div>
        <div class="toolbar"><label class="search-box"><strong>Search</strong><input id="p-q" type="search" value="${esc(pSearch)}" placeholder="Search branches…" aria-label="Search branches"></label></div>
        <div class="table-wrap"><table><thead><tr><th>Branch</th><th>Owner</th><th>Login email</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        ${acc.map(a => `<tr><td>${esc(a.branch_name || '—')}</td><td>${esc(a.full_name)}</td><td>${esc(a.email)}</td>
          <td>${pill(a.branch_status || a.account_status)}</td>
          <td>${a.account_status === 'Active'
            ? `<button class="link" data-reset="${a.user_id}">Reset password</button> <button class="link" data-status="Inactive" data-user="${a.user_id}">Close</button>`
            : `<button class="link" data-status="Active" data-user="${a.user_id}">Reactivate</button>`}</td></tr>`).join('')
          || '<tr><td colspan="5" class="empty">No branches match.</td></tr>'}
        </tbody></table></div>
      </div>
      <form class="panel" id="new-account"><h2>Create Branch Account</h2>
        <label class="f">Branch name<input name="branch_name" required maxlength="100" placeholder="e.g. Fatty's - Makati"></label>
        <label class="f">Owner name<input name="full_name" required maxlength="100" placeholder="Full name"></label>
        <label class="f">Login email<input name="email" type="email" required maxlength="100" placeholder="name@branch.com"></label>
        <label class="f">Temporary password<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
        <details><summary style="cursor: pointer; font-weight: 700; margin-bottom: 10px">Branch details (required by the database)</summary>
          <div class="row"><label class="f">Type<select name="branch_type"><option>Store</option><option>Food Truck</option></select></label>
            <label class="f">City<input name="city" required maxlength="60"></label></div>
          <label class="f">Address<input name="address" required maxlength="255"></label>
          <div class="row"><label class="f">Opens<input name="opening_time" type="time" required value="10:00"></label>
            <label class="f">Closes<input name="closing_time" type="time" required value="22:00"></label></div>
        </details>
        <button class="btn dark" type="submit" style="width: 100%">Create account</button>
        <p class="msg error" role="alert"></p></form>
    </div>` : `
      <div class="toolbar">
        <label class="search-box"><strong>Search</strong><input id="p-q" type="search" value="${esc(pSearch)}" placeholder="Search inquiries…" aria-label="Search inquiries"></label>
        <select id="i-status" aria-label="Status filter">${['', 'New', 'Contacted', 'Under Review', 'Approved', 'Declined'].map(s =>
          `<option value="${s}" ${s === iStatus ? 'selected' : ''}>Status: ${s || 'All'}</option>`).join('')}</select>
        <button class="btn" id="export">Export CSV</button>
      </div>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Preferred location</th><th>Received</th><th>Status</th><th></th></tr></thead><tbody>
      ${inq.map(i => `<tr><td>${esc(i.applicant_name)}</td><td>${esc(i.email)}</td><td>${esc(i.phone)}</td><td>${esc(i.preferred_location)}</td>
        <td>${niceDate(i.date_received, true)}</td><td>${pill(i.inquiry_status)}</td><td><button class="link" data-view="${i.inquiry_id}">View</button></td></tr>`).join('')
        || '<tr><td colspan="7" class="empty">No inquiries match.</td></tr>'}
      </tbody></table></div>`}`;

  main.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { peopleTab = b.dataset.tab; pSearch = ''; Portal.show(); });
  let t; main.querySelector('#p-q').oninput = e => { clearTimeout(t); t = setTimeout(() => { pSearch = e.target.value; Portal.show().then(() => {
    const q = document.getElementById('p-q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }); }, 300); };

  if (isAcc) {
    main.querySelector('#new-account').onsubmit = async e => {
      e.preventDefault();
      const form = e.target;
      if (!form.checkValidity()) { form.querySelector('details').open = true; return form.reportValidity(); }
      try { toast((await api('POST', '/api/admin/accounts', Object.fromEntries(new FormData(form)))).message); Portal.show(); }
      catch (err) { form.querySelector('.msg').textContent = err.message; }
    };
    main.querySelector('tbody').onclick = async e => {
      const b = e.target;
      if (b.dataset.reset) {
        if (!confirm('Reset this password? The old one stops working.')) return;
        try {
          const r = await api('PUT', `/api/admin/accounts/${b.dataset.reset}/password`);
          const d = editor();
          d.innerHTML = `<h2>Temporary password</h2><p>${esc(r.message)}</p>
            <p style="font-size: 28px; font-weight: 700; letter-spacing: 2px">${esc(r.temporary_password)}</p>
            <p class="toolbar"><button class="btn dark" data-close>Done</button></p>`;
          d.showModal(); d.querySelector('[data-close]').onclick = () => d.close();
        } catch (err) { toast(err.message, true); }
      }
      if (b.dataset.status) {
        try { toast((await api('PUT', `/api/admin/accounts/${b.dataset.user}/status`, { status: b.dataset.status })).message); }
        catch (err) { toast(err.message, true); }
        Portal.show();
      }
    };
  } else {
    main.querySelector('#i-status').onchange = e => { iStatus = e.target.value; Portal.show(); };
    main.querySelector('#export').onclick = () => downloadCsv('franchise-inquiries.csv', inq.map(i => ({
      name: i.applicant_name, email: i.email, phone: i.phone, location: i.preferred_location, setup: i.preferred_setup,
      message: i.message, received: i.date_received, status: i.inquiry_status })));
    main.querySelector('tbody').onclick = e => {
      const id = e.target.dataset.view; if (!id) return;
      const i = inquiries.find(x => x.inquiry_id === Number(id));
      const d = editor();
      d.innerHTML = `<h2>${esc(i.applicant_name)}</h2>
        <p>${esc(i.email)} · ${esc(i.phone)}</p>
        <p><strong>Preferred:</strong> ${esc(i.preferred_setup)} in ${esc(i.preferred_location)}</p>
        <p><strong>Message:</strong> ${esc(i.message || 'None')}</p>
        <p><strong>Received:</strong> ${niceDate(i.date_received)}${i.handled_by_name ? ' · handled by ' + esc(i.handled_by_name) : ''}</p>
        <p><strong>Status:</strong> ${Portal.statusSelect('inquiry', i.inquiry_status, `data-inq="${i.inquiry_id}"`)}</p>
        <p class="toolbar"><button class="btn dark" data-close>Close</button></p>`;
      d.showModal(); d.querySelector('[data-close]').onclick = () => d.close();
    };
  }
}

// Status dropdowns shared by several views
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.so) return moveSupply(t.dataset.so, t.value);
  const url = t.dataset.co ? `/api/customer-orders/${t.dataset.co}/status` : t.dataset.inq ? `/api/admin/inquiries/${t.dataset.inq}/status` : null;
  if (!url) return;
  try { toast((await api('PUT', url, { status: t.value })).message); } catch (err) { toast(err.message, true); }
  if (t.dataset.inq) editor().close();
  Portal.show();
});
// "Open slip" / "Review": remember which order to show on the Supply Orders view
document.addEventListener('click', e => {
  const s = e.target.closest('[data-slip]');
  if (!s) return;
  openSlip = Number(s.dataset.slip);
  if (location.hash === '#supply') { e.preventDefault(); Portal.show(); }
});

Portal.start({ dashboard, supply, customers, catalog, people }, 'dashboard');
