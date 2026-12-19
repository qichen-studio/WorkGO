import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db } from '../db.js';
import { requireAuth, isAdmin } from '../auth.js';
import { notifyUser, loadSettings } from '../notify.js';

const router = express.Router();

const STATUS_FLOW = {
  new: ['accepted', 'processing', 'closed'],
  accepted: ['new', 'processing', 'resolved', 'closed'],
  processing: ['accepted', 'resolved', 'closed'],
  resolved: ['closed', 'processing'],
  closed: ['new'],
};

const STATUS_LABEL = { new: '待受理', accepted: '已受理', processing: '处理中', resolved: '已解决', closed: '已关闭' };

// 工作步骤条：与工单状态 status 相互独立的一套进度，共 8 个节点
const WORK_ORDER = ['pending', 'to_confirm', 'confirmed', 'making', 'to_deliver', 'delivered', 'completed', 'closed'];
const WORK_LABEL = {
  pending: '待受理',
  to_confirm: '待确认',
  confirmed: '已确认',
  making: '制作中',
  to_deliver: '待交付',
  delivered: '已交付',
  completed: '已完成',
  closed: '已关闭',
};
// 已交付之后不再走普通流转：只能「交付打回」（回到待确认）或「交付通过」（直接进入已完成）
const WORK_FLOW = {
  pending: ['to_confirm', 'closed'],
  to_confirm: ['confirmed', 'pending', 'closed'],
  confirmed: ['making', 'to_confirm', 'closed'],
  making: ['to_deliver', 'confirmed', 'closed'],
  to_deliver: ['delivered', 'making', 'closed'],
  delivered: [],
  completed: ['closed'],
  closed: ['pending'],
};
const WORK_OPEN = ['pending', 'to_confirm', 'confirmed', 'making', 'to_deliver'];
// 进度展示方式（工单进度 / 工作进度二选一，仅管理员可切换）
const PROGRESS_VIEW_LABEL = { ticket: '工单进度', work: '工作进度' };
const PRIORITY_LABEL = { low: '低', normal: '普通', high: '高', urgent: '紧急' };
const CATEGORIES = ['网络', '硬件', '软件', '账号权限', '其他'];

const pad = (n) => String(n).padStart(6, '0');

async function loadTicket(id) {
  return db.one(
    `SELECT t.*, r.display_name AS reporter_name, a.display_name AS assignee_name,
            r.role AS reporter_role, a.role AS assignee_role
       FROM tickets t
       JOIN users r ON r.id = t.reporter_id
       LEFT JOIN users a ON a.id = t.assignee_id
      WHERE t.id = ?`,
    [id],
  );
}

function canView(user, ticket) {
  if (!ticket) return false;
  return isAdmin(user.role) || ticket.reporter_id === user.id || ticket.assignee_id === user.id;
}

async function logEvent(ticketId, actorId, type, detail) {
  await db.exec(
    'INSERT INTO ticket_events (ticket_id, actor_id, type, detail, created_at) VALUES (?, ?, ?, ?, NOW())',
    [ticketId, actorId, type, detail],
  );
}

router.get('/tickets', requireAuth, async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize) || 20));
  const where = [];
  const params = [];

  if (!isAdmin(req.user.role)) {
    where.push('(t.reporter_id = ? OR t.assignee_id = ?)');
    params.push(req.user.id, req.user.id);
  }

  const { status, priority, category, q, assignee, scope } = req.query;
  // status 筛选统一按工作进度（work_status）口径，兼容旧 status 参数
  const statusFilter = status && status !== 'all' ? String(status) : '';
  if (req.query.work_status === 'open' || statusFilter === 'open') {
    where.push(`t.work_status IN (${WORK_OPEN.map(() => '?').join(',')})`);
    params.push(...WORK_OPEN);
  } else if ((req.query.work_status && WORK_LABEL[req.query.work_status])) {
    where.push('t.work_status = ?');
    params.push(req.query.work_status);
  } else if (statusFilter && WORK_LABEL[statusFilter]) {
    where.push('t.work_status = ?');
    params.push(statusFilter);
  } else if (statusFilter && STATUS_LABEL[statusFilter]) {
    where.push('t.status = ?');
    params.push(statusFilter);
  }
  if (priority && PRIORITY_LABEL[priority]) {
    where.push('t.priority = ?');
    params.push(priority);
  }
  if (category) {
    where.push('t.category = ?');
    params.push(category);
  }
  if (assignee === 'me') {
    where.push('t.assignee_id = ?');
    params.push(req.user.id);
  } else if (assignee === 'none') {
    where.push('t.assignee_id IS NULL');
  } else if (assignee && Number(assignee)) {
    where.push('t.assignee_id = ?');
    params.push(Number(assignee));
  }
  if (q) {
    where.push('(t.title LIKE ? OR t.description LIKE ? OR t.ticket_no LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (scope === 'mine') {
    where.push('(t.reporter_id = ? OR t.assignee_id = ?)');
    params.push(req.user.id, req.user.id);
  }
  if (scope === 'open') {
    where.push("t.status IN ('new','accepted','processing')");
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [{ total }] = await db.query(
    `SELECT COUNT(*) AS total FROM tickets t ${whereSql}`,
    params,
  );
  const items = await db.query(
    `SELECT t.id, t.ticket_no, t.title, t.category, t.priority, t.status,
            t.work_status, t.work_step_at, t.progress_view,
            t.created_at, t.updated_at, t.resolved_at, t.closed_at,
            r.display_name AS reporter_name, a.display_name AS assignee_name,
            t.assignee_id,
            (SELECT COUNT(*) FROM comments c WHERE c.ticket_id = t.id) AS comment_count,
            (SELECT COUNT(*) FROM attachments f WHERE f.ticket_id = t.id) AS attachment_count
       FROM tickets t
       JOIN users r ON r.id = t.reporter_id
       LEFT JOIN users a ON a.id = t.assignee_id
       ${whereSql}
      ORDER BY
        FIELD(t.priority, 'urgent', 'high', 'normal', 'low'),
        t.updated_at DESC
      LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  res.json({ items, total: Number(total), page, pageSize });
});

router.get('/tickets/:id', requireAuth, async (req, res) => {
  const ticket = await loadTicket(Number(req.params.id));
  if (!canView(req.user, ticket)) return res.status(404).json({ error: '工单不存在' });

  const comments = await db.query(
    `SELECT c.id, c.body, c.is_internal, c.created_at, c.user_id,
            u.display_name AS user_name, u.role
       FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.ticket_id = ? AND (? = 1 OR c.is_internal = 0)
      ORDER BY c.created_at ASC, c.id ASC`,
    [ticket.id, isAdmin(req.user.role) || ticket.assignee_id === req.user.id ? 1 : 0],
  );

  const attachments = await db.query(
    `SELECT a.id, a.comment_id, a.original_name, a.mime, a.size, a.created_at,
            u.display_name AS uploaded_by_name
       FROM attachments a JOIN users u ON u.id = a.uploaded_by
      WHERE a.ticket_id = ?
      ORDER BY a.created_at ASC`,
    [ticket.id],
  );

  const events = await db.query(
    `SELECT e.id, e.type, e.detail, e.created_at, u.display_name AS actor_name
       FROM ticket_events e JOIN users u ON u.id = e.actor_id
      WHERE e.ticket_id = ?
      ORDER BY e.created_at ASC, e.id ASC`,
    [ticket.id],
  );

  const admin = isAdmin(req.user.role);
  const isAssignee = ticket.assignee_id === req.user.id;
  res.json({
    ticket,
    comments,
    attachments,
    events,
    permissions: {
      canManage: admin || isAssignee,
      canAssign: admin,
      canDelete: admin,
      canComment: admin || isAssignee || ticket.reporter_id === req.user.id,
      canClose: ticket.status !== 'closed' && (admin || ticket.reporter_id === req.user.id),
      canWorkManage: admin || isAssignee,
      canSwitchView: admin,
      workNext: WORK_FLOW[ticket.work_status] || [],
      isOwner: ticket.reporter_id === req.user.id,
    },
  });
});

router.post('/tickets', requireAuth, async (req, res) => {
  const { title, description, category, priority } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: '请填写标题' });
  if (!description || !String(description).trim()) return res.status(400).json({ error: '请填写问题描述' });

  const cat = CATEGORIES.includes(category) ? category : '其他';
  const prio = PRIORITY_LABEL[priority] ? priority : 'normal';

  const result = await db.exec(
    `INSERT INTO tickets (ticket_no, title, description, category, priority, status, reporter_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'new', ?, NOW(), NOW())`,
    ['pending', String(title).trim().slice(0, 200), String(description).trim().slice(0, 20000), cat, prio, req.user.id],
  );
  const id = result.insertId;
  const ticketNo = `WO-${pad(id)}`;
  await db.exec('UPDATE tickets SET ticket_no = ? WHERE id = ?', [ticketNo, id]);
  await logEvent(id, req.user.id, 'created', '工单创建');

  // 系统设置里的「新工单默认处理人」：自动指派并按对方通知渠道推送
  const settings = await loadSettings();
  const defaultAssigneeId = Number(settings.default_assignee_id || 0);
  if (defaultAssigneeId) {
    const handler = await db.one('SELECT id, display_name FROM users WHERE id = ? AND active = 1', [defaultAssigneeId]);
    if (handler) {
      await db.exec('UPDATE tickets SET assignee_id = ? WHERE id = ?', [handler.id, id]);
      await logEvent(id, req.user.id, 'assigned', `默认指派给 ${handler.display_name}`);
      const isSelf = handler.id === req.user.id;
      void notifyUser(handler.id, {
        title: isSelf ? `新工单 ${ticketNo} 已创建` : `新工单 ${ticketNo} 指派给你`,
        body: `${String(title).trim()}\n优先级：${PRIORITY_LABEL[prio]}｜分类：${cat}\n提交人：${req.user.display_name}`,
      }).catch(() => {});
    }
  }

  const ticket = await loadTicket(id);
  res.status(201).json({ ticket });
});

router.patch('/tickets/:id', requireAuth, async (req, res) => {
  const ticket = await loadTicket(Number(req.params.id));
  if (!canView(req.user, ticket)) return res.status(404).json({ error: '工单不存在' });

  const manage = isAdmin(req.user.role) || ticket.assignee_id === req.user.id;
  const body = req.body || {};
  const updates = [];
  let deliveredAction = null; // 'approve' | 'reject'，用于时间线描述
  let viewSwitched = null; // 'ticket' | 'work'，用于时间线描述

  // 进度展示方式：只有管理员可以切换，切换记录写入 ACTIVITY
  if (body.progress_view !== undefined && body.progress_view !== (ticket.progress_view || 'work')) {
    if (!isAdmin(req.user.role)) {
      return res.status(403).json({ error: '只有管理员可以切换进度展示方式' });
    }
    if (!PROGRESS_VIEW_LABEL[body.progress_view]) {
      return res.status(400).json({ error: '进度展示方式取值不正确' });
    }
    viewSwitched = body.progress_view;
    updates.push(['progress_view', body.progress_view]);
  }

  if (body.work_status !== undefined && body.work_status !== ticket.work_status) {
    // 工作步骤条：只有管理员或该工单的处理人可以推进
    if (!manage) {
      return res.status(403).json({ error: '只有管理员或处理人可以变更工作进度' });
    }
    const target = body.work_status;
    if (!WORK_LABEL[target]) {
      return res.status(400).json({ error: '工作进度取值不正确' });
    }
    if (ticket.work_status === 'delivered') {
      // 已交付之后：交付打回 → 待确认；交付通过 → 已完成
      if (target === 'to_confirm') {
        deliveredAction = 'reject';
        updates.push(['work_status', 'to_confirm']);
      } else if (target === 'completed') {
        deliveredAction = 'approve';
        updates.push(['work_status', 'completed']);
      } else {
        return res.status(400).json({
          error: `已交付的工单只能选择「交付打回」（回到待确认）或「交付通过」（进入已完成）`,
        });
      }
    } else {
      const allowed = WORK_FLOW[ticket.work_status] || [];
      if (!allowed.includes(target)) {
        return res.status(400).json({
          error: `工作进度不能从「${WORK_LABEL[ticket.work_status]}」直接变更为「${WORK_LABEL[target]}」`,
        });
      }
      updates.push(['work_status', target]);
    }
  }

  if (!manage) {
    if (body.status === 'closed' && ticket.status !== 'closed' && ticket.reporter_id === req.user.id) {
      updates.push(['status', 'closed']);
    } else if (!updates.length) {
      return res.status(403).json({ error: '只有处理人可以变更工单状态' });
    }
  } else {
    if (body.status && body.status !== ticket.status) {
      const allowed = STATUS_FLOW[ticket.status] || [];
      if (!allowed.includes(body.status)) {
        return res.status(400).json({ error: `不能从「${STATUS_LABEL[ticket.status]}」直接变更为「${STATUS_LABEL[body.status] || body.status}」` });
      }
      updates.push(['status', body.status]);
    }
    if (body.priority && body.priority !== ticket.priority && PRIORITY_LABEL[body.priority]) {
      updates.push(['priority', body.priority]);
    }
    if (body.assignee_id !== undefined) {
      if (!isAdmin(req.user.role)) {
        return res.status(403).json({ error: '只有管理员可以指派工单' });
      }
      const aid = body.assignee_id === null || body.assignee_id === '' ? null : Number(body.assignee_id);
      if (aid !== null) {
        const agent = await db.one('SELECT id, display_name FROM users WHERE id = ? AND active = 1', [aid]);
        if (!agent) return res.status(400).json({ error: '只能指派给已启用的账号' });
        if (aid !== ticket.assignee_id) {
          updates.push(['assignee_id', aid]);
          await logEvent(ticket.id, req.user.id, 'assigned', `指派给 ${agent.display_name}`);
        }
      } else if (ticket.assignee_id !== null) {
        updates.push(['assignee_id', null]);
        await logEvent(ticket.id, req.user.id, 'assigned', '取消指派');
      }
    }
    if (body.title && String(body.title).trim() && String(body.title).trim() !== ticket.title) {
      updates.push(['title', String(body.title).trim().slice(0, 200)]);
    }
    if (body.description && String(body.description).trim() && String(body.description).trim() !== ticket.description) {
      updates.push(['description', String(body.description).trim().slice(0, 20000)]);
    }
    if (body.category && CATEGORIES.includes(body.category) && body.category !== ticket.category) {
      updates.push(['category', body.category]);
    }
  }

  if (!updates.length) return res.json({ ticket, changed: false });

  const sets = updates.map(([k]) => `${k} = ?`).join(', ');
  const values = updates.map(([, v]) => v);
  const extra = [];
  if (updates.some(([k, v]) => k === 'status' && v === 'resolved')) extra.push('resolved_at = NOW()');
  if (updates.some(([k, v]) => k === 'status' && v === 'closed')) extra.push('closed_at = NOW()');
  if (updates.some(([k, v]) => k === 'status' && !['resolved', 'closed'].includes(v))) {
    extra.push('resolved_at = NULL', 'closed_at = NULL');
  }
  if (updates.some(([k]) => k === 'work_status')) extra.push('work_step_at = NOW()');

  await db.exec(
    `UPDATE tickets SET ${sets}, ${extra.length ? `${extra.join(', ')}, ` : ''}updated_at = NOW() WHERE id = ?`,
    [...values, ticket.id],
  );

  const statusChange = updates.find(([k]) => k === 'status');
  if (statusChange) {
    await logEvent(ticket.id, req.user.id, 'status', `状态变更为「${STATUS_LABEL[statusChange[1]]}」`);
  }
  const workChange = updates.find(([k]) => k === 'work_status');
  if (workChange) {
    const detail = deliveredAction === 'approve'
      ? '交付通过，工作进度进入「已完成」'
      : deliveredAction === 'reject'
        ? '交付打回，工作进度回到「待确认」'
        : `工作进度变更为「${WORK_LABEL[workChange[1]]}」`;
    await logEvent(ticket.id, req.user.id, 'work_status', detail);
  }
  if (viewSwitched) {
    await logEvent(ticket.id, req.user.id, 'progress_view', `进度展示切换为「${PROGRESS_VIEW_LABEL[viewSwitched]}」`);
  }
  const prioChange = updates.find(([k]) => k === 'priority');
  if (prioChange) {
    await logEvent(ticket.id, req.user.id, 'priority', `优先级调整为「${PRIORITY_LABEL[prioChange[1]]}」`);
  }

  const fresh = await loadTicket(ticket.id);
  const assigneeChange = updates.find(([k]) => k === 'assignee_id');

  // 站内无消息中心，这里按收件人自己的设置推 Bark / 邮件；失败只写日志。
  if (assigneeChange && fresh.assignee_id) {
    void notifyUser(fresh.assignee_id, {
      title: `工单 ${fresh.ticket_no} 指派给你`,
      body: `${fresh.title}\n优先级：${PRIORITY_LABEL[fresh.priority]}｜状态：${STATUS_LABEL[fresh.status]}\n提交人：${fresh.reporter_name}`,
    }).catch(() => {});
  }
  if (statusChange) {
    const recipients = new Set([fresh.reporter_id, fresh.assignee_id].filter(Boolean));
    recipients.delete(req.user.id);
    for (const uid of recipients) {
      void notifyUser(uid, {
        title: `工单 ${fresh.ticket_no} 状态更新：${STATUS_LABEL[fresh.status]}`,
        body: `${fresh.title}\n处理人：${fresh.assignee_name || '未指派'}`,
      }).catch(() => {});
    }
  }

  res.json({ ticket: fresh, changed: true });
});

router.delete('/tickets/:id', requireAuth, async (req, res) => {
  if (!isAdmin(req.user.role)) {
    return res.status(403).json({ error: '只有管理员可以删除工单' });
  }
  const ticket = await db.one('SELECT id, ticket_no FROM tickets WHERE id = ?', [Number(req.params.id)]);
  if (!ticket) return res.status(404).json({ error: '工单不存在' });

  const files = await db.query('SELECT stored_name FROM attachments WHERE ticket_id = ?', [ticket.id]);
  await db.exec('DELETE FROM tickets WHERE id = ?', [ticket.id]);
  for (const file of files) {
    try {
      fs.unlinkSync(path.join(config.uploadDir, file.stored_name));
    } catch {
      /* 附件文件可能已不存在，忽略 */
    }
  }
  res.json({ deleted: true, id: ticket.id, ticket_no: ticket.ticket_no, attachments: files.length });
});

router.post('/tickets/:id/comments', requireAuth, async (req, res) => {
  const ticket = await loadTicket(Number(req.params.id));
  if (!canView(req.user, ticket)) return res.status(404).json({ error: '工单不存在' });
  const { body, is_internal: isInternal } = req.body || {};
  if (!body || !String(body).trim()) return res.status(400).json({ error: '回复内容不能为空' });
  if (ticket.status === 'closed' && !isAdmin(req.user.role)) {
    return res.status(400).json({ error: '工单已关闭，无法回复' });
  }

  const internal = isInternal && (isAdmin(req.user.role) || ticket.assignee_id === req.user.id) ? 1 : 0;
  const result = await db.exec(
    'INSERT INTO comments (ticket_id, user_id, body, is_internal, created_at) VALUES (?, ?, ?, ?, NOW())',
    [ticket.id, req.user.id, String(body).trim().slice(0, 5000), internal],
  );
  await db.exec('UPDATE tickets SET updated_at = NOW() WHERE id = ?', [ticket.id]);
  await logEvent(ticket.id, req.user.id, 'comment', internal ? '添加内部备注' : '新增回复');

  const comment = await db.one(
    `SELECT c.id, c.body, c.is_internal, c.created_at, c.user_id, u.display_name AS user_name, u.role
       FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`,
    [result.insertId],
  );

  if (!internal) {
    const target = req.user.id === ticket.reporter_id ? ticket.assignee_id : ticket.reporter_id;
    if (target && target !== req.user.id) {
      void notifyUser(target, {
        title: `工单 ${ticket.ticket_no} 有新回复`,
        body: `${req.user.display_name}：${String(body).trim().slice(0, 200)}`,
      }).catch(() => {});
    }
  }

  res.status(201).json({ comment });
});

export {
  router as ticketRoutes,
  CATEGORIES, STATUS_LABEL, PRIORITY_LABEL,
  WORK_ORDER, WORK_LABEL, WORK_FLOW,
};
