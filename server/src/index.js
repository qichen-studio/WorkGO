import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { initDb, waitForDb, pool } from './db.js';
import { seed } from './seed.js';
import authRoutes from './routes/auth.routes.js';
import { ticketRoutes } from './routes/tickets.routes.js';
import attachmentRoutes from './routes/attachments.routes.js';
import metaRoutes from './routes/meta.routes.js';
import { setupRoutes } from './routes/setup.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { settingsRoutes } from './routes/settings.routes.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

// 允许 Capacitor 打包的移动端（https://localhost / capacitor://localhost / app://localhost）跨域访问 API
const MOBILE_ORIGINS = new Set([
  'https://localhost',
  'capacitor://localhost',
  'http://localhost',
  'app://localhost',
]);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && MOBILE_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    if (req.method === 'OPTIONS') return res.status(204).end();
  }
  return next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'workgo', time: new Date().toISOString() }));

app.use('/api/setup', setupRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/auth', authRoutes);
app.use('/api', ticketRoutes);
app.use('/api', attachmentRoutes);
app.use('/api', metaRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: '接口不存在' }));

if (fs.existsSync(config.publicDir)) {
  // 静态资源长缓存，但 index.html 不允许缓存，保证每次刷新都能拿到新版本
  app.use(express.static(config.publicDir, {
    index: 'index.html',
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(path.join(config.publicDir, 'index.html'));
  });
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: `文件超过 ${config.maxUploadMb}MB 上限` });
  }
  console.error('[workgo] error:', err?.message || err);
  return res.status(err?.status || 500).json({ error: err?.expose ? err.message : '服务器内部错误' });
});

async function main() {
  await waitForDb();
  await initDb();
  if (config.seedDemo) {
    try {
      const result = await seed();
      console.log('[workgo] seed:', JSON.stringify(result));
    } catch (err) {
      console.warn('[workgo] seed skipped:', err.message);
    }
  }
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`[workgo] listening on http://0.0.0.0:${config.port}`);
  });
}

main().catch(async (err) => {
  console.error('[workgo] failed to start:', err);
  await pool.end().catch(() => {});
  process.exit(1);
});

const shutdown = () => {
  pool.end().finally(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
