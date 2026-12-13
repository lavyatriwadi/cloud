import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { DeploymentDetailModal } from '../components/DeploymentDetailModal';
import { StatusBadge } from '../components/StatusBadge';

export function Overview({ onNavigate }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [config, setConfig] = useState(null);
  const [targets, setTargets] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  async function loadOverview() {
    setLoading(true);
    setError('');
    try {
      const [cfg, tgs, deps] = await Promise.all([
        apiClient.getConfig(),
        apiClient.getTargets(),
        apiClient.listDeployments(10, 0),
      ]);
      setConfig(cfg);
      setTargets(tgs || []);
      setDeployments(deps?.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  const counts = deployments.reduce(
    (acc, item) => {
      acc.total += 1;
      if (item.status === 'success') acc.success += 1;
      else if (item.status === 'queued' || item.status === 'running') acc.active += 1;
      else if (item.status === 'failed' || item.status === 'partially_failed') acc.failed += 1;
      return acc;
    },
    { total: 0, success: 0, active: 0, failed: 0 }
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid-cards">
        <div className="card">
          <div className="muted">Recent Deployments</div>
          <div className="stat-value">{loading ? '—' : counts.total}</div>
          <div className="muted">Persisted in SQLite</div>
        </div>
        <div className="card">
          <div className="muted">Succeeded</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>
            {loading ? '—' : counts.success}
          </div>
          <div className="muted">Verified by health checks</div>
        </div>
        <div className="card">
          <div className="muted">Active Pipelines</div>
          <div className="stat-value" style={{ color: 'var(--primary)' }}>
            {loading ? '—' : counts.active}
          </div>
          <div className="muted">Queued or running in Jenkins</div>
        </div>
        <div className="card">
          <div className="muted">Failed / Partial</div>
          <div className="stat-value" style={{ color: 'var(--danger)' }}>
            {loading ? '—' : counts.failed}
          </div>
          <div className="muted">Require review or retry</div>
        </div>
      </div>

      <section className="card">
        <div className="modal-header" style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ margin: 0 }}>Infrastructure Readiness</h2>
          <div className="actions-row">
            <button type="button" className="btn btn-sm" onClick={loadOverview} disabled={loading}>
              Refresh
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('new-deployment')}>
              New Deployment
            </button>
          </div>
        </div>

        <div className="grid-cards">
          <div className="card" style={{ background: '#0f172a' }}>
            <div className="actions-row" style={{ justifyContent: 'space-between' }}>
              <strong>Jenkins CI/CD</strong>
              <StatusBadge value={config?.jenkins?.health?.status || (config?.jenkins?.configured ? 'unavailable' : 'unconfigured')} />
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>
              {config?.jenkins?.health?.message || 'Checking Jenkins readiness...'}
            </p>
          </div>

          {targets.map((target) => (
            <div key={target.target_id} className="card" style={{ background: '#0f172a' }}>
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <strong>{target.display_name}</strong>
                <StatusBadge value={target.status} />
              </div>
              <p className="muted" style={{ marginBottom: 0 }}>{target.message}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="modal-header" style={{ marginBottom: '0.75rem' }}>
          <h2 style={{ margin: 0 }}>Recent Deployments</h2>
          <button type="button" className="btn btn-sm" onClick={() => onNavigate('deployments')}>
            View All
          </button>
        </div>

        {loading ? (
          <p className="muted">Loading recent deployments...</p>
        ) : deployments.length === 0 ? (
          <div className="alert alert-info">
            No deployments recorded yet. Create one from <strong>New Deployment</strong> to trigger Jenkins.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Mode / Target</th>
                  <th>Status</th>
                  <th>Image Tag</th>
                  <th>Created</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {deployments.slice(0, 6).map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div><strong>{item.project_name}</strong></div>
                      <div className="mono muted">{item.branch}</div>
                    </td>
                    <td>
                      <span className="badge badge-muted">{item.deployment_mode}</span>{' '}
                      <span className="mono muted">{item.target}</span>
                    </td>
                    <td><StatusBadge value={item.status} /></td>
                    <td className="mono">{item.image_tag}</td>
                    <td className="mono muted">{new Date(item.created_at).toLocaleString()}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setSelectedId(item.id)}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedId && (
        <DeploymentDetailModal
          deploymentId={selectedId}
          initialData={deployments.find((d) => d.id === selectedId) || null}
          onClose={() => setSelectedId(null)}
          onUpdated={(updated) => {
            setDeployments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
          }}
        />
      )}
    </div>
  );
}
