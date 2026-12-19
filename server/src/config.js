import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(here, '..', '..');

export const config = {
  port: Number(process.env.PORT || 4000),
  mysql: {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'work_web_001',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'work_web_001',
    // MySQL 8 的 caching_sha2_password 走非 TLS 连接时需要 RSA 公钥；
    // 本项目固定跑在可信内网 / 容器网络里，允许自动获取公钥。
    allowPublicKeyRetrieval: true,
  },
  jwtSecret: process.env.JWT_SECRET || 'workgo-dev-secret-change-me',
  cookieName: 'wg_session',
  cookieSecure: String(process.env.COOKIE_SECURE || 'false') === 'true',
  publicDir: process.env.PUBLIC_DIR || path.join(rootDir, 'web', 'dist'),
  uploadDir: process.env.UPLOAD_DIR || path.join(rootDir, 'data', 'uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),
  // 默认不写演示数据：空库首次访问会进入 /setup 初始化向导。
  seedDemo: String(process.env.SEED_DEMO || 'false') === 'true',
};
