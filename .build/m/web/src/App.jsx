import React, { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, AuthProvider } from './auth.jsx';
import { ROLE } from './utils.js';
import Login from './pages/Login.jsx';
import Setup from './pages/Setup.jsx';
import Tickets from './pages/Tickets.jsx';
import TicketDetail from './pages/TicketDetail.jsx';
import NewTicket from './pages/NewTicket.jsx';
import Settings from './pages/Settings.jsx';

function Splash() {
  return (
    <div className="login">
      <div className="login-card" style={{ textAlign: 'center' }}>
        <p className="eyebrow" style={{ marginBottom: 10 }}>WORKGO / TICKET OS</p>
        <div className="dot-num" style={{ fontSize: 44 }}>00</div>
        <p className="hint-text" style={{ marginTop: 10 }}>正在连接工单系统…</p>
      </div>
    </div>
  );
}

function Shell() {
  const { user, stats, logout, loading, reload, initialized } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (user) reload();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // 切换页面后自动收起移动端折叠导航
  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  if (loading) return <Splash />;
  if (!initialized) return <Navigate to="/setup" replace />;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className={`app${navOpen ? ' nav-open' : ''}`}>
      <aside className="rail">
        <div className="brand">
          <span className="brand-text">
            <b>WORKGO</b>
            <i>ticket system</i>
          </span>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={navOpen}
            aria-label={navOpen ? '收起导航' : '展开导航'}
            onClick={() => setNavOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>

        <div className="nav-panel">
          <nav className="nav">
            <NavLink to="/tickets" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              
              <span>工单队列</span>
              {stats ? <em>{String(stats.pending).padStart(2, '0')}</em> : null}
            </NavLink>
            <NavLink to="/settings/profile" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              
              <span>设置</span>
            </NavLink>
          </nav>

          <div className="rail-foot">
            <div className="whoami">
              <span>
                <b>{user.display_name}</b>
                <i>{ROLE[user.role] || user.role} · @{user.username}</i>
              </span>
            </div>
            <button
              className="btn ghost small"
              onClick={() => { logout().then(() => navigate('/login')); }}
            >
              退出登录
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}

function AdminOnly({ children }) {
  const { user } = useAuth();
  if (user?.role !== 'admin') return <Navigate to="/tickets" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/setup" element={<Setup />} />
        <Route path="/login" element={<Login />} />
        <Route element={<Shell />}>
          <Route path="/" element={<Navigate to="/tickets" replace />} />
          <Route path="/tickets" element={<Tickets />} />
          <Route path="/tickets/new" element={<NewTicket />} />
          <Route path="/tickets/:id" element={<TicketDetail />} />
          <Route path="/settings" element={<Navigate to="/settings/profile" replace />} />
          <Route path="/settings/profile" element={<Settings tab="profile" />} />
          <Route path="/settings/system" element={<AdminOnly><Settings tab="system" /></AdminOnly>} />
          <Route path="*" element={<Navigate to="/tickets" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
