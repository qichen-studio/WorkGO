import express from 'express';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { db } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { loadSettings, saveSettings, sendMail, sendBark, smtpConfigured } from '../notify.js';

const router = express.Router();

const USERNAME_RE = /^[a-zA-Z0-9_-]{2,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function profileOf(user) {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    email: user.email || '',
    role: user.role,
    bark_key: user.bark_key || '',
    bark_enabled: Number(user.bark_enabled) === 1,
    email_notify: Number(user.email_notify) === 1,
  };
}

async function loadProfile(userId) {
  return db.one(
    `SELECT id, username, display_name, email, role, bark_key, bark_enabled, email_notify
       FROM users WHERE id = ?`,
    [userId],
  );
}

router.get('/profile', requireAuth, async (req, res) => {
  const settings = await loadSettings();
  // req.user 只带了基础字段，通知渠道配置要重新从库里读
  const current = await loadProfile(req.user.id);
  if (!current) return res.status(404).json({ error: '账号不存在' });
  res.json({
    profile: profileOf(current),
    smtpConfigured: smtpConfigured(settings),
    scope: { canManageSystem: req.user.role === 'admin' },
  });
});

router.patch('/profile', requireAuth, async (req, res) => {
  const body = req.body || {};
  const current = await loadProfile(req.user.id);
  if (!current) return res.status(404).json({ error: '账号不存在' });

  const updates = [];
  const username = body.username == null ? null : String(body.username).trim();
  if (username && username !== current.username) {
    if (!USERNAME_RE.test(username)) {
      return res.status(400).json({ error: '用户名需为 2–32 位字母、数字、下划线或连字符' });
    }
    const taken = await db.one('SELECT id FROM users WHERE username = ? AND id <> ?', [username, req.user.id]);
    if (taken) return res.status(409).json({ error: '该用户名已被占用' });
    updates.push(['username', username]);
  }

  if (body.display_name != null) {
    const name = String(body.display_name).trim();
    if (!name) return res.status(400).json({ error: '昵称不能为空' });
    if (name !== current.display_name) updates.push(['display_name', name.slice(0, 80)]);
  }

  if (body.email !== undefined) {
    const email = String(body.email || '').trim();
    if (email && !EMAIL_RE.test(email)) return res.status(400).json({ error: '邮箱格式不正确' });
    if (email !== (current.email || '')) updates.push(['email', email || null]);
  }

  if (body.bark_key !== undefined) {
    const key = String(body.bark_key || '').trim();
    if (key.length > 255) return res.status(400).json({ error: 'Bark key 过长' });
    if (key !== (current.bark_key || '')) updates.push(['bark_key', key || null]);
  }

  if (body.bark_enabled !== undefined) {
    const on = body.bark_enabled ? 1 : 0;
    if (on !== Number(current.bark_enabled)) updates.push(['bark_enabled', on]);
  }

  if (body.email_notify !== undefined) {
    const on = body.email_notify ? 1 : 0;
    if (on !== Number(current.email_notify)) updates.push(['email_notify', on]);
  }

  if (body.password) {
    if (!body.current_password) {
      return res.status(400).json({ error: '修改密码需要填写当前密码' });
    }
    const fresh = await db.one('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!fresh || !bcrypt.compareSync(String(body.current_password), fresh.password_hash)) {
      return res.status(400).json({ error: '当前密码不正确' });
    }
    if (String(body.password).length < 8) return res.status(400).json({ error: '新密码至少 8 位' });
    if (body.password !== body.password_confirm) {
      return res.status(400).json({ error: '两次输入的新密码不一致' });
    }
    updates.push(['password_hash', bcrypt.hashSync(String(body.password), 10)]);
  }

  if (updates.length) {
    const sets = updates.map(([k]) => `${k} = ?`).join(', ');
    await db.exec(`UPDATE users SET ${sets} WHERE id = ?`, [...updates.map(([, v]) => v), req.user.id]);
  }

  const fresh = await loadProfile(req.user.id);
  const settings = await loadSettings();
  res.json({
    profile: profileOf(fresh),
    changed: updates.length > 0,
    passwordChanged: updates.some(([k]) => k === 'password_hash'),
    smtpConfigured: smtpConfigured(settings),
  });
});

router.post('/profile/test-bark', requireAuth, async (req, res) => {
  const current = await loadProfile(req.user.id);
  const key = String((req.body && req.body.key) || current.bark_key || '').trim();
  if (!key) return res.status(400).json({ error: '请先填写 Bark key 或自建服务地址' });
  try {
    await sendBark(key, {
      title: 'WorkGo 测试通知',
      body: '通知通道连接正常，这是一条测试推送。',
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Bark 推送失败' });
  }
});

/* ---------------- system settings (admin) ---------------- */

const SECURE_MODES = ['none', 'starttls', 'ssl'];

function smtpView(settings) {
  return {
    enabled: String(settings.smtp_enabled || '0') === '1',
    host: settings.smtp_host || '',
    port: settings.smtp_port || '587',
    secure: settings.smtp_secure || 'starttls',
    user: settings.smtp_user || '',
    from: settings.smtp_from || '',
    from_name: settings.smtp_from_name || 'WorkGo 工单',
    has_password: Boolean(settings.smtp_pass),
    configured: smtpConfigured(settings),
  };
}

router.get('/system', requireAuth, requireRole('admin'), async (req, res) => {
  const settings = await loadSettings();
  const [counts, users] = await Promise.all([
    db.one(`SELECT
              (SELECT COUNT(*) FROM tickets) AS tickets,
              (SELECT COUNT(*) FROM users) AS users,
              (SELECT COUNT(*) FROM comments) AS comments`),
    db.query(
      `SELECT u.id, u.username, u.display_name, u.role, u.email, u.active,
              u.bark_enabled, u.email_notify, u.created_at,
              (SELECT COUNT(*) FROM tickets t WHERE t.reporter_id = u.id OR t.assignee_id = u.id) AS ticket_count
         FROM users u ORDER BY FIELD(u.role,'admin','user'), u.id`,
    ),
  ]);
  res.json({
    smtp: smtpView(settings),
    routing: {
      default_assignee_id: Number(settings.default_assignee_id) || null,
    },
    users,
    info: {
      app: 'WorkGo',
      version: '1.1.0',
      node: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      db: { host: config.mysql.host, name: config.mysql.database },
      counts,
    },
  });
});

router.patch('/system', requireAuth, requireRole('admin'), async (req, res) => {
  const body = req.body || {};
  const patch = {};
  const smtp = body.smtp || {};

  if (smtp.enabled !== undefined) patch.smtp_enabled = smtp.enabled ? '1' : '0';
  if (smtp.host !== undefined) {
    const host = String(smtp.host).trim();
    if (host && !/^[a-zA-Z0-9._-]{1,120}$/.test(host)) {
      return res.status(400).json({ error: 'SMTP 主机名格式不正确' });
    }
    patch.smtp_host = host;
  }
  if (smtp.port !== undefined) {
    const port = Number(smtp.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return res.status(400).json({ error: 'SMTP 端口需为 1–65535' });
    }
    patch.smtp_port = String(port);
  }
  if (smtp.secure !== undefined) {
    if (!SECURE_MODES.includes(smtp.secure)) return res.status(400).json({ error: '加密方式不正确' });
    patch.smtp_secure = smtp.secure;
  }
  if (smtp.user !== undefined) patch.smtp_user = String(smtp.user).trim().slice(0, 120);
  if (smtp.from !== undefined) {
    const from = String(smtp.from).trim();
    if (from && !EMAIL_RE.test(from)) return res.status(400).json({ error: '发件邮箱格式不正确' });
    patch.smtp_from = from;
  }
  if (smtp.from_name !== undefined) patch.smtp_from_name = String(smtp.from_name).trim().slice(0, 80);
  if (smtp.clear_password) {
    patch.smtp_pass = '';
  } else if (smtp.password) {
    patch.smtp_pass = String(smtp.password).slice(0, 200);
  }

  if (Object.keys(patch).length) await saveSettings(patch);

  if (body.default_assignee_id !== undefined) {
    const raw = body.default_assignee_id;
    if (raw === null || raw === '' || Number(raw) === 0) {
      await saveSettings({ default_assignee_id: '' });
    } else {
      const uid = Number(raw);
      const target = await db.one('SELECT id, display_name, role FROM users WHERE id = ? AND active = 1', [uid]);
      if (!target) return res.status(400).json({ error: '默认处理人必须是已启用的账号' });
      await saveSettings({ default_assignee_id: String(uid) });
    }
  }

  const settings = await loadSettings();
  res.json({
    smtp: smtpView(settings),
    routing: { default_assignee_id: Number(settings.default_assignee_id) || null },
    changed: true,
  });
});

router.post('/system/test-email', requireAuth, requireRole('admin'), async (req, res) => {
  const settings = await loadSettings();
  const to = String((req.body && req.body.to) || req.user.email || '').trim();
  if (!to) return res.status(400).json({ error: '请填写收件邮箱' });
  if (!EMAIL_RE.test(to)) return res.status(400).json({ error: '收件邮箱格式不正确' });
  if (!settings.smtp_host) return res.status(400).json({ error: '请先填写 SMTP 服务器地址并保存' });
  try {
    await sendMail(settings, {
      to,
      subject: 'WorkGo SMTP 测试',
      text: '如果你收到这封邮件，说明 SMTP 服务器配置可用。\n\n—— WorkGo 工单系统',
    });
    res.json({ ok: true, to });
  } catch (err) {
    res.status(400).json({ error: err.message || '邮件发送失败' });
  }
});

export { router as settingsRoutes };
