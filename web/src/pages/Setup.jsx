import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

const USERNAME_RE = /^[a-zA-Z0-9_-]{2,32}$/;

export default function Setup() {
  const { initialized, user, loading, reload } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    username: '',
    display_name: '',
    email: '',
    password: '',
    password_confirm: '',
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) {
    return (
      <div className="login">
        <div className="login-card" style={{ textAlign: 'center' }}>
          <p className="eyebrow">WORKGO / INITIALIZE</p>
          <p className="hint-text" style={{ marginTop: 12 }}>正在检测数据库状态…</p>
        </div>
      </div>
    );
  }

  if (initialized === true) {
    return <Navigate to={user ? '/tickets' : '/login'} replace />;
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!USERNAME_RE.test(form.username.trim())) {
      setErr('账号需为 2–32 位字母、数字、下划线或连字符');
      return;
    }
    if (!form.display_name.trim()) {
      setErr('请填写显示名称');
      return;
    }
    if (form.password.length < 8) {
      setErr('密码至少 8 位');
      return;
    }
    if (form.password !== form.password_confirm) {
      setErr('两次输入的密码不一致');
      return;
    }

    setBusy(true);
    setErr('');
    try {
      await api.setup({
        username: form.username.trim(),
        display_name: form.display_name.trim(),
        email: form.email.trim(),
        password: form.password,
        password_confirm: form.password_confirm,
      });
      await reload();
      navigate('/tickets', { replace: true });
    } catch (e2) {
      if (e2.status === 409) {
        setErr('系统已经初始化，请直接登录');
        await reload();
      } else {
        setErr(e2.message || '初始化失败');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div>
        <div className="login-card setup-card">
          <div className="login-brand">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              
              <span className="eyebrow">INITIALIZE / 00</span>
            </div>
            <h1>SETUP</h1>
            <p className="sub">数据库尚未初始化 · 创建第一个管理员账号</p>
          </div>

          <div className="setup-status">
            <span className="pip" />
            <span className="mono">DATABASE EMPTY</span>
            <span className="hint-text">表结构已就绪，等待第一份凭据</span>
          </div>

          <form className="login-form" onSubmit={submit}>
            <div className="setup-grid">
              <label className="field">
                <span>管理员账号</span>
                <input
                  className="input"
                  autoComplete="username"
                  autoFocus
                  value={form.username}
                  onChange={set('username')}
                  placeholder="admin"
                />
              </label>
              <label className="field">
                <span>显示名称</span>
                <input
                  className="input"
                  value={form.display_name}
                  onChange={set('display_name')}
                  placeholder="例如：秦墨"
                />
              </label>
            </div>

            <label className="field">
              <span>邮箱（可选）</span>
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={set('email')}
                placeholder="admin@workgo.local"
              />
            </label>

            <div className="setup-grid">
              <label className="field">
                <span>密码（至少 8 位）</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={set('password')}
                />
              </label>
              <label className="field">
                <span>确认密码</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={form.password_confirm}
                  onChange={set('password_confirm')}
                />
              </label>
            </div>

            {err ? <div className="login-err">{err}</div> : null}

            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? '正在初始化…' : '创建管理员并进入系统'}
              
            </button>
          </form>

          <p className="hint-text" style={{ marginTop: 16, lineHeight: 1.7 }}>
            初始化只会执行一次。完成后可用管理员在「系统设置 → 用户管理」中创建普通用户账号。
          </p>
        </div>
        <div className="login-foot">workgo · first run · nothing os</div>
      </div>
    </div>
  );
}
