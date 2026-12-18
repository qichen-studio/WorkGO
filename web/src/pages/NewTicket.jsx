import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { PRIORITY } from '../utils.js';

export default function NewTicket() {
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [form, setForm] = useState({ title: '', description: '', category: '其他', priority: 'normal' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    api.meta().then(setMeta).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      setErr('标题和问题描述都需要填写');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const d = await api.createTicket(form);
      navigate(`/tickets/${d.ticket.id}`);
    } catch (e2) {
      setErr(e2.message || '创建失败');
    } finally {
      setBusy(false);
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">CREATE / 04</p>
          <div className="title"><h1>新建工单</h1></div>
        </div>
        <div className="page-actions">
          <button className="btn" onClick={() => navigate('/tickets')}>
             返回队列
          </button>
        </div>
      </header>

      <form className="form-page" onSubmit={submit}>
        <div className="panel" style={{ padding: 20 }}>
          <div className="form-grid">
            <label className="field full">
              <span>标题</span>
              <input
                className="input"
                value={form.title}
                onChange={set('title')}
                maxLength={200}
                placeholder="一句话描述问题，例如：VPN 连接后无法访问内网 GitLab"
                autoFocus
              />
            </label>

            <label className="field">
              <span>分类</span>
              <select className="select" value={form.category} onChange={set('category')}>
                {(meta?.categories || ['网络', '硬件', '软件', '账号权限', '其他']).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>优先级</span>
              <select className="select" value={form.priority} onChange={set('priority')}>
                {Object.entries(PRIORITY).map(([k, v]) => (
                  <option key={k} value={k}>{v.label} / {v.en}</option>
                ))}
              </select>
            </label>

            <label className="field full">
              <span>问题描述</span>
              <textarea
                className="textarea"
                style={{ minHeight: 180 }}
                value={form.description}
                onChange={set('description')}
                placeholder={'请尽量包含：现象、发生时间、影响范围、已尝试的操作、相关报错截图或日志。'}
              />
            </label>
          </div>

          {err ? <p className="err-msg" style={{ marginTop: 12 }}>{err}</p> : null}

          <div className="form-actions">
            <button className="btn" type="button" onClick={() => navigate('/tickets')}>取消</button>
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? '正在提交…' : '提交工单'} 
            </button>
          </div>
        </div>

        <p className="hint-text" style={{ marginTop: 12 }}>
          提交后会自动生成编号，并进入「待受理」状态；处理人会收到队列提醒。
        </p>
      </form>
    </>
  );
}
