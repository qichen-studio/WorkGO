import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ROLE, fmtDate } from '../utils.js';

const EMPTY_FORM = { username: '', display_name: '', role: 'user', password: '', email: '' };

export default function UserManager({ compact = false }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [resetFor, setResetFor] = useState(null);
  const [resetPwd, setResetPwd] = useState('');

  async function load() {
    try {
      const d = await api.adminUsers();
      setUsers(d.users || []);
      setErr('');
    } catch (e) {
      setErr(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function create(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErr('');
    setNotice('');
    try {
      await api.createUser(form);
      setForm(EMPTY_FORM);
      setNotice(`账号 ${form.username} 已创建`);
      await load();
    } catch (e2) {
      setErr(e2.message || '创建失败');
    } finally {
      setBusy(false);
    }
  }

  async function patchUser(id, payload, message) {
    setErr('');
    setNotice('');
    try {
      await api.updateUser(id, payload);
      setNotice(message);
      await load();
    } catch (e2) {
      setErr(e2.message || '操作失败');
    }
  }

  async function removeUser(u) {
    setErr('');
    setNotice('');
    if (!window.confirm(`确定删除账号 @${u.username}（${u.display_name}）？`)) return;
    try {
      await api.deleteUser(u.id);
      setNotice(`账号 @${u.username} 已删除`);
      await load();
    } catch (e2) {
      setErr(e2.message || '删除失败');
    }
  }

  async function savePassword(id) {
    if (resetPwd.length < 8) {
      setErr('密码至少 8 位');
      return;
    }
    await patchUser(id, { password: resetPwd }, '密码已重置');
    setResetFor(null);
    setResetPwd('');
  }

  return (
    <div>
      {err ? <div className="panel" style={{ padding: 12, color: '#ff8b90', marginBottom: 14 }}>{err}</div> : null}
      {notice ? <div className="panel" style={{ padding: 12, color: '#b9d8b9', marginBottom: 14 }}>{notice}</div> : null}

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-head">
          <span className="eyebrow">NEW ACCOUNT</span>
          <span className="hint-text">新建账号（角色可随时调整）</span>
        </div>
        <form onSubmit={create} style={{ padding: 16 }}>
          <div className="settings-grid">
            <label className="field">
              <span>账号</span>
              <input className="input" value={form.username} onChange={set('username')} placeholder="zhang" autoComplete="off" />
            </label>
            <label className="field">
              <span>昵称</span>
              <input className="input" value={form.display_name} onChange={set('display_name')} placeholder="张小明" />
            </label>
            <label className="field">
              <span>角色</span>
              <select className="select" value={form.role} onChange={set('role')}>
                <option value="user">用户 / USER</option>
                <option value="admin">管理员 / ADMIN</option>
              </select>
            </label>
            <label className="field">
              <span>初始密码（至少 8 位）</span>
              <input className="input" type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
            </label>
          </div>
          <div className="form-actions" style={{ marginTop: 14 }}>
            <button className="btn primary" type="submit" disabled={busy}>
               {busy ? '创建中…' : '创建账号'}
            </button>
          </div>
        </form>
      </div>

      <div className="table utable">
        <div className="thead">
          <span>账号</span>
          <span>昵称</span>
          <span>角色</span>
          <span>状态</span>
          <span>创建时间</span>
          <span>操作</span>
        </div>

        {loading ? (
          <div className="skeleton" />
        ) : (
          users.map((u) => (
            <div className="trow" key={u.id} style={{ cursor: 'default' }}>
              <span className="t-no">@{u.username}</span>
              <span className="t-title"><span className="txt">{u.display_name}</span></span>
              <span>
                <select
                  className="select"
                  style={{ height: 28, fontSize: 12, padding: '0 24px 0 8px' }}
                  value={u.role}
                  onChange={(e) => patchUser(u.id, { role: e.target.value }, `@${u.username} 角色改为 ${ROLE[e.target.value]}`)}
                >
                  {Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </span>
              <span>
                <button
                  className={`badge ${Number(u.active) ? 'accepted' : 'closed'}`}
                  style={{ cursor: 'pointer', background: 'transparent' }}
                  onClick={() => patchUser(u.id, { active: !Number(u.active) }, Number(u.active) ? `@${u.username} 已停用` : `@${u.username} 已启用`)}
                >
                  <i className="dot" />{Number(u.active) ? '启用' : '停用'}
                </button>
              </span>
              <span className="t-time">{fmtDate(u.created_at)}</span>
              <span>
                {resetFor === u.id ? (
                  <span className="row-actions">
                    <input
                      className="input"
                      style={{ width: 110, height: 28, fontSize: 12 }}
                      type="password"
                      placeholder="新密码"
                      value={resetPwd}
                      onChange={(e) => setResetPwd(e.target.value)}
                      autoFocus
                    />
                    <button className="btn small" onClick={() => savePassword(u.id)}>保存</button>
                    <button className="btn ghost small" onClick={() => { setResetFor(null); setResetPwd(''); }}>取消</button>
                  </span>
                ) : (
                  <span className="row-actions">
                    <button className="btn ghost small" onClick={() => { setResetFor(u.id); setResetPwd(''); }}>重置密码</button>
                    <button className="btn ghost small" onClick={() => removeUser(u)}>
                      删除
                    </button>
                  </span>
                )}
              </span>
            </div>
          ))
        )}
      </div>

      {!compact ? (
        <p className="hint-text" style={{ marginTop: 12 }}>
          普通用户可提交工单、处理指派给自己的工单；管理员拥有全部权限与系统设置。已产生工单记录的账号不能物理删除，请改用「停用」。
        </p>
      ) : null}
    </div>
  );
}
