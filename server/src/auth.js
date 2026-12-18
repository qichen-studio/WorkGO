import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db } from './db.js';

export function signToken(user) {
  return jwt.sign(
    { uid: user.id, role: user.role, name: user.display_name, username: user.username },
    config.jwtSecret,
    { expiresIn: '7d' },
  );
}

export function setSession(res, user) {
  res.cookie(config.cookieName, signToken(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSession(res) {
  res.clearCookie(config.cookieName, { path: '/' });
}

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[config.cookieName];
  if (!token) return res.status(401).json({ error: '未登录' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await db.one(
      'SELECT id, username, display_name, role, email FROM users WHERE id = ? AND active = 1',
      [payload.uid],
    );
    if (!user) return res.status(401).json({ error: '账号不存在或已停用' });
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ error: '登录已失效，请重新登录' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: '没有权限执行该操作' });
    }
    return next();
  };
}

export const isAdmin = (role) => role === 'admin';
