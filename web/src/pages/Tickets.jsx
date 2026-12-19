import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import {
  PRIORITY, STATUS, STATUS_ORDER, WORK_STATUS, WORK_ORDER, WORK_OPEN,
  fmtDate, timeAgo,
} from '../utils.js';

const TABS = [{ value: 'all', label: '全部' }, ...STATUS_ORDER.map((s) => ({ value: s, label: STATUS[s].label }))];
const WORK_TABS = [{ value: 'all', label: '全部' }, ...WORK_ORDER.map((s) => ({ value: s, label: WORK_STATUS[s].label }))];
// 注：'open' 不在 WORK_TABS 里，单独作为尾部按钮渲染（对应后端 WORK_OPEN 集合）

export default function Tickets() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ status: 'all', work_status: 'all', priority: 'all', category: 'all', assignee: 'all', q: '' });
  const [view, setView] = useState('ticket');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api.stats(), api.users(), api.meta()])
      .then(([s, u, m]) => {
        if (!alive) return;
        setStats(s);
        setUsers(u.users || []);
        setMeta(m);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => ({ ...f, q: searchText.trim() }));
      setPage(1);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    // 「状态」统一按工作进度口径：工单视图也把所选状态作为 work_status 发送
    const statusValue = view === 'work' ? filters.work_status : filters.status;
    const params = {
      ...filters,
      status: 'all',
      work_status: statusValue && statusValue !== 'all' ? statusValue : 'all',
      page,
      pageSize,
    };
    api.tickets(params)
      .then((d) => {
        if (!alive) return;
        setItems(d.items || []);
        setTotal(d.total || 0);
      })
      .catch((e) => { if (alive) setError(e.message || '加载失败'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [filters, page, pageSize, view]);

  const tabCount = useMemo(() => {
    // 状态页签计数也按工作进度分布，和筛选结果保持一致
    const map = { all: Number(stats?.totals?.total || 0) };
    (stats?.workStatus || []).forEach((s) => { map[s.value] = s.count; });
    return map;
  }, [stats]);

  const workTabCount = useMemo(() => {
    const map = { all: Number(stats?.totals?.total || 0) };
    (stats?.workStatus || []).forEach((s) => { map[s.value] = s.count; });
    // 「待处理」= 工作进度还没走完的 5 个节点（待受理→待交付）
    map.open = (stats?.workStatus || [])
      .filter((s) => WORK_OPEN.includes(s.value))
      .reduce((sum, s) => sum + Number(s.count || 0), 0);
    return map;
  }, [stats]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const assignees = users;

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">QUEUE / 01</p>
          <div className="title">
            <h1>工单队列</h1>
            <span className="count">{String(total).padStart(2, '0')}</span>
          </div>
        </div>
        <div className="page-actions">
          <button className="btn primary" onClick={() => navigate('/tickets/new')}>
             新建工单
          </button>
        </div>
      </header>

      <div className="filters">
        <span className="filter-label">{view === 'work' ? '工作' : '工单'}</span>
        {view === 'work' ? (
          <div className="seg">
            {WORK_TABS.map((t) => (
              <button
                key={t.value}
                className={filters.work_status === t.value ? 'on' : ''}
                onClick={() => { setFilters((f) => ({ ...f, work_status: t.value })); setPage(1); }}
              >
                {t.label}
                {t.value !== 'all' && workTabCount[t.value] != null ? <span className="n">{workTabCount[t.value]}</span> : null}
              </button>
            ))}
            <button
              className={filters.work_status === 'open' ? 'on' : ''}
              onClick={() => { setFilters((f) => ({ ...f, work_status: 'open' })); setPage(1); }}
            >
              待处理
              {workTabCount.open != null ? <span className="n">{workTabCount.open}</span> : null}
            </button>
          </div>
        ) : (
          <div className="seg">
            {TABS.map((t) => (
              <button
                key={t.value}
                className={filters.status === t.value ? 'on' : ''}
                onClick={() => { setFilters((f) => ({ ...f, status: t.value })); setPage(1); }}
              >
                {t.label}
                {t.value !== 'all' && tabCount[t.value] != null ? <span className="n">{tabCount[t.value]}</span> : null}
              </button>
            ))}
          </div>
        )}

        <div className="search">
          
          <input
            className="input"
            placeholder="搜索标题 / 描述 / 工单编号"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>

        <select className="select" value={filters.priority} onChange={(e) => { setFilters((f) => ({ ...f, priority: e.target.value })); setPage(1); }}>
          <option value="all">全部优先级</option>
          {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>

        <select className="select" value={filters.category} onChange={(e) => { setFilters((f) => ({ ...f, category: e.target.value })); setPage(1); }}>
          <option value="all">全部分类</option>
          {(meta?.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        <select className="select" value={filters.assignee} onChange={(e) => { setFilters((f) => ({ ...f, assignee: e.target.value })); setPage(1); }}>
          <option value="all">全部处理人</option>
          <option value="me">指派给我</option>
          <option value="none">未指派</option>
          {assignees.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}
        </select>
      </div>

      {error ? <div className="panel" style={{ padding: 16, color: '#ff8b90', marginBottom: 16 }}>{error}</div> : null}

      <div className="table">
        <div className="thead">
          <span>编号</span>
          <span>标题</span>
          <span>{view === 'work' ? '工作' : '状态'}</span>
          <span>优先级</span>
          <span>提交人</span>
          <span>处理人</span>
          <span>更新时间</span>
        </div>

        {loading ? (
          <>
            <div className="skeleton" />
            <div className="skeleton" />
            <div className="skeleton" />
          </>
        ) : items.length === 0 ? (
          <div className="empty">
            <div className="dot-glyph">000</div>
            <p>没有符合条件的工单</p>
          </div>
        ) : (
          items.map((t) => (
            <div className="trow" key={t.id} onClick={() => navigate(`/tickets/${t.id}`)}>
              <span className="t-no">{t.ticket_no}</span>
              <span className="t-title">
                <span className="txt">{t.title}</span>
                {t.comment_count ? <span className="t-no" style={{ color: '#4f4f4d' }}>{t.comment_count} 回复</span> : null}
              </span>
              <span>
                {view === 'work'
                  ? <span className={`badge ${WORK_STATUS[t.work_status]?.tone || ''}`}><i className="dot" />{WORK_STATUS[t.work_status]?.label || t.work_status || '—'}</span>
                  : <span className={`badge ${STATUS[t.status]?.tone || ''}`}><i className="dot" />{STATUS[t.status]?.label || t.status}</span>}
              </span>
              <span className={`prio ${t.priority}`}>{PRIORITY[t.priority]?.en || t.priority}</span>
              <span className="t-meta">{t.reporter_name}</span>
              <span className="t-meta">{t.assignee_name || '—'}</span>
              <span className="t-time" title={fmtDate(t.updated_at)}>{timeAgo(t.updated_at)}</span>
            </div>
          ))
        )}
      </div>

      <div className="filters" style={{ marginTop: 14, justifyContent: 'space-between' }}>
        <span className="hint-text">
          共 {total} 条 · 第 {page} / {totalPages} 页
        </span>
        <div className="row-actions">
          <button className="btn small" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>上一页</button>
          <button className="btn small" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>下一页 </button>
        </div>
      </div>
    </>
  );
}
