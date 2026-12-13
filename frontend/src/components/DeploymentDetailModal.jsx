import { useEffect, useRef, useState } from 'react';
import { apiClient, isSafeHttpUrl } from '../api/client';
import { StatusBadge } from './StatusBadge';

const POLLABLE_STATES = new Set(['queued', 'running']);

export function DeploymentDetailModal({ deploymentId, initialData = null, onClose, onUpdated }) {
  const [deployment, setDeployment] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const [pollNonce, setPollNonce] = useState(0);
  const onUpdatedRef = useRef(onUpdated);

  useEffect(() => {
    onUpdatedRef.current = onUpdated;
  }, [onUpdated]);

  useEffect(() => {
    if (!deploymentId) return undefined;
    let active = true;
    let timerId = null;

    async function fetchDetail() {
      try {
        const fresh = await apiClient.getDeployment(deploymentId);
        if (!active) return;
        setDeployment(fresh);
        setError('');
        setLoading(false);
        if (onUpdatedRef.current) onUpdatedRef.current(fresh);

        if (POLLABLE_STATES.has(fresh.status)) {
          timerId = window.setTimeout(fetchDetail, 4000);
        }
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Failed to load deployment details.');
        setLoading(false);
      }
    }

    fetchDetail();
    return () => {
      active = false;
      if (timerId) window.clearTimeout(timerId);
    };
  }, [deploymentId, pollNonce]);

  if (!deploymentId) return null;

  async function handleRetry() {
    setRetrying(true);
    setError('');
    try {
      const resp = await apiClient.triggerDeployment(deploymentId, { retry: true });
      setDeployment(resp.deployment);
      if (onUpdatedRef.current) onUpdatedRef.current(resp.deployment);
      setPollNonce((n) => n + 1);
    } catch (err) {
      setError(err.message || 'Retry trigger failed.');
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal">
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0 }}>{deployment?.project_name || 'Deployment Details'}</h2>
            <div className="mono muted">{deploymentId}</div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        {loading && <p className="muted">Loading deployment status...</p>}
        {error && <div className="alert alert-error">{error}</div>}

        {deployment && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="actions-row">
              <StatusBadge value={deployment.status} />
              <span className="badge badge-muted">{deployment.deployment_mode}</span>
              <span className="badge badge-muted">{deployment.target}</span>
              {POLLABLE_STATES.has(deployment.status) && (
                <span className="muted">Polling Jenkins status every 4s...</span>
              )}
            </div>

            <div className="form-grid">
              <div>
                <div className="muted">Repository</div>
                <div className="mono">{deployment.repository_url}</div>
              </div>
              <div>
                <div className="muted">Branch</div>
                <div className="mono">{deployment.branch}</div>
              </div>
              <div>
                <div className="muted">Image / Release Tag</div>
                <div className="mono">{deployment.image_tag}</div>
              </div>
              <div>
                <div className="muted">Jenkins Queue / Build</div>
                <div className="mono">
                  queue={deployment.jenkins_queue_id || '—'} / build=#{deployment.jenkins_build_number || '—'}
                </div>
              </div>
              <div>
                <div className="muted">Created At</div>
                <div className="mono">{new Date(deployment.created_at).toLocaleString()}</div>
              </div>
              <div>
                <div className="muted">Completed At</div>
                <div className="mono">
                  {deployment.completed_at ? new Date(deployment.completed_at).toLocaleString() : '—'}
                </div>
              </div>
            </div>

            {isSafeHttpUrl(deployment.jenkins_build_url) && (
              <div>
                <a
                  href={deployment.jenkins_build_url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="btn btn-sm"
                >
                  Open Jenkins Build Page
                </a>
              </div>
            )}

            {deployment.error_message && (
              <div className="alert alert-error">
                <strong>Error:</strong> {deployment.error_message}
              </div>
            )}

            {deployment.target_result && (
              <div>
                <h3>Target Execution Results</h3>
                <div className="code-block">{JSON.stringify(deployment.target_result, null, 2)}</div>
              </div>
            )}

            {deployment.log_excerpt && (
              <div>
                <h3>Sanitized Log Excerpt</h3>
                <div className="code-block">{deployment.log_excerpt}</div>
              </div>
            )}

            {deployment.status === 'failed' && (
              <div className="actions-row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={retrying}
                  onClick={handleRetry}
                >
                  {retrying ? 'Retrying...' : 'Retry Jenkins Trigger'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
