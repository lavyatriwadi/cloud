import { StatusBadge } from './StatusBadge';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview' },
  { id: 'new-deployment', label: 'New Deployment' },
  { id: 'deployments', label: 'Deployments' },
  { id: 'security', label: 'Security Rules' },
  { id: 'settings', label: 'Settings' },
];

export function Layout({ activePage, onNavigate, apiHealth, children }) {
  const currentTitle = NAV_ITEMS.find((item) => item.id === activePage)?.label || 'BridgeOps';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-title">BridgeOps</span>
          <span className="brand-subtitle">Hybrid Cloud Control Plane</span>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${activePage === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="muted" style={{ marginTop: 'auto', fontSize: '0.78rem', padding: '0 0.5rem' }}>
          Jenkins CI/CD • AWS EC2 & Lambda • VirtualBox VM
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <h1>{currentTitle}</h1>
          <div className="actions-row">
            <span className="muted">API:</span>
            <StatusBadge value={apiHealth?.status || 'unavailable'} />
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
