import nodemailer from 'nodemailer';
import { db } from './db.js';

export const SMTP_KEYS = [
  'smtp_enabled',
  'smtp_host',
  'smtp_port',
  'smtp_secure',
  'smtp_user',
  'smtp_pass',
  'smtp_from',
  'smtp_from_name',
  'default_assignee_id',
];

/** All key/value settings from app_settings. */
export async function loadSettings() {
  const rows = await db.query('SELECT setting_key, setting_value FROM app_settings');
  return rows.reduce((acc, row) => {
    acc[row.setting_key] = row.setting_value;
    return acc;
  }, {});
}

export async function saveSettings(patch) {
  const entries = Object.entries(patch).filter(([key]) => SMTP_KEYS.includes(key));
  for (const [key, value] of entries) {
    await db.exec(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value == null ? null : String(value)],
    );
  }
}

export function smtpConfigured(settings) {
  return Boolean(settings.smtp_host) && Boolean(settings.smtp_from || settings.smtp_user);
}

function buildTransport(settings) {
  const secureMode = settings.smtp_secure || 'starttls';
  const transport = {
    host: settings.smtp_host,
    port: Number(settings.smtp_port || (secureMode === 'ssl' ? 465 : 587)),
    secure: secureMode === 'ssl',
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  };
  if (secureMode === 'starttls') transport.requireTLS = true;
  if (secureMode === 'none') transport.ignoreTLS = true;
  if (settings.smtp_user) {
    transport.auth = { user: settings.smtp_user, pass: settings.smtp_pass || '' };
  }
  return nodemailer.createTransport(transport);
}

export async function sendMail(settings, { to, subject, text }) {
  if (!settings.smtp_host) throw new Error('SMTP 服务器未配置');
  if (String(settings.smtp_enabled) === '0') throw new Error('SMTP 已禁用');
  const fromName = settings.smtp_from_name || 'WorkGo 工单';
  const fromAddress = settings.smtp_from || settings.smtp_user;
  const transport = buildTransport(settings);
  const info = await transport.sendMail({
    from: `"${fromName}" <${fromAddress}>`,
    to,
    subject,
    text,
  });
  transport.close();
  return info;
}

/** Bark：支持设备 key 或完整的自建服务地址。 */
export async function sendBark(key, { title, body, url }) {
  const raw = String(key || '').trim();
  if (!raw) throw new Error('Bark key 未配置');
  const base = raw.startsWith('http://') || raw.startsWith('https://')
    ? raw.replace(/\/$/, '')
    : `https://api.day.app/${raw}`;
  const query = url ? `?url=${encodeURIComponent(url)}` : '';
  const res = await fetch(
    `${base}/${encodeURIComponent(title || 'WorkGo')}/${encodeURIComponent(body || '')}${query}`,
    { method: 'GET', signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) throw new Error(`Bark 返回 HTTP ${res.status}`);
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    /* 第三方服务可能不回 JSON */
  }
  if (payload && typeof payload.code === 'number' && payload.code !== 200) {
    throw new Error(payload.message || `Bark 错误码 ${payload.code}`);
  }
  return true;
}

export async function getUser(userId) {
  return db.one(
    `SELECT id, username, display_name, role, email, bark_key, bark_enabled, email_notify
       FROM users WHERE id = ? AND active = 1`,
    [userId],
  );
}

/**
 * 按用户自己的通知设置把消息推到 Bark / 邮箱；失败只记录日志，不影响业务。
 * @returns {Promise<{bark?: boolean, email?: boolean, errors?: string[]}>}
 */
export async function notifyUser(userId, { title, body, url }) {
  const user = await getUser(userId);
  if (!user) return {};
  const settings = await loadSettings();
  const result = { bark: false, email: false, errors: [] };

  if (Number(user.bark_enabled) && user.bark_key) {
    try {
      await sendBark(user.bark_key, { title, body, url });
      result.bark = true;
    } catch (err) {
      result.errors.push(`bark: ${err.message}`);
    }
  }
  if (Number(user.email_notify) && user.email && smtpConfigured(settings)) {
    try {
      await sendMail(settings, { to: user.email, subject: title, text: body });
      result.email = true;
    } catch (err) {
      result.errors.push(`email: ${err.message}`);
    }
  }
  if (result.errors.length) {
    console.warn(`[workgo] notify user ${userId} failed:`, result.errors.join(' | '));
  }
  return result;
}
