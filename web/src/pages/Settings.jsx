import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import ProfileSettings from './settings/Profile.jsx';
import SystemSettings from './settings/System.jsx';

export default function Settings({ tab = 'profile' }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const navigate = useNavigate();
  const system = tab === 'system';

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">SETTINGS / 06</p>
          <div className="title">
            <h1>{system ? '系统设置' : '用户设置'}</h1>
          </div>
        </div>
        <div className="page-actions">
          <span className="hint-text">{system ? '仅管理员可见 · 账号与服务器配置' : '个人资料、密码与通知渠道'}</span>
        </div>
      </header>

      <div className="seg" style={{ marginBottom: 20 }}>
        <button className={system ? '' : 'on'} onClick={() => navigate('/settings/profile')}>
          用户设置
        </button>
        {isAdmin ? (
          <button className={system ? 'on' : ''} onClick={() => navigate('/settings/system')}>
            系统设置
          </button>
        ) : null}
      </div>

      {system ? <SystemSettings /> : <ProfileSettings />}
    </>
  );
}
