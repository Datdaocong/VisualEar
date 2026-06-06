import { NavLink } from 'react-router-dom';

function Icon({ name }) {
  const icons = {
    dashboard: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
    alert: <svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
    label: <svg viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>,
    audio: <svg viewBox="0 0 24 24"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>,
  };
  return icons[name] || null;
}

export default function Sidebar({ mqttConnected }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-logo">
          <Icon name="audio" />
        </div>
        <div>
          <div className="sidebar-brand-text">VisualEar</div>
          <div className="sidebar-brand-sub">Audio AI Platform</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        <NavLink to="/" end className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <Icon name="dashboard" />
          Overview
        </NavLink>
        <NavLink to="/alerts" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <Icon name="alert" />
          Alerts
        </NavLink>
        <NavLink to="/labels" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <Icon name="label" />
          Training Data
        </NavLink>
      </nav>

      <div className="sidebar-footer">
        <div className="conn-status">
          <span className={`conn-dot ${mqttConnected ? 'on' : 'off'}`}></span>
          {mqttConnected ? 'Realtime connected' : 'Disconnected'}
        </div>
      </div>
    </aside>
  );
}
