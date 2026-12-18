import express from 'express';
import { db } from '../db.js';
import { requireAuth, isAdmin } from '../auth.js';
import { CATEGORIES, STATUS_LABEL, PRIORITY_LABEL } from './tickets.routes.js';

const router = express.Router();

router.get('/meta', requireAuth, (req, res) => {
  res.json({
    categories: CATEGORIES,
    statuses: Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
    priorities: Object.entries(PRIORITY_LABEL).map(([value, label]) => ({ value, label })),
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

  const [statusRows, priorityRows, categoryRows, avgRow, totals, persons] = await Promise.all([
    db.query(`SELECT status, COUNT(*) AS c FROM tickets WHERE 1=1 ${where} GROUP BY status`, params),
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
              SUM(priority = 'urgent' AND status IN ('new','accepted','processing')) AS urgent_open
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
  };

  res.json({
    totals: totalsNum,
    status: statusRows.map((r) => ({ value: r.status, label: STATUS_LABEL[r.status] || r.status, count: Number(r.c) })),
    priority: priorityRows.map((r) => ({ value: r.priority, label: PRIORITY_LABEL[r.priority] || r.priority, count: Number(r.c) })),
    category: categoryRows.map((r) => ({ value: r.category, count: Number(r.c) })),
    avgResolutionHours: avgRow?.avg_hours ?? null,
    resolvedCount: Number(avgRow?.resolved_count || 0),
    agents: persons,
    series: days,
  });
});

export default router;
