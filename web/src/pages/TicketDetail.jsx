import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import {
  CATEGORY_EN, PRIORITY, ROLE, STATUS, STATUS_ORDER,
  WORK_STATUS, WORK_ORDER, WORK_FLOW,
  fileExt, fmtDate, fmtSize, timeAgo,
} from '../utils.js';
import { ProgressStepper } from '../components/ProgressStepper.jsx';

const FLOW = {
  new: ['accepted', 'processing', 'closed'],
  accepted: ['new', 'processing', 'resolved', 'closed'],
  processing: ['accepted', 'resolved', 'closed'],
  resolved: ['closed', 'processing'],
  closed: ['new'],
};

const EVENT_LABEL = {
  created: '创建工单',
  assigned: '指派变更',
  status: '状态变更',
  work_status: '工作进度变更',
  progress_view: '进度展示切换',
  priority: '优先级变更',
  comment: '回复',
  attachment: '附件',
  attachment_deleted: '删除附件',
};

const STATUS_LABELS = Object.fromEntries(STATUS_ORDER.map((s) => [s, STATUS[s].label]));
const WORK_LABELS = Object.fromEntries(WORK_ORDER.map((s) => [s, WORK_STATUS[s].label]));

export default function TicketDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [file, setFile] = useState(null);
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.ticket(id);
      setData(d);
      setError('');
    } catch (e) {
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.users().then((u) => setUsers(u.users || [])).catch(() => {}); }, []);

  const t = data?.ticket;
  const perms = data?.permissions;

  // 进度展示方式由工单上的 progress_view 决定（服务器持久化，仅管理员可切换）
  const stepperView = (t?.progress_view || 'work') === 'ticket' ? 'ticket' : 'work';

  const assignees = users;

  async function patch(field, value) {
    if (!t) return;
    setSaving(true);
    setActionError('');
    try {
      await api.patchTicket(t.id, { [field]: value });
      await load();
    } catch (e) {
      setActionError(e.message || '操作失败');
    } finally {
      setSaving(false);
    }
  }

  async function submitComment(e) {
    e.preventDefault();
    if (!body.trim() && !file) return;
    setPosting(true);
    setActionError('');
    try {
      if (file) await api.uploadAttachment(t.id, file);
      if (body.trim()) await api.addComment(t.id, { body: body.trim(), is_internal: internal });
      setBody('');
      setFile(null);
      setInternal(false);
      await load();
    } catch (e) {
      setActionError(e.message || '提交失败');
    } finally {
      setPosting(false);
    }
  }

  async function uploadNow(f) {
    if (!f) return;
    setSaving(true);
    setActionError('');
    try {
      await api.uploadAttachment(t.id, f);
      await load();
    } catch (e) {
      setActionError(e.message || '上传失败');
    } finally {
      setSaving(false);
    }
  }
  async function removeAttachment(a) {
    const ok = window.confirm(`确定删除附件 ${a.original_name}？此操作无法恢复。`);
    if (!ok) return;
    setSaving(true);
    setActionError('');
    try {
      await api.deleteAttachment(t.id, a.id);
      await load();
    } catch (e) {
      setActionError(e.message || '删除附件失败');
    } finally {
      setSaving(false);
    }
  }


  async function removeTicket() {
    const ok = window.confirm(`确定删除工单 ${t.ticket_no}？\n回复、附件与动态记录会一并删除，且无法恢复。`);
    if (!ok) return;
    setSaving(true);
    setActionError('');
    try {
      await api.deleteTicket(t.id);
      navigate('/tickets');
    } catch (e) {
      setActionError(e.message || '删除失败');
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="panel" style={{ padding: 40, textAlign: 'center' }}>
        <div className="dot-glyph">··</div>
        <p className="hint-text">正在读取工单…</p>
      </div>
    );
  }

  if (error || !t) {
    return (
      <div className="panel" style={{ padding: 40, textAlign: 'center' }}>
        <div className="dot-glyph">404</div>
        <p className="err-msg">{error || '工单不存在'}</p>
        <button className="btn" style={{ marginTop: 12 }} onClick={() => navigate('/tickets')}>返回队列</button>
      </div>
    );
  }

  const statusOptions = [t.status, ...(perms.canManage ? FLOW[t.status] || [] : [])].filter(
    (s, i, arr) => arr.indexOf(s) === i,
  );

  const workStatus = t.work_status || 'pending';
  const workIndex = WORK_ORDER.indexOf(workStatus);
  const workNext = WORK_FLOW[workStatus] || [];
  // 已交付之后不再走普通流转，只保留「交付打回 / 交付通过」两个动作
  const workDropdown = workStatus === 'delivered'
    ? []
    : [workStatus, ...(perms.canWorkManage ? workNext : [])].filter((s, i, arr) => arr.indexOf(s) === i);
  const canDeliverDecision = perms.canWorkManage && workStatus === 'delivered';

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">DETAIL / 03</p>
          <div className="title">
            <h1>工单详情</h1>
            <span className="count" style={{ fontSize: 26 }}>{t.ticket_no}</span>
          </div>
        </div>
        <div className="page-actions">
          {saving ? <span className="hint-text">保存中…</span> : null}
          <button className="btn" onClick={() => navigate('/tickets')}>
             返回队列
          </button>
        </div>
      </header>

      {actionError ? <div className="panel" style={{ padding: 12, color: '#ff8b90', marginBottom: 16 }}>{actionError}</div> : null}

      <div className="detail">
        <section>
          <div className="detail-head">
            <div className="no">
              <span>{t.ticket_no}</span>
              <span>·</span>
              <span>{CATEGORY_EN[t.category] || t.category} / {t.category}</span>
              <span>·</span>
              <span>提交于 {fmtDate(t.created_at)}</span>
            </div>
            <h1>{t.title}</h1>
            <div className="row-actions">
              <span className={`prio ${t.priority}`} style={{ alignSelf: 'center' }}>{PRIORITY[t.priority]?.en}</span>
              <span className="hint-text" style={{ alignSelf: 'center' }}>由 {t.reporter_name} 提交</span>
              {t.assignee_name ? <span className="hint-text" style={{ alignSelf: 'center' }}>· {t.assignee_name} 处理</span> : null}
            </div>

            <div className="progress-status-bar">
              {stepperView === 'ticket'
                ? <span className={`badge ${STATUS[t.status]?.tone || ''}`}><i className="dot" />{STATUS[t.status]?.label || t.status}</span>
                : <span className={`badge ${WORK_STATUS[workStatus]?.tone || ''}`}><i className="dot" />{WORK_STATUS[workStatus]?.label || workStatus}</span>}
            </div>

            {stepperView === 'ticket' ? (
              <ProgressStepper
                order={STATUS_ORDER}
                labels={STATUS_LABELS}
                status={t.status}
                title="FLOW / 工单"
                hint={`${String(Math.max(0, STATUS_ORDER.indexOf(t.status)) + 1).padStart(2, '0')} / ${STATUS_ORDER.length}`}
              />
            ) : (
              <ProgressStepper
                order={WORK_ORDER}
                labels={WORK_LABELS}
                status={workStatus}
                title="FLOW / 工作"
                hint={`${String(Math.max(0, workIndex) + 1).padStart(2, '0')} / ${WORK_ORDER.length}`}
              />
            )}
          </div>

          <div className="detail-body">{t.description}</div>

          <div className="thread">
            <div className="thread-title">
              <span className="eyebrow">THREAD / {String(data.comments.length).padStart(2, '0')}</span>
              <span className="line" />
            </div>

            {data.comments.length === 0 ? (
              <div className="empty" style={{ padding: '28px 0' }}>
                <div className="dot-glyph">000</div>
                <p>还没有回复，写下第一条处理记录</p>
              </div>
            ) : (
              data.comments.map((c) => (
                <article className={`cmt ${c.is_internal ? 'internal' : ''}`} key={c.id}>
                  <div>
                    <div className="cmt-head">
                      <b>{c.user_name}</b>
                      <span className="hint-text">{ROLE[c.role] || c.role}</span>
                      <time>{fmtDate(c.created_at)} · {timeAgo(c.created_at)}</time>
                      {c.is_internal ? <span className="tag">internal</span> : null}
                    </div>
                    <div className="cmt-body">{c.body}</div>
                  </div>
                </article>
              ))
            )}
          </div>

          {(perms.canComment && (t.status !== 'closed' || perms.canManage)) ? (
            <form className="composer" onSubmit={submitComment}>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={perms.canManage ? '记录处理进展、结论或给提交人的回复…' : '补充说明或追问…'}
              />
              <div className="composer-foot">
                <div className="row-actions">
                  {perms.canManage ? (
                    <label className="check">
                      <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                      内部备注（提交人不可见）
                    </label>
                  ) : null}
                  <label className="btn ghost small" style={{ cursor: 'pointer' }}>
                    {file ? file.name : '添加附件'}
                    <input
                      type="file"
                      hidden
                      onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }}
                    />
                  </label>
                </div>
                <button className="btn primary small" type="submit" disabled={posting || (!body.trim() && !file)}>
                  {posting ? '提交中…' : '提交回复'} 
                </button>
              </div>
            </form>
          ) : (
            <p className="hint-text" style={{ marginTop: 16 }}>工单已关闭，如需继续请先重新打开。</p>
          )}
        </section>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">PROPERTIES</span>
              <span className="hint-text">{CATEGORY_EN[t.category]}</span>
            </div>
            <dl className="meta-list" style={{ margin: 0 }}>
              <div className="meta-row">
                <dt>状态</dt>
                <dd>
                  {perms.canManage ? (
                    <select className="select" style={{ height: 28, fontSize: 12, padding: '0 26px 0 8px' }} value={t.status} onChange={(e) => patch('status', e.target.value)} disabled={saving}>
                      {statusOptions.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                    </select>
                  ) : (
                    <span className={`badge ${STATUS[t.status]?.tone || ''}`}><i className="dot" />{STATUS[t.status]?.label}</span>
                  )}
                </dd>
              </div>

              <div className="meta-row">
                <dt>工作进度</dt>
                <dd>
                  {canDeliverDecision ? (
                    <span className={`badge ${WORK_STATUS[workStatus]?.tone || ''}`}><i className="dot" />{WORK_STATUS[workStatus]?.label}</span>
                  ) : perms.canWorkManage && workDropdown.length > 1 ? (
                    <select
                      className="select"
                      style={{ height: 28, fontSize: 12, padding: '0 26px 0 8px' }}
                      value={workStatus}
                      onChange={(e) => patch('work_status', e.target.value)}
                      disabled={saving}
                    >
                      {workDropdown.map((s) => <option key={s} value={s}>{WORK_STATUS[s]?.label || s}</option>)}
                    </select>
                  ) : (
                    <span className={`badge ${WORK_STATUS[workStatus]?.tone || ''}`}><i className="dot" />{WORK_STATUS[workStatus]?.label || workStatus}</span>
                  )}
                </dd>
              </div>

              <div className="meta-row">
                <dt>优先级</dt>
                <dd>
                  {perms.canManage ? (
                    <select className="select" style={{ height: 28, fontSize: 12, padding: '0 26px 0 8px' }} value={t.priority} onChange={(e) => patch('priority', e.target.value)} disabled={saving}>
                      {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  ) : (
                    <span className={`prio ${t.priority}`}>{PRIORITY[t.priority]?.label}</span>
                  )}
                </dd>
              </div>
              <div className="meta-row">
                <dt>处理人</dt>
                <dd>
                  {perms.canAssign ? (
                    <select className="select" style={{ height: 28, fontSize: 12, padding: '0 26px 0 8px' }} value={t.assignee_id || ''} onChange={(e) => patch('assignee_id', e.target.value === '' ? null : Number(e.target.value))} disabled={saving}>
                      <option value="">未指派</option>
                      {assignees.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}
                    </select>
                  ) : (
                    t.assignee_name || '—'
                  )}
                </dd>
              </div>
              <div className="meta-row"><dt>提交人</dt><dd>{t.reporter_name}</dd></div>
              <div className="meta-row"><dt>分类</dt><dd>{t.category}</dd></div>
              <div className="meta-row"><dt>创建时间</dt><dd className="mono">{fmtDate(t.created_at)}</dd></div>
              {t.work_step_at ? <div className="meta-row"><dt>工作进度更新</dt><dd className="mono">{fmtDate(t.work_step_at)}</dd></div> : null}
              <div className="meta-row"><dt>最近更新</dt><dd className="mono">{fmtDate(t.updated_at)}</dd></div>
              {t.resolved_at ? <div className="meta-row"><dt>解决时间</dt><dd className="mono">{fmtDate(t.resolved_at)}</dd></div> : null}
              {t.closed_at ? <div className="meta-row"><dt>关闭时间</dt><dd className="mono">{fmtDate(t.closed_at)}</dd></div> : null}
            </dl>

            {canDeliverDecision ? (
              <div style={{ padding: 12, borderTop: '1px solid #1a1a1a' }}>
                <div className="hint-text" style={{ marginBottom: 8 }}>交付验收 · 已交付</div>
                <div className="row-actions" style={{ flexDirection: 'column' }}>
                  <button
                    className="btn primary small"
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    disabled={saving}
                    onClick={() => patch('work_status', 'completed')}
                  >
                    交付通过 → 已完成
                  </button>
                  <button
                    className="btn small"
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    disabled={saving}
                    onClick={() => patch('work_status', 'to_confirm')}
                  >
                    交付打回 → 待确认
                  </button>
                </div>
              </div>
            ) : null}

            {perms.canClose ? (
              <div style={{ padding: 12, borderTop: '1px solid #1a1a1a' }}>
                <button className="btn small" style={{ width: '100%', justifyContent: 'flex-start' }} disabled={saving} onClick={() => patch('status', 'closed')}>
                  关闭工单
                </button>
              </div>
            ) : null}

            {perms.canDelete ? (
              <div style={{ padding: 12, borderTop: '1px solid #1a1a1a' }}>
                <button className="btn small danger" style={{ width: '100%', justifyContent: 'flex-start' }} disabled={saving} onClick={removeTicket}>
                  删除工单
                </button>
              </div>
            ) : null}
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">ATTACHMENTS / {String(data.attachments.length).padStart(2, '0')}</span>
              <label className="btn ghost small" style={{ cursor: 'pointer' }}>
                上传
                <input type="file" hidden onChange={(e) => { uploadNow(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            </div>
            {data.attachments.length === 0 ? (
              <p className="hint-text" style={{ padding: '18px 16px' }}>暂无附件</p>
            ) : (
              <div className="attach-list">
                {data.attachments.map((a) => (
                  <div className="attach-row" key={a.id}>
                    <a className="attach" href={api.attachmentUrl(t.id, a.id)} target="_blank" rel="noreferrer">
                      <span className="ico">{fileExt(a.original_name)}</span>
                      <span className="nm">{a.original_name}</span>
                      <span className="sz">{fmtSize(a.size)}</span>
                    </a>
                    <button className="attach-del" type="button" disabled={saving} onClick={() => removeAttachment(a)}>删除</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="eyebrow">ACTIVITY</span>
              <span className="hint-text">动态</span>
            </div>
            <div style={{ padding: '10px 16px 14px' }}>
              {data.events.length === 0 ? (
                <p className="hint-text">暂无动态</p>
              ) : (
                data.events.slice(-12).reverse().map((e) => (
                  <div className="event-line" key={e.id}>
                    <span className="pip" />
                    <span style={{ color: '#8b8b88' }}>{e.actor_name}</span>
                    <span>{e.detail || EVENT_LABEL[e.type] || e.type}</span>
                    <span style={{ marginLeft: 'auto' }}>{timeAgo(e.created_at)}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
