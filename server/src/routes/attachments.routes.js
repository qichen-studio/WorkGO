import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { db } from '../db.js';
import { requireAuth, isAdmin } from '../auth.js';

const router = express.Router();

fs.mkdirSync(config.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 12).replace(/[^a-zA-Z0-9.]/g, '');
    cb(null, `${new Date().toISOString().slice(0, 10)}-${crypto.randomBytes(8).toString('hex')}${ext}`);
  },
});

const upload = multer({ storage, limits: { fileSize: config.maxUploadMb * 1024 * 1024 } });

const fixName = (name) => {
  try {
    const decoded = Buffer.from(String(name), 'latin1').toString('utf8');
    return decoded.includes('\uFFFD') ? String(name) : decoded;
  } catch {
    return String(name);
  }
};

function canAccess(user, ticket) {
  return isAdmin(user.role) || ticket.reporter_id === user.id || ticket.assignee_id === user.id;
}

async function findTicket(id) {
  return db.one('SELECT * FROM tickets WHERE id = ?', [id]);
}

router.post('/tickets/:id/attachments', requireAuth, upload.single('file'), async (req, res) => {
  const ticket = await findTicket(Number(req.params.id));
  if (!ticket || (!canAccess(req.user, ticket))) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(404).json({ error: '工单不存在' });
  }
  if (!req.file) return res.status(400).json({ error: '没有收到文件' });

  const original = fixName(req.file.originalname).slice(0, 250);
  const result = await db.exec(
    `INSERT INTO attachments (ticket_id, original_name, stored_name, mime, size, uploaded_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
    [ticket.id, original, req.file.filename, req.file.mimetype || 'application/octet-stream', req.file.size, req.user.id],
  );
  await db.exec('UPDATE tickets SET updated_at = NOW() WHERE id = ?', [ticket.id]);
  await db.exec(
    'INSERT INTO ticket_events (ticket_id, actor_id, type, detail, created_at) VALUES (?, ?, ?, ?, NOW())',
    [ticket.id, req.user.id, 'attachment', `上传附件 ${original}`],
  );

  res.status(201).json({
    attachment: {
      id: result.insertId,
      original_name: original,
      mime: req.file.mimetype,
      size: req.file.size,
    },
  });
});

router.get('/tickets/:id/attachments/:attachmentId', requireAuth, async (req, res) => {
  const ticket = await findTicket(Number(req.params.id));
  if (!ticket || (!canAccess(req.user, ticket))) {
    return res.status(404).json({ error: '工单不存在' });
  }
  const file = await db.one('SELECT * FROM attachments WHERE id = ? AND ticket_id = ?', [
    Number(req.params.attachmentId),
    ticket.id,
  ]);
  if (!file) return res.status(404).json({ error: '附件不存在' });

  const full = path.join(config.uploadDir, file.stored_name);
  if (!fs.existsSync(full)) return res.status(404).json({ error: '文件已丢失' });

  res.setHeader('Content-Type', file.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.original_name)}`);
  fs.createReadStream(full).pipe(res);
});

router.delete('/tickets/:id/attachments/:attachmentId', requireAuth, async (req, res) => {
  const ticket = await findTicket(Number(req.params.id));
  if (!ticket || (!canAccess(req.user, ticket))) {
    return res.status(404).json({ error: '工单不存在' });
  }
  const file = await db.one('SELECT * FROM attachments WHERE id = ? AND ticket_id = ?', [
    Number(req.params.attachmentId),
    ticket.id,
  ]);
  if (!file) return res.status(404).json({ error: '附件不存在' });
  if (!isAdmin(req.user.role) && file.uploaded_by !== req.user.id) {
    return res.status(403).json({ error: '只有上传者或管理员可以删除附件' });
  }

  await db.exec('DELETE FROM attachments WHERE id = ?', [file.id]);
  try {
    fs.unlinkSync(path.join(config.uploadDir, file.stored_name));
  } catch {
    /* 文件可能已不存在，忽略 */
  }
  await db.exec('UPDATE tickets SET updated_at = NOW() WHERE id = ?', [ticket.id]);
  await db.exec(
    'INSERT INTO ticket_events (ticket_id, actor_id, type, detail, created_at) VALUES (?, ?, ?, ?, NOW())',
    [ticket.id, req.user.id, 'attachment_deleted', `删除附件 ${file.original_name}`],
  );

  res.json({ deleted: true, id: file.id, ticket_id: ticket.id });
});

export default router;

