import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { config } from './config.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export const pool = mysql.createPool({
  ...config.mysql,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  dateStrings: true,
  queueLimit: 0,
});

// Keep every session on Beijing time so NOW()/CURDATE() match stored business times.
pool.on('connection', (conn) => {
  conn.query("SET time_zone = '+08:00'");
});

export const db = {
  query: (sql, params) => pool.query(sql, params).then(([rows]) => rows),
  one: (sql, params) => pool.query(sql, params).then(([rows]) => rows[0] || null),
  exec: (sql, params) => pool.query(sql, params).then(([result]) => result),
};

/** Creates every table the app needs (idempotent). */
export async function initDb() {
  const schema = fs.readFileSync(path.join(here, 'schema.sql'), 'utf8');
  const conn = await mysql.createConnection({
    ...config.mysql,
    charset: 'utf8mb4',
    multipleStatements: true,
  });
  try {
    await conn.query(schema);
    await upgradeSchema(conn);
  } finally {
    await conn.end();
  }
}

/** Adds columns introduced after the first release (idempotent). */
async function upgradeSchema(conn) {
  const [cols] = await conn.query(
    `SELECT COLUMN_NAME AS name
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users'`,
    [config.mysql.database],
  );
  const existing = new Set(cols.map((c) => c.name));
  const columns = [
    ['bark_key', 'ADD COLUMN bark_key VARCHAR(255) NULL'],
    ['bark_enabled', 'ADD COLUMN bark_enabled TINYINT(1) NOT NULL DEFAULT 0'],
    ['email_notify', 'ADD COLUMN email_notify TINYINT(1) NOT NULL DEFAULT 0'],
  ];
  for (const [name, ddl] of columns) {
    if (!existing.has(name)) {
      await conn.query(`ALTER TABLE users ${ddl}`);
      console.log(`[workgo] schema upgrade: users.${name}`);
    }
  }

  // 角色收敛为 admin / user 两种（旧的 agent / reporter 全部映射为 user）
  const [roleCols] = await conn.query(
    `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`,
    [config.mysql.database],
  );
  const roleType = (roleCols[0] && roleCols[0].type) || '';
  if (roleType.includes('agent') || roleType.includes('reporter')) {
    // 先把 user 加进枚举，再统一改数据，最后收窄为 admin/user 两值
    await conn.query("ALTER TABLE users MODIFY COLUMN role ENUM('reporter','agent','admin','user') NOT NULL DEFAULT 'user'");
    await conn.query("UPDATE users SET role = 'user' WHERE role IN ('agent','reporter')");
    await conn.query("ALTER TABLE users MODIFY COLUMN role ENUM('admin','user') NOT NULL DEFAULT 'user'");
    console.log('[workgo] schema upgrade: users.role -> admin/user');
  }
}

export async function waitForDb(retries = 30, delayMs = 2000) {
  for (let i = 0; i < retries; i += 1) {
    try {
      await pool.query('SELECT 1');
      return true;
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return false;
}
