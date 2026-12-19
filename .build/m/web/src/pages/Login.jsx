import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Login() {
  const { user, login, initialized } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (initialized === false) return <Navigate to="/setup" replace />;
  if (user) return <Navigate to="/tickets" replace />;

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!username.trim() || !password) {
      setErr('请输入账号和密码');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await login(username.trim(), password);
      navigate('/tickets');
    } catch (e2) {
      setErr(e2.message || '登录失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div>
        <div className="login-card">
          <div className="login-brand">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              
              <span className="eyebrow">WORKGO / TICKET OS</span>
            </div>
            <h1>WORKGO</h1>
            <p className="sub">工单系统 · Nothing 设计语言 · 内网部署</p>
          </div>

          <form className="login-form" onSubmit={submit}>
            <label className="field">
              <span>账号</span>
              <input
                className="input"
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
              />
            </label>
            <label className="field">
              <span>密码</span>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="password"
              />
            </label>

            {err ? <div className="login-err">{err}</div> : null}

            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? '正在验证…' : '进入系统'}
              
            </button>
          </form>
        </div>
        <div className="login-foot">workgo · internal build · nothing os</div>
      </div>
    </div>
  );
}
