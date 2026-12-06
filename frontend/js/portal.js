// Shared portal shell: shows who is logged in, handles Logout, and switches views using the URL hash
// (#dashboard, #orders ...) so the browser Back button works and each view can be bookmarked.
const Portal = {
  views: {},
  user: null,

  async start(views, defaultView) {
    Portal.views = views;
    const { user } = await api('GET', '/api/auth/me');
    if (!user) { location.href = '/login.html'; return; }     // session expired
    Portal.user = user;
    document.querySelectorAll('[data-user-name]').forEach(el => el.textContent = user.branch_name || user.full_name);
    document.querySelectorAll('[data-user-initial]').forEach(el => el.textContent = (user.branch_name || user.full_name).replace(/^Fatty's - /, '')[0]);

    document.getElementById('logout').addEventListener('click', async () => {
      await api('POST', '/api/auth/logout');
      location.href = '/login.html';
    });
    window.addEventListener('hashchange', () => Portal.show());
    if (!location.hash) location.hash = defaultView; else Portal.show();
  },

  async show() {
    const name = location.hash.slice(1);
    const view = Portal.views[name];
    if (!view) return;
    document.querySelectorAll('.sidebar nav a').forEach(a => {
      if (a.getAttribute('href') === '#' + name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const main = document.getElementById('view');
    try {
      await view(main);
      main.classList.remove('view'); void main.offsetWidth; main.classList.add('view');   // replay the 250 ms fade-in
    } catch (err) {
      main.innerHTML = `<p class="msg error">${esc(err.message)}</p>`;
    }
    main.focus();
  },

  // Page title block used by every view
  header(title, subtitle) {
    return `<div class="top"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>
      <div class="who"><span class="dot" aria-hidden="true">${esc((Portal.user.branch_name || Portal.user.full_name).replace(/^Fatty's - /, '')[0])}</span>
      <span>${esc(Portal.user.branch_name || Portal.user.full_name)}</span></div></div>`;
  },

  // <select> that only offers the current status and the allowed next ones (same flow as src/rules.js)
  statusSelect(flow, current, attrs) {
    const FLOWS = {
      supply: { Pending: ['Approved'], Approved: ['Dispatched'], Dispatched: ['Delivered'], Delivered: [] },
      customer: { Pending: ['Preparing'], Preparing: ['Ready'], Ready: ['Completed'], Completed: [] },
      inquiry: { New: ['Contacted'], Contacted: ['Under Review'], 'Under Review': ['Approved', 'Declined'], Approved: [], Declined: [] }
    };
    const next = FLOWS[flow][current];
    if (!next.length) return `<span class="pill ${esc(current)}">${esc(current)}</span>`;
    return `<select ${attrs} aria-label="Change status">
      <option value="${esc(current)}" selected>${esc(current)}</option>
      ${next.map(s => `<option value="${esc(s)}">→ ${esc(s)}</option>`).join('')}</select>`;
  }
};
