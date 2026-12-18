import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, setSession, clearSession, requireAuth } from '../auth.js';

const router = express.Router();

router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: '请输入账号和密码' });
  }
  const user = await db.one(
    'SELECT id, username, display_name, role, email, password_hash FROM users WHERE username = ? AND active = 1',
    [String(username).trim()],
  );
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: '账号或密码不正确' });
  }
  setSession(res, user);
  const { password_hash: _ignored, ...safe } = user;
  return res.json({ user: safe, token: signToken(user) });
});

router.post('/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  const stats = await db.one(
    `SELECT
       SUM(status = 'new') AS pending,
       SUM(status IN ('accepted','processing')) AS working,
       SUM(status IN ('resolved','closed')) AS done
     FROM tickets
     WHERE ? = 1 OR reporter_id = ? OR assignee_id = ?`,
    [req.user.role === 'admin' ? 1 : 0, req.user.id, req.user.id],
  );
  res.json({
    user: req.user,
    stats: {
      pending: Number(stats?.pending || 0),
      working: Number(stats?.working || 0),
      done: Number(stats?.done || 0),
    },
  });
});

export default router;
