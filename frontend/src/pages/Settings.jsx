import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';

export function Settings() {
  const [config, setConfig] = useState(null);
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadSettings() {
    setLoading(true);
    setError('');
    try {
      const [cfg, tgs] = await Promise.all([apiClient.getConfig(), apiClient.getTargets()]);
      setConfig(cfg);
      setTargets(tgs || []);
    } catch (err) {
      setError(err.message || 'Failed to load configuration status.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSettings();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="modal-header" style={{ marginBottom: '0.75rem' }}>
          <div>
            <h2 style={{ marginBottom: '0.2rem' }}>Integration & Configuration Status</h2>
            <p className="muted" style={{ margin: 0 }}>
              Non-secret readiness indicators only. Credentials and private keys remain strictly in backend environment variables and Jenkins Credentials.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={loadSettings} disabled={loading}>
            Re-check
          </button>
        </div>

        {loading ? (
          <p className="muted">Checking integrations...</p>
        ) : (
          <div className="grid-cards">
            <div className="card" style={{ background: '#0f172a' }}>
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <strong>Jenkins Controller</strong>
                <StatusBadge value={config?.jenkins?.health?.status || 'unconfigured'} />
              </div>
              <p className="muted">{config?.jenkins?.health?.message}</p>
              <div className="mono muted">
                URL: {config?.jenkins?.url || 'not set'}
                <br />
                Job: {config?.jenkins?.job || 'not set'}
                <br />
                Callback Token: {config?.jenkins?.callback_token_configured ? 'configured' : 'missing'}
              </div>
            </div>

            <div className="card" style={{ background: '#0f172a' }}>
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <strong>AWS Configuration</strong>
                <StatusBadge
                  value={
                    config?.aws?.ec2_configured || config?.aws?.lambda_configured
                      ? 'connected'
                      : 'unconfigured'
                  }
                />
              </div>
              <div className="mono muted" style={{ marginTop: '0.5rem' }}>
                Region: {config?.aws?.region || 'not set'}
                <br />
                EC2 Instance: {config?.aws?.ec2_instance_id || 'not set'}
                <br />
                Security Group: {config?.aws?.security_group_id || 'not set'}
                <br />
                Lambda Function: {config?.aws?.lambda_function_name || 'not set'}
                <br />
                Env Key Pair: {config?.aws?.explicit_env_credentials_present ? 'present (redacted)' : 'not set (using IAM role/profile)'}
              </div>
            </div>

            <div className="card" style={{ background: '#0f172a' }}>
              <div className="actions-row" style={{ justifyContent: 'space-between' }}>
                <strong>VirtualBox Private Host</strong>
                <StatusBadge value={config?.virtualbox?.configured ? 'connected' : 'unconfigured'} />
              </div>
              <div className="mono muted" style={{ marginTop: '0.5rem' }}>
                VM Name: {config?.virtualbox?.vm_name || 'not set'}
                <br />
                Auto Start: {String(Boolean(config?.virtualbox?.auto_start))}
                <br />
                Guest Host: {config?.virtualbox?.private_host_configured ? 'configured' : 'not set'}
                <br />
                SSH Key Path: {config?.virtualbox?.ssh_key_configured ? 'configured (redacted)' : 'not set'}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Live Target Probe Results</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Target</th>
                <th>Mode</th>
                <th>Status</th>
                <th>Diagnostics</th>
              </tr>
            </thead>
            <tbody>
              {targets.map((target) => (
                <tr key={target.target_id}>
                  <td><strong>{target.display_name}</strong></td>
                  <td className="mono">{target.mode}</td>
                  <td><StatusBadge value={target.status} /></td>
                  <td>
                    <div>{target.message}</div>
                    {Object.keys(target.details || {}).length > 0 && (
                      <div className="code-block" style={{ marginTop: '0.45rem' }}>
                        {JSON.stringify(target.details, null, 2)}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
