// Turns MySQL errors into short messages the website can show.
// This is where the database's referential integrity (foreign keys) becomes a visible warning:
// MySQL itself blocks the bad row, and we explain why to the user.
function mysqlErrorMessage(err) {
  switch (err.errno) {
    case 1452: // child row points to a parent that doesn't exist (e.g. menu item with category 999)
      return { status: 400, error: 'Referential integrity warning: the linked record does not exist. ' + fkName(err) };
    case 1451: // parent row is still used by child rows (e.g. deleting a menu item that is on past orders)
      return { status: 409, error: 'This record is still used by other records, so it cannot be deleted. ' + fkName(err) };
    case 1062: // UNIQUE constraint (duplicate email, item name, branch name...)
      return { status: 409, error: 'That value already exists. ' + dupName(err) };
    case 3819: // CHECK constraint (bad price, bad phone format, bad status...)
      return { status: 400, error: 'A value breaks a business rule: ' + checkName(err) };
    case 1048: // NOT NULL
      return { status: 400, error: 'A required field is missing.' };
    default:
      return null;
  }
}

function fkName(err) {
  const m = /CONSTRAINT `(\w+)`/.exec(err.sqlMessage || '');
  return m ? `(constraint ${m[1]})` : '';
}
function dupName(err) {
  const m = /for key '[\w.]*?(\w+)'/.exec(err.sqlMessage || '');
  return m ? `(constraint ${m[1]})` : '';
}
function checkName(err) {
  const m = /constraint '(\w+)'/.exec(err.sqlMessage || '');
  return m ? m[1] : 'unknown rule';
}

// Express error handler: the last middleware. Any route that throws ends up here.
function errorHandler(err, req, res, next) {
  const mapped = mysqlErrorMessage(err);
  if (mapped) return res.status(mapped.status).json({ error: mapped.error, code: err.code });
  if (err.status) return res.status(err.status).json({ error: err.message });   // our own thrown errors
  if (err.name === 'MulterError') return res.status(400).json({ error: 'Upload problem: ' + err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
}

// Small helper to throw a "400 Bad Request" with a message from inside a route.
function badRequest(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  return e;
}

module.exports = { errorHandler, badRequest, mysqlErrorMessage };
