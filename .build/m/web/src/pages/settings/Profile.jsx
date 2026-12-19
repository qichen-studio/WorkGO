import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';

function Toggle({ checked, onChange, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export default function ProfileSettings() {
  const { reload } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [smtpConfigured, setSmtpConfigured] = useState(false);

  const [account, setAccount] = useState({ username: '', display_name: '', email: '' });
  const [notify, setNotify] = useState({ bark_key: '', bark_enabled: false, email_notify: false });
  const [pwd, setPwd] = useState({ current_password: '', password: '', password_confirm: '' });

  const [accountMsg, setAccountMsg] = useState(null);
  const [pwdMsg, setPwdMsg] = useState(null);
  const [notifyMsg, setNotifyMsg] = useState(null);
  const [barkMsg, setBarkMsg] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api.profile()
      .then((d) => {
        const p = d.profile;
        setAccount({ username: p.username, display_name: p.display_name, email: p.email || '' });
        setNotify({ bark_key: p.bark_key || '', bark_enabled: p.bark_enabled, email_notify: p.email_notify });
        setSmtpConfigured(Boolean(d.smtpConfigured));
      })
      .catch((e) => setAccountMsg({ type: 'err', text: e.message || '加载失败' }))
      .finally(() => setLoading(false));
  }, []);

  const setA = (k) => (e) => setAccount((s) => ({ ...s, [k]: e.target.value }));
  const setP = (k) => (e) => setPwd((s) => ({ ...s, [k]: e.target.value }));
  const setN = (k) => (v) => setNotify((s) => ({ ...s, [k]: v }));

  async function saveAccount(e) {
    e.preventDefault();
    setBusy('account');
    setAccountMsg(null);
    try {
      const d = await api.updateProfile({
        username: account.username,
        display_name: account.display_name,
        email: account.email,
      });
      setAccount({ username: d.profile.username, display_name: d.profile.display_name, email: d.profile.email || '' });
      setAccountMsg({ type: 'ok', text: '账号资料已保存' });
      await reload();
    } catch (e2) {
      setAccountMsg({ type: 'err', text: e2.message || '保存失败' });
    } finally {
      setBusy('');
    }
  }

  async function savePassword(e) {
    e.preventDefault();
    setBusy('pwd');
    setPwdMsg(null);
    try {
      await api.updateProfile({
        current_password: pwd.current_password,
        password: pwd.password,
        password_confirm: pwd.password_confirm,
      });
      setPwd({ current_password: '', password: '', password_confirm: '' });
      setPwdMsg({ type: 'ok', text: '密码已更新，下次登录请使用新密码' });
    } catch (e2) {
      setPwdMsg({ type: 'err', text: e2.message || '修改失败' });
    } finally {
      setBusy('');
    }
  }

  async function saveNotify(e) {
    e.preventDefault();
    setBusy('notify');
    setNotifyMsg(null);
    try {
      const d = await api.updateProfile(notify);
      setNotify({
        bark_key: d.profile.bark_key || '',
        bark_enabled: d.profile.bark_enabled,
        email_notify: d.profile.email_notify,
      });
      setNotifyMsg({ type: 'ok', text: '通知渠道设置已保存' });
    } catch (e2) {
      setNotifyMsg({ type: 'err', text: e2.message || '保存失败' });
    } finally {
      setBusy('');
    }
  }

  async function testBark() {
    setBarkMsg(null);
    setBusy('bark');
    try {
      await api.testBark(notify.bark_key);
      setBarkMsg({ type: 'ok', text: '测试推送已发送，请查看 Bark 通知' });
    } catch (e2) {
      setBarkMsg({ type: 'err', text: e2.message || '测试失败' });
    } finally {
      setBusy('');
    }
  }

  if (loading) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center' }}>
        <div className="dot-glyph">··</div>
        <p className="hint-text">正在读取设置…</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="panel">
        <div className="panel-head">
          <span className="eyebrow">ACCOUNT</span>
          <span className="hint-text">账号资料</span>
        </div>
        <form onSubmit={saveAccount} style={{ padding: 16 }}>
          <div className="settings-grid">
            <label className="field">
              <span>用户名（登录用）</span>
              <input className="input" value={account.username} onChange={setA('username')} placeholder="admin" autoComplete="username" />
            </label>
            <label className="field">
              <span>昵称（工单署名）</span>
              <input className="input" value={account.display_name} onChange={setA('display_name')} placeholder="秦墨" />
            </label>
            <label className="field span-2">
              <span>邮箱（用于邮件通知）</span>
              <input className="input" type="email" value={account.email} onChange={setA('email')} placeholder="admin@workgo.local" />
            </label>
          </div>
          {accountMsg ? (
            <p className={accountMsg.type === 'ok' ? 'ok-msg' : 'err-msg'} style={{ marginTop: 12 }}>{accountMsg.text}</p>
          ) : null}
          <div className="settings-actions">
            <button className="btn primary" type="submit" disabled={busy === 'account'}>
              {busy === 'account' ? '保存中…' : '保存资料'} 
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <span className="eyebrow">PASSWORD</span>
          <span className="hint-text">修改密码</span>
        </div>
        <form onSubmit={savePassword} style={{ padding: 16 }}>
          <label className="field" style={{ marginBottom: 14 }}>
            <span>当前密码</span>
            <input className="input" type="password" value={pwd.current_password} onChange={setP('current_password')} autoComplete="current-password" />
          </label>
          <div className="settings-grid">
            <label className="field">
              <span>新密码（至少 8 位）</span>
              <input className="input" type="password" value={pwd.password} onChange={setP('password')} autoComplete="new-password" />
            </label>
            <label className="field">
              <span>确认新密码</span>
              <input className="input" type="password" value={pwd.password_confirm} onChange={setP('password_confirm')} autoComplete="new-password" />
            </label>
          </div>
          {pwdMsg ? (
            <p className={pwdMsg.type === 'ok' ? 'ok-msg' : 'err-msg'} style={{ marginTop: 12 }}>{pwdMsg.text}</p>
          ) : null}
          <div className="settings-actions">
            <button className="btn" type="submit" disabled={busy === 'pwd' || !pwd.password}>
              {busy === 'pwd' ? '提交中…' : '更新密码'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head">
          <span className="eyebrow">NOTIFICATIONS</span>
          <span className="hint-text">通知渠道</span>
        </div>
        <form onSubmit={saveNotify} style={{ padding: 16 }}>
          <div className="notify-block">
            <div className="notify-head">
              <div>
                <b>Bark</b>
                <p className="hint-text">iOS 推送。填设备 Key，或自建服务的完整地址（如 https://api.day.app/xxxx）。</p>
              </div>
              <Toggle checked={notify.bark_enabled} onChange={setN('bark_enabled')} label="启用" />
            </div>
            <div className="notify-body">
              <input
                className="input"
                value={notify.bark_key}
                onChange={(e) => setN('bark_key')(e.target.value)}
                placeholder="Bark key 或自建服务地址"
                autoComplete="off"
              />
              <button className="btn small" type="button" onClick={testBark} disabled={busy === 'bark' || !notify.bark_key}>
                {busy === 'bark' ? '发送中…' : '发送测试'}
              </button>
            </div>
            {barkMsg ? <p className={barkMsg.type === 'ok' ? 'ok-msg' : 'err-msg'} style={{ marginTop: 8 }}>{barkMsg.text}</p> : null}
          </div>

          <div className="notify-block">
            <div className="notify-head">
              <div>
                <b>Email</b>
                <p className="hint-text">
                  发送到账号资料里的邮箱{account.email ? `（${account.email}）` : ''}。
                  {smtpConfigured ? '' : ' 当前管理员尚未配置 SMTP 服务器，邮件通道暂不可用。'}
                </p>
              </div>
              <Toggle checked={notify.email_notify} onChange={setN('email_notify')} label="启用" />
            </div>
          </div>

          {notifyMsg ? (
            <p className={notifyMsg.type === 'ok' ? 'ok-msg' : 'err-msg'} style={{ marginTop: 12 }}>{notifyMsg.text}</p>
          ) : null}

          <div className="settings-actions">
            <button className="btn primary" type="submit" disabled={busy === 'notify'}>
              {busy === 'notify' ? '保存中…' : '保存通知设置'} 
            </button>
          </div>
        </form>
      </section>

      <p className="hint-text">
        站内通知规则：工单被指派给你、你提交的工单状态变更、工单有新回复时，按上面启用的渠道推送。内部备注不会推送。
      </p>
    </div>
  );
}
