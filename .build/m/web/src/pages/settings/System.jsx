import React, { useEffect, useState } from 'react';
import { api } from '../../api.js';
import UserManager from '../../components/UserManager.jsx';

function Toggle({ checked, onChange, label }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function uptime(seconds) {
  const s = Number(seconds || 0);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} 天 ${h} 小时`;
  if (h) return `${h} 小时 ${m} 分`;
  return `${m} 分钟`;
}

const EMPTY_SMTP = {
  enabled: false,
  host: '',
  port: '587',
  secure: 'starttls',
  user: '',
  from: '',
  from_name: 'WorkGo 工单',
  has_password: false,
};

export default function SystemSettings() {
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState(null);
  const [smtp, setSmtp] = useState(EMPTY_SMTP);
  const [smtpPassword, setSmtpPassword] = useState('');
  const [clearPassword, setClearPassword] = useState(false);
  const [saveMsg, setSaveMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testMsg, setTestMsg] = useState(null);
  const [testBusy, setTestBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [users, setUsers] = useState([]);
  const [defaultAssignee, setDefaultAssignee] = useState('');
  const [routeMsg, setRouteMsg] = useState(null);
  const [routeBusy, setRouteBusy] = useState(false);

  async function loadSystem() {
    try {
      const d = await api.system();
      setSmtp({ ...EMPTY_SMTP, ...d.smtp });
      setInfo(d.info);
      setUsers(d.users || []);
      setDefaultAssignee(d.routing && d.routing.default_assignee_id ? String(d.routing.default_assignee_id) : '');
    } catch (e) {
      setSaveMsg({ type: 'err', text: e.message || '加载失败' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadSystem(); }, []);

  const setS = (k) => (e) => setSmtp((s) => ({ ...s, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setSaveMsg(null);
    try {
      const d = await api.updateSystem({
        smtp: {
          enabled: smtp.enabled,
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          user: smtp.user,
          from: smtp.from,
          from_name: smtp.from_name,
          password: smtpPassword || undefined,
          clear_password: clearPassword,
        },
      });
      setSmtp({ ...EMPTY_SMTP, ...d.smtp });
      setSmtpPassword('');
      setClearPassword(false);
      setSaveMsg({ type: 'ok', text: 'SMTP 配置已保存' });
      setReloadKey((k) => k + 1);
    } catch (e2) {
      setSaveMsg({ type: 'err', text: e2.message || '保存失败' });
    } finally {
      setBusy(false);
    }
  }

  async function sendTest(e) {
    e.preventDefault();
    setTestBusy(true);
    setTestMsg(null);
    try {
      const d = await api.testEmail(testTo.trim());
      setTestMsg({ type: 'ok', text: `测试邮件已发送到 ${d.to}，请查收` });
    } catch (e2) {
      setTestMsg({ type: 'err', text: e2.message || '发送失败' });
    } finally {
      setTestBusy(false);
    }
  }

  async function saveRouting() {
    setRouteBusy(true);
    setRouteMsg(null);
    try {
      const d = await api.updateSystem({
        default_assignee_id: defaultAssignee === '' ? null : Number(defaultAssignee),
      });
      setDefaultAssignee(d.routing && d.routing.default_assignee_id ? String(d.routing.default_assignee_id) : '');
      setRouteMsg({ type: 'ok', text: '默认处理人已保存，新工单会自动指派并推送' });
    } catch (e2) {
      setRouteMsg({ type: 'err', text: e2.message || '保存失败' });
    } finally {
      setRouteBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="panel" style={{ padding: 32, textAlign: 'center' }}>
        <div className="dot-glyph">··</div>
        <p className="hint-text">正在读取系统设置…</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="panel">
        <div className="panel-head">
          <span className="eyebrow">USERS</span>
          <span className="hint-text">添加 / 停用 / 删除账号</span>
        </div>
        <div style={{ padding: 16 }}>
          <UserManager key={reloadKey} compact />
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <span className="eyebrow">ROUTING</span>
          <span className="hint-text">新工单默认处理人</span>
        </div>
        <div style={{ padding: 16 }}>
          <div className="notify-head" style={{ marginBottom: 14 }}>
            <div>
              <b>提交工单后自动指派</b>
              <p className="hint-text">
                新工单会自动指派给选中的账号，并按对方的 Bark / Email 通知渠道推送「新工单」提醒；留空则不自动指派、不推送。
              </p>
            </div>
          </div>
          <div className="settings-grid">
            <label className="field">
              <span>默认处理人</span>
              <select className="select" value={defaultAssignee} onChange={(e) => setDefaultAssignee(e.target.value)}>
                <option value="">不设置（新工单不自动指派）</option>
                {users.filter((u) => Number(u.active)).map((u) => (
                  <option key={u.id} value={u.id}>{u.display_name}（@{u.username}）</option>
                ))}
              </select>
            </label>
          </div>
          {routeMsg ? (
            <p className={routeMsg.type === 'ok' ? 'ok-msg' : 'err-msg'} style={{ marginTop: 12 }}>{routeMsg.text}</p>
          ) : null}
          <div className="settings-actions">
            <button className="btn primary" type="button" onClick={saveRouting} disabled={routeBusy}>
              {routeBusy ? '保存中…' : '保存路由设置'}
            </button>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <span className="eyebrow">SMTP SERVER</span>
          <span className="hint-text">邮件通知与测试发信</span>
        </div>
        <form onSubmit={save} style={{ padding: 16 }}>
          <div className="notify-head" style={{ marginBottom: 14 }}>
            <div>
              <b>启用邮件通知</b>
              <p className="hint-text">关闭后，用户开启的 Email 渠道也不会发信。</p>
            </div>
            <Toggle checked={Boolean(smtp.enabled)} onChange={(v) => setSmtp((s) => ({ ...s, enabled: v }))} label="启用" />
          </div>

          <div className="settings-grid">
            <label className="field">
              <span>服务器地址</span>
              <input className="input" value={smtp.host} onChange={setS('host')} placeholder="smtp.example.com" autoComplete="off" />
            </label>
            <label className="field">
              <span>端口</span>
              <input className="input" value={smtp.port} onChange={setS('port')} placeholder="587" />
            </label>
            <label className="field">
              <span>加密方式</span>
              <select className="select" value={smtp.secure} onChange={setS('secure')}>
                <option value="starttls">STARTTLS（587）</option>
                <option value="ssl">SSL / TLS（465）</option>
                <option value="none">不加密（25）</option>
              </select>
            </label>
            <label className="field">
              <span>登录账号</span>
              <input className="input" value={smtp.user} onChange={setS('user')} placeholder="noreply@example.com" autoComplete="off" />
            </label>
            <label className="field">
              <span>登录密码</span>
              <input
                className="input"
                type="password"
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder={smtp.has_password ? '已保存，留空则不修改' : '未设置'}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span>发件人名称</span>
              <input className="input" value={smtp.from_name} onChange={setS('from_name')} placeholder="WorkGo 工单" />
            </label>
            <label className="field">
              <span>发件邮箱</span>
              <input className="input" type="email" value={smtp.from} onChange={setS('from')} placeholder="noreply@example.com" />
            </label>
            <div className="field">
              <span>密码操作</span>
              <label className="check" style={{ height: 38 }}>
                <input type="checkbox" checked={clearPassword} onChange={(e) => setClearPassword(e.target.checked)} />
                清除已保存的密码
              </label>
            </div>
          </div>

          {saveMsg ? (
            <p className={saveMsg.type === 'ok' ? 'ok-msg' : 'err-msg'} style={{ marginTop: 12 }}>{saveMsg.text}</p>
          ) : null}

          <div className="settings-actions">
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存 SMTP 配置'} 
            </button>
          </div>
        </form>

        <div className="notify-block" style={{ borderTop: '1px solid var(--line)', margin: 0, padding: 16 }}>
          <div className="notify-head">
            <div>
              <b>测试发信</b>
              <p className="hint-text">保存配置后发送一封测试邮件，验证 SMTP 是否可用。</p>
            </div>
          </div>
          <form className="notify-body" onSubmit={sendTest}>
            <input className="input" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="收件邮箱，留空发到当前管理员邮箱" />
            <button className="btn small" type="submit" disabled={testBusy}>
              {testBusy ? '发送中…' : '发送测试邮件'}
            </button>
          </form>
          {testMsg ? <p className={testMsg.type === 'ok' ? 'ok-msg' : 'err-msg'} style={{ marginTop: 8 }}>{testMsg.text}</p> : null}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <span className="eyebrow">SERVER INFO</span>
          <span className="hint-text">只读</span>
        </div>
        <dl className="meta-list" style={{ margin: 0 }}>
          <div className="meta-row"><dt>应用版本</dt><dd className="mono">{info?.app} {info?.version}</dd></div>
          <div className="meta-row"><dt>Node 运行时</dt><dd className="mono">{info?.node}</dd></div>
          <div className="meta-row"><dt>连续运行</dt><dd className="mono">{uptime(info?.uptimeSeconds)}</dd></div>
          <div className="meta-row"><dt>数据库</dt><dd className="mono">{info?.db?.host} / {info?.db?.name}</dd></div>
          <div className="meta-row"><dt>账号数</dt><dd className="mono">{info?.counts?.users}</dd></div>
          <div className="meta-row"><dt>工单数</dt><dd className="mono">{info?.counts?.tickets}</dd></div>
          <div className="meta-row"><dt>回复数</dt><dd className="mono">{info?.counts?.comments}</dd></div>
        </dl>
      </section>
    </div>
  );
}
