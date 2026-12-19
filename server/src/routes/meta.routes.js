import express from 'express';
import { db } from '../db.js';
import { requireAuth, isAdmin } from '../auth.js';
import {
  CATEGORIES, STATUS_LABEL, PRIORITY_LABEL, WORK_ORDER, WORK_LABEL, WORK_FLOW,
} from './tickets.routes.js';

const router = express.Router();

router.get('/meta', requireAuth, (req, res) => {
  res.json({
    categories: CATEGORIES,
    statuses: Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
    priorities: Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label })),
    workStatuses: WORK_ORDER.map((value) => ({ value, label: WORK_LABEL[value], next: WORK_FLOW[value] || [] })),
    me: req.user,
  });
});

router.get('/users', requireAuth, async (req, res) => {
  const users = await db.query(
    'SELECT id, username, display_name, role, email FROM users WHERE active = 1 ORDER BY FIELD(role, "admin", "user"), id',
  );
  res.json({ users });
});

router.get('/stats', requireAuth, async (req, res) => {
  const staff = isAdmin(req.user.role);
  const where = staff ? '' : 'AND (reporter_id = ? OR assignee_id = ?)';
  const params = staff ? [] : [req.user.id, req.user.id];

  const [statusRows, workStatusRows, viewRows, priorityRows, categoryRows, avgRow, totals, persons] = await Promise.all([
    db.query(`SELECT status, COUNT(*) AS c FROM tickets WHERE 1=1 ${where} GROUP BY status`, params),
    db.query(`SELECT work_status, COUNT(*) AS c FROM tickets WHERE 1=1 ${where} GROUP BY work_status`, params),
    db.query(`SELECT progress_view, COUNT(*) AS c FROM tickets WHERE 1=1 ${where} GROUP BY progress_view`, params),
    db.query(`SELECT priority, COUNT(*) AS c FROM tickets WHERE 1=1 ${where} GROUP BY priority`, params),
    db.query(`SELECT category, COUNT(*) AS c FROM tickets WHERE 1=1 ${where} GROUP BY category`, params),
    db.one(
      `SELECT ROUND(AVG(TIMESTAMPDIFF(HOUR, created_at, resolved_at)), 1) AS avg_hours,
              COUNT(*) AS resolved_count
         FROM tickets WHERE resolved_at IS NOT NULL ${where}`,
      params,
    ),
    db.one(
      `SELECT COUNT(*) AS total,
              SUM(status = 'new') AS fresh,
              SUM(status IN ('accepted','processing')) AS working,
              SUM(status IN ('resolved','closed')) AS done,
              SUM(assignee_id IS NULL AND status IN ('new','accepted')) AS unassigned,
              SUM(priority = 'urgent' AND status IN ('new','accepted','processing')) AS urgent_open,
              SUM(work_status = 'pending') AS work_pending,
              SUM(work_status IN ('to_confirm','confirmed','making','to_deliver')) AS work_in_progress,
              SUM(work_status = 'delivered') AS work_delivered,
              SUM(work_status = 'completed') AS work_completed,
              SUM(work_status = 'closed') AS work_closed,
              SUM(progress_view = 'ticket') AS view_ticket,
              SUM(progress_view = 'work') AS view_work
         FROM tickets WHERE 1=1 ${where}`,
      params,
    ),
    db.query(
      `SELECT u.id, u.display_name, u.role,
              SUM(t.status IN ('new','accepted','processing')) AS open_count
         FROM users u
         LEFT JOIN tickets t ON t.assignee_id = u.id
        WHERE u.active = 1
        GROUP BY u.id ORDER BY open_count DESC, u.id`,
    ),
  ]);

  const createdSeries = await db.query(
    `SELECT DATE(created_at) AS d, COUNT(*) AS c FROM tickets
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) ${where}
      GROUP BY DATE(created_at)`,
    params,
  );
  const resolvedSeries = await db.query(
    `SELECT DATE(resolved_at) AS d, COUNT(*) AS c FROM tickets
      WHERE resolved_at IS NOT NULL AND resolved_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) ${where}
      GROUP BY DATE(resolved_at)`,
    params,
  );

  const days = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({ date: key, created: 0, resolved: 0 });
  }
  for (const row of createdSeries) {
    const hit = days.find((x) => x.date === String(row.d).slice(0, 10));
    if (hit) hit.created = Number(row.c);
  }
  for (const row of resolvedSeries) {
    const hit = days.find((x) => x.date === String(row.d).slice(0, 10));
    if (hit) hit.resolved = Number(row.c);
  }

  const totalsNum = {
    total: Number(totals?.total || 0),
    fresh: Number(totals?.fresh || 0),
    working: Number(totals?.working || 0),
    done: Number(totals?.done || 0),
    unassigned: Number(totals?.unassigned || 0),
    urgent_open: Number(totals?.urgent_open || 0),
    work_pending: Number(totals?.work_pending || 0),
    work_in_progress: Number(totals?.work_in_progress || 0),
    work_delivered: Number(totals?.work_delivered || 0),
    work_completed: Number(totals?.work_completed || 0),
    work_closed: Number(totals?.work_closed || 0),
    view_ticket: Number(totals?.view_ticket || 0),
    view_work: Number(totals?.view_work || 0),
  };

  // 工作进度分布：按 WORK_ORDER 固定顺序补零
  const workCount = new Map(workStatusRows.map((r) => [r.work_status, Number(r.c)]));
  const workStatus = WORK_ORDER.map((value) => ({
    value,
    label: WORK_LABEL[value],
    count: workCount.get(value) || 0,
  }));

  // 进度展示方式分布（工单进度 / 工作进度）
  const viewCount = new Map(viewRows.map((r) => [r.progress_view, Number(r.c)]));
  const progressView = [
    { value: 'ticket', label: '工单进度', count: viewCount.get('ticket') || 0 },
    { value: 'work', label: '工作进度', count: viewCount.get('work') || 0 },
  ];

  res.json({
    totals: totalsNum,
    status: statusRows.map((r) => ({ value: r.status, label: STATUS_LABEL[r.status] || r.status, count: Number(r.c) })),
    workStatus,
    progressView,
    priority: priorityRows.map((r) => ({ value: r.priority, label: PRIORITY_LABEL[r.priority] || r.priority, count: Number(r.c) })),
    category: categoryRows.map((r) => ({ value: r.category, count: Number(r.c) })),
    avgResolutionHours: avgRow?.avg_hours ?? null,
    resolvedCount: Number(avgRow?.resolved_count || 0),
    agents: persons,
    series: days,
  });
});

export default router;
