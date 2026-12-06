// Password hashing and login checks.
// Passwords are never stored as plain text. We store "salt:hash" made with scrypt,
// a slow hashing function built into Node (no extra package needed).
const crypto = require('crypto');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');                // random per user
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const real = Buffer.from(hash, 'hex');
  // timingSafeEqual compares in constant time so attackers can't guess by measuring speed
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}

// Middleware: lets the request continue only if someone with one of these roles is logged in.
// Example: router.use(requireRole('Admin')) protects every admin route.
function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.session.user;
    if (!user) return res.status(401).json({ error: 'Please log in first.' });
    if (!roles.includes(user.role)) return res.status(403).json({ error: 'You do not have access to this page.' });
    next();
  };
}

module.exports = { hashPassword, verifyPassword, requireRole };
