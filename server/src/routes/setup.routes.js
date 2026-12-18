import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { setSession } from '../auth.js';

const router = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_-]{2,32}$/;

async function countUsers() {
  const row = await db.one('SELECT COUNT(*) AS c FROM users');
  return Number(row.c);
}

/** Public: lets the SPA decide between the setup wizard and the login screen. */
router.get('/status', async (_req, res) => {
  try {
    const count = await countUsers();
    res.json({ initialized: count > 0, userCount: count });
  } catch (err) {
    // 表还不存在 = 数据库尚未初始化（应用启动时会自动建表）
    res.json({ initialized: false, userCount: 0, schemaPending: true });
  }
});

/**
 * Public, but only allowed exactly once: creates the very first admin account.
 * Body: { username, display_name, password, password_confirm, email? }
 */
router.post('/', async (req, res) => {
  const { username, display_name: displayName, password, password_confirm: passwordConfirm, email } = req.body || {};

  if (!USERNAME_RE.test(String(username || ''))) {
    return res.status(400).json({ error: '账号需为 2–32 位字母、数字、下划线或连字符' });
  }
  if (!String(displayName || '').trim()) {
    return res.status(400).json({ error: '请填写显示名称' });
  }
  if (String(password || '').length < 8) {
    return res.status(400).json({ error: '密码至少 8 位' });
  }
  if (password !== passwordConfirm) {
    return res.status(400).json({ error: '两次输入的密码不一致' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    return res.status(400).json({ error: '邮箱格式不正确' });
  }

  const count = await countUsers();
  if (count > 0) {
    return res.status(409).json({ error: '系统已经初始化，请直接登录', initialized: true });
  }

  const hash = bcrypt.hashSync(String(password), 10);
  let result;
  try {
    result = await db.exec(
      "INSERT INTO users (username, password_hash, display_name, role, email, active, created_at) VALUES (?, ?, ?, 'admin', ?, 1, NOW())",
      [String(username).trim(), hash, String(displayName).trim().slice(0, 80), String(email || '').trim() || null],
    );
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: '该账号已存在，请换一个' });
    }
    throw err;
  }

  const user = await db.one(
    'SELECT id, username, display_name, role, email, created_at FROM users WHERE id = ?',
    [result.insertId],
  );
  setSession(res, user);

  res.status(201).json({
    user,
    initialized: true,
    message: '初始化完成，已以管理员身份登录',
  });
});

export { router as setupRoutes };
