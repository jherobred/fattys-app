// One shared connection pool for the whole app.
// A pool keeps a few MySQL connections open and lends one to each query,
// which is faster than opening a new connection on every request.
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3399),       // the project's own MySQL, not MySQL80 on 3306
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'fattys_db',
  connectionLimit: 10,
  dateStrings: true,      // return DATE/DATETIME as text like "2026-12-09" instead of JS Date objects
  decimalNumbers: true    // return DECIMAL(10,2) prices as numbers, not strings
});

// Runs fn(conn) inside a transaction: either every query in fn is saved, or none are.
// Used when one action writes to two tables (an order and its order items).
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, withTransaction };
