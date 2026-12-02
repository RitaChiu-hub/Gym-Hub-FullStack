const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  // RDS requires encrypted connections: set DB_SSL=true in production.
  // Leave it unset locally (Postgres.app does not use SSL).
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
});

// Startup check: pool.query() returns the connection automatically
if (process.env.NODE_ENV !== "test") {
  pool.query("SELECT 1")
    .then(() => console.log(" Connected to PostgreSQL"))
    .catch((err) => console.error(" Database connection failed:", err.message));
}

module.exports = pool;