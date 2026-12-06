// Entry point: starts the Express web server.
// It serves the website files in /frontend and the JSON API under /api.
const fs = require('fs');
const path = require('path');
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);   // optional settings (see .env.example)

const express = require('express');
const session = require('express-session');
const crypto = require('crypto');
const { errorHandler } = require('./src/errors');

const app = express();

app.use(express.json());                              // reads JSON request bodies into req.body
app.use(session({
  name: 'fattys.sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,                           // no cookie until someone logs in
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 }   // JS can't read it, expires in 8 h
}));
// ponytail: default in-memory session store; logins reset when the server restarts. Use a MySQL session store if this goes online.

// Portal pages: send logged-out visitors (or the wrong role) to the login page before the HTML loads.
app.get('/portal/admin.html', (req, res, next) =>
  req.session.user?.role === 'Admin' ? next() : res.redirect('/login.html?next=admin'));
app.get('/portal/franchisee.html', (req, res, next) =>
  req.session.user?.role === 'Franchisee' ? next() : res.redirect('/login.html?next=franchisee'));

app.use(express.static(path.join(__dirname, 'frontend'), {
  // HTML/CSS/JS are re-checked on every load so an edited page never shows an old copy
  setHeaders: (res, file) => { if (/\.(html|css|js)$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); }
}));                    // HTML, CSS, JS and images

app.use('/api/auth', require('./src/routes/auth'));
app.use('/api', require('./src/routes/public'));
app.use('/api/customer-orders', require('./src/routes/customerOrders'));
app.use('/api/franchisee', require('./src/routes/franchisee'));
app.use('/api/admin', require('./src/routes/admin'));

app.use('/api', (req, res) => res.status(404).json({ error: 'No such API route.' }));
app.use(errorHandler);                                // must be last

const PORT = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(PORT, () => console.log(`Fatty's running at http://localhost:${PORT}`));
}
module.exports = app;
