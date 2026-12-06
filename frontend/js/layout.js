// Draws the same header and footer on every public page (Figma: nav bar + Footer component),
// so the links live in one place. Each page has <header id="site-header"> and <footer id="site-footer">.
(function () {
  const page = location.pathname.split('/').pop() || 'index.html';
  const links = [['index.html', 'Home'], ['menu.html', 'Menu'], ['about.html', 'About']];
  const nav = links.map(([href, label]) =>
    `<li><a href="${href}"${href === page ? ' aria-current="page"' : ''}>${label}</a></li>`).join('');

  document.getElementById('site-header').innerHTML = `
    <a class="skip-link" href="#main">Skip to content</a>
    <div class="header-inner">
      <a href="index.html" class="brand"><img src="img/figma/logo-nav.webp" alt="Fatty's American Diner home" width="202" height="134"></a>
      <button class="nav-toggle" aria-expanded="false" aria-controls="main-nav">
        <span class="sr-only">Menu</span><span class="bars" aria-hidden="true"></span>
      </button>
      <nav id="main-nav" aria-label="Main"><ul>${nav}</ul></nav>
      <div class="header-actions">
        <a href="order.html" class="btn">Order Now</a>
        <a href="order.html" class="cart-link" aria-label="Your cart">
          <span class="basket" aria-hidden="true"></span>
          <span class="cart-count" data-cart-count>0</span>
        </a>
      </div>
    </div>`;

  // Footer exactly as the Figma Footer component. FAQs, Terms and Privacy have no designed page yet,
  // so they are shown as text, not links. "Locations & Hours" opens the Order Now branch locator.
  document.getElementById('site-footer').innerHTML = `
    <div class="footer-inner">
      <div class="footer-brand">
        <img src="img/figma/logo-footer.webp" alt="Fatty's American Diner" width="472" height="254" loading="lazy">
        <p>@fattysamericandiner</p>
        <div class="socials">
          <a href="https://www.facebook.com/fattysamericandiner" aria-label="Facebook" rel="noopener" target="_blank"><svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-1.6 19.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 12 2Z"/></svg></a>
          <a href="https://www.instagram.com/fattysamericandiner" aria-label="Instagram" rel="noopener" target="_blank"><svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm5 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm5.5-3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/></svg></a>
          <a href="https://www.tiktok.com/@fattysamericandiner" aria-label="TikTok" rel="noopener" target="_blank"><svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path fill="currentColor" d="M16.6 2h-3.3v13.2a2.9 2.9 0 1 1-2-2.8V9a6.3 6.3 0 1 0 5.3 6.2V8.6a7.8 7.8 0 0 0 4.4 1.4V6.7a4.4 4.4 0 0 1-4.4-4.7Z"/></svg></a>
        </div>
      </div>
      <div class="footer-cols">
        <div><h2>Quick Links</h2><ul>
          <li><a href="index.html">Home</a></li><li><a href="menu.html">Menu</a></li>
          <li><a href="about.html">About Us</a></li><li><a href="order.html">Order Now</a></li></ul></div>
        <div><h2>Information</h2><ul>
          <li><span>FAQs</span></li><li><a href="order.html">Locations &amp; Hours</a></li></ul></div>
      </div>
    </div>
    <div class="footer-bottom">
      <p>© 2026 Fatty's American Diner. All rights reserved.</p>
      <p><span>Terms &amp; Conditions</span><span>Privacy Policy</span>
        <a href="login.html" class="login-dot" aria-label="Franchisee and admin login"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-7.5 9c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6"/></svg></a></p>
    </div>`;

  // Mobile menu button
  const toggle = document.querySelector('.nav-toggle');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!open));
    document.getElementById('main-nav').classList.toggle('open', !open);
  });
  // Shadow under the sticky header once the page scrolls
  const header = document.getElementById('site-header');
  addEventListener('scroll', () => header.classList.toggle('scrolled', scrollY > 10), { passive: true });
  Cart.updateBadge();
})();
