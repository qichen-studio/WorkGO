import express from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';

const router = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_-]{2,32}$/;
const ROLES = ['admin', 'user'];

router.use(requireAuth, requireRole('admin'));

router.get('/users', async (_req, res) => {
  const users = await db.query(
    `SELECT u.id, u.username, u.display_name, u.role, u.email, u.active, u.created_at,
            SUM(t.status IN ('new','accepted','processing')) AS open_count,
            COUNT(t.id) AS ticket_count
       FROM users u
       LEFT JOIN tickets t ON t.assignee_id = u.id OR t.reporter_id = u.id
      GROUP BY u.id
      ORDER BY FIELD(u.role, 'admin', 'user'), u.id`,
  );
  res.json({ users });
});

router.post('/users', async (req, res) => {
  const { username, password, display_name: displayName, role, email } = req.body || {};
  if (!USERNAME_RE.test(String(username || ''))) {
    return res.status(400).json({ error: '账号需为 2–32 位字母、数字、下划线或连字符' });
  }
  if (!String(displayName || '').trim()) return res.status(400).json({ error: '请填写显示名称' });
  if (String(password || '').length < 8) return res.status(400).json({ error: '密码至少 8 位' });
  if (!ROLES.includes(role)) return res.status(400).json({ error: '角色不正确' });

  let result;
  try {
    result = await db.exec(
      'INSERT INTO users (username, password_hash, display_name, role, email, active, created_at) VALUES (?, ?, ?, ?, ?, 1, NOW())',
      [String(username).trim(), bcrypt.hashSync(String(password), 10), String(displayName).trim().slice(0, 80), role, String(email || '').trim() || null],
    );
  } catch (err) {
    if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: '账号已存在' });
    throw err;
  }
  const user = await db.one(
    'SELECT id, username, display_name, role, email, active, created_at FROM users WHERE id = ?',
    [result.insertId],
  );
  res.status(201).json({ user });
});

router.patch('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const target = await db.one('SELECT * FROM users WHERE id = ?', [id]);
  if (!target) return res.status(404).json({ error: '账号不存在' });

  const { display_name: displayName, role, active, password } = req.body || {};
  const updates = [];

  if (displayName && String(displayName).trim() && String(displayName).trim() !== target.display_name) {
    updates.push(['display_name', String(displayName).trim().slice(0, 80)]);
  }
  if (role && ROLES.includes(role) && role !== target.role) {
    if (target.role === 'admin' && role !== 'admin') {
      const [{ c }] = await db.query("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", [id]);
      if (Number(c) === 0) return res.status(400).json({ error: '至少要保留一名启用的管理员' });
    }
    updates.push(['role', role]);
  }
  if (typeof active === 'boolean' && Number(target.active) !== Number(active)) {
    if (!active) {
      if (id === req.user.id) return res.status(400).json({ error: '不能停用当前登录账号' });
      if (target.role === 'admin') {
        const [{ c }] = await db.query("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", [id]);
        if (Number(c) === 0) return res.status(400).json({ error: '至少要保留一名启用的管理员' });
      }
    }
    updates.push(['active', active ? 1 : 0]);
  }
  if (password) {
    if (String(password).length < 8) return res.status(400).json({ error: '密码至少 8 位' });
    updates.push(['password_hash', bcrypt.hashSync(String(password), 10)]);
  }

  if (!updates.length) return res.json({ ok: true, changed: false });

  const sets = updates.map(([k]) => `${k} = ?`).join(', ');
  await db.exec(`UPDATE users SET ${sets} WHERE id = ?`, [...updates.map(([, v]) => v), id]);
  const user = await db.one('SELECT id, username, display_name, role, email, active, created_at FROM users WHERE id = ?', [id]);
  res.json({ user, changed: true });
});

router.delete('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: '不能删除当前登录账号' });

  const target = await db.one('SELECT id, username, display_name, role FROM users WHERE id = ?', [id]);
  if (!target) return res.status(404).json({ error: '账号不存在' });

  if (target.role === 'admin') {
    const [{ c }] = await db.query("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", [id]);
    if (Number(c) === 0) return res.status(400).json({ error: '至少要保留一名启用的管理员' });
  }

  const refs = await db.one(
    `SELECT
       (SELECT COUNT(*) FROM tickets WHERE reporter_id = ? OR assignee_id = ?) AS tickets,
       (SELECT COUNT(*) FROM comments WHERE user_id = ?) AS comments,
       (SELECT COUNT(*) FROM attachments WHERE uploaded_by = ?) AS attachments,
       (SELECT COUNT(*) FROM ticket_events WHERE actor_id = ?) AS events`,
    [id, id, id, id, id],
  );
  const totalRefs = Number(refs.tickets) + Number(refs.comments) + Number(refs.attachments) + Number(refs.events);
  if (totalRefs > 0) {
    return res.status(409).json({ error: '该账号已产生工单或操作记录，不能删除；请改为「停用」' });
  }

  await db.exec('DELETE FROM users WHERE id = ?', [id]);
  res.json({ deleted: true, id });
});

export { router as adminRoutes };
