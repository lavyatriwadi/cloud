import { useEffect, useState } from 'react';
import { apiClient, isSafeHttpUrl } from '../api/client';
import { DeploymentDetailModal } from '../components/DeploymentDetailModal';
import { StatusBadge } from '../components/StatusBadge';

export function Deployments({ onNavigate }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);

  async function loadDeployments() {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.listDeployments(100, 0);
      setItems(res?.items || []);
    } catch (err) {
      setError(err.message || 'Failed to load deployments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDeployments();
  }, []);

  const filtered =
    statusFilter === 'all' ? items : items.filter((item) => item.status === statusFilter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="modal-header" style={{ marginBottom: '1rem' }}>
          <div className="actions-row">
            <label htmlFor="statusFilter" className="muted">Filter:</label>
            <select
              id="statusFilter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                background: '#0f172a',
                color: 'var(--text)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '0.4rem 0.65rem',
              }}
            >
              <option value="all">All Statuses</option>
              <option value="queued">Queued</option>
              <option value="running">Running</option>
              <option value="success">Success</option>
              <option value="partially_failed">Partially Failed</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div className="actions-row">
            <button type="button" className="btn btn-sm" onClick={loadDeployments} disabled={loading}>
              Refresh
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('new-deployment')}>
              New Deployment
            </button>
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading deployment history...</p>
        ) : filtered.length === 0 ? (
          <div className="alert alert-info">No deployments match the selected filter.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project / Repo</th>
                  <th>Mode</th>
                  <th>Target</th>
                  <th>Status</th>
                  <th>Image Tag</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div><strong>{item.project_name}</strong></div>
                      <div className="mono muted">{item.repository_url} ({item.branch})</div>
                      {item.error_message && (
                        <div style={{ color: '#fca5a5', fontSize: '0.8rem', marginTop: '0.2rem' }}>
                          {item.error_message}
                        </div>
                      )}
                    </td>
                    <td><span className="badge badge-muted">{item.deployment_mode}</span></td>
                    <td className="mono">{item.target}</td>
                    <td><StatusBadge value={item.status} /></td>
                    <td className="mono">{item.image_tag}</td>
                    <td className="mono muted">{new Date(item.created_at).toLocaleString()}</td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setSelectedId(item.id)}
                        >
                          Details
                        </button>
                        {isSafeHttpUrl(item.jenkins_build_url) && (
                          <a
                            href={item.jenkins_build_url}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="btn btn-sm"
                          >
                            Jenkins
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedId && (
        <DeploymentDetailModal
          deploymentId={selectedId}
          initialData={items.find((d) => d.id === selectedId) || null}
          onClose={() => setSelectedId(null)}
          onUpdated={(updated) => {
            setItems((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
          }}
        />
      )}
    </div>
  );
}
