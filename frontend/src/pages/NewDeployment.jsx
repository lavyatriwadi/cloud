import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { DeploymentDetailModal } from '../components/DeploymentDetailModal';
import { StatusBadge } from '../components/StatusBadge';

const DEPLOYMENT_OPTIONS = [
  {
    mode: 'public',
    target: 'aws_ec2',
    title: 'Public Cloud — AWS EC2',
    description: 'Builds the Docker image in Jenkins and deploys over SSH to the configured AWS EC2 Linux instance.',
  },
  {
    mode: 'private',
    target: 'virtualbox',
    title: 'Private Cloud — VirtualBox VM',
    description: 'Deploys the Docker container into the local VirtualBox Ubuntu Server guest over SSH.',
  },
  {
    mode: 'hybrid',
    target: 'both',
    title: 'Hybrid — AWS EC2 + VirtualBox',
    description: 'Builds one deterministic Docker image tag and deploys it to both EC2 and the VirtualBox VM.',
  },
  {
    mode: 'lambda',
    target: 'aws_lambda',
    title: 'Serverless — AWS Lambda',
    description: 'Packages sample-lambda as a ZIP archive and updates the configured AWS Lambda function.',
  },
];

export function NewDeployment({ onNavigate }) {
  const [projectName, setProjectName] = useState('bridgeops-sample-app');
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [selectedMode, setSelectedMode] = useState('public');
  const [targets, setTargets] = useState([]);
  const [config, setConfig] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdDeployment, setCreatedDeployment] = useState(null);

  useEffect(() => {
    Promise.all([apiClient.getTargets(), apiClient.getConfig()])
      .then(([tgs, cfg]) => {
        setTargets(tgs || []);
        setConfig(cfg);
      })
      .catch(() => {});
  }, []);

  const selectedOption = DEPLOYMENT_OPTIONS.find((opt) => opt.mode === selectedMode) || DEPLOYMENT_OPTIONS[0];

  const relevantTargets = targets.filter((t) => {
    if (selectedOption.target === 'both') {
      return t.target_id === 'aws_ec2' || t.target_id === 'virtualbox';
    }
    return t.target_id === selectedOption.target;
  });

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    if (!projectName.trim() || !repositoryUrl.trim() || !branch.trim()) {
      setError('Project name, Git repository URL, and branch are all required.');
      return;
    }

    setSubmitting(true);
    setError('');

    let created = null;
    try {
      created = await apiClient.createDeployment({
        project_name: projectName.trim(),
        repository_url: repositoryUrl.trim(),
        branch: branch.trim(),
        deployment_mode: selectedOption.mode,
        target: selectedOption.target,
      });

      const triggered = await apiClient.triggerDeployment(created.id);
      setCreatedDeployment(triggered.deployment);
    } catch (err) {
      if (created) {
        setError(
          `Deployment record ${created.id} was saved, but Jenkins trigger did not start: ${err.message}`
        );
        setCreatedDeployment(created);
      } else {
        setError(err.message || 'Deployment validation failed.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <form className="card" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        <div>
          <h2 style={{ marginBottom: '0.25rem' }}>Configure New Deployment</h2>
          <p className="muted" style={{ margin: 0 }}>
            FastAPI validates parameters and stores a deployment record before triggering the Jenkins pipeline.
          </p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="projectName">Project Name</label>
            <input
              id="projectName"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="bridgeops-sample-app"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="branch">Git Branch</label>
            <input
              id="branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              placeholder="main"
              required
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="repoUrl">Git Repository URL</label>
          <input
            id="repoUrl"
            value={repositoryUrl}
            onChange={(e) => setRepositoryUrl(e.target.value)}
            placeholder="https://github.com/your-org/bridgeops.git"
            required
          />
          <span className="muted">
            Allowed prefixes:{' '}
            <span className="mono">
              {config?.policy?.allowed_repo_prefixes?.length
                ? config.policy.allowed_repo_prefixes.join(', ')
                : 'Any valid https:// or git@ remote (localhost & file:// blocked)'}
            </span>
          </span>
        </div>

        <div className="field">
          <label>Deployment Mode & Target</label>
          <div className="mode-grid">
            {DEPLOYMENT_OPTIONS.map((opt) => (
              <button
                key={opt.mode}
                type="button"
                className={`mode-card ${selectedMode === opt.mode ? 'selected' : ''}`}
                onClick={() => setSelectedMode(opt.mode)}
              >
                <div className="actions-row" style={{ justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <strong>{opt.title}</strong>
                </div>
                <div className="mono muted" style={{ marginBottom: '0.4rem' }}>
                  mode={opt.mode} → target={opt.target}
                </div>
                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  {opt.description}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="card" style={{ background: '#0f172a' }}>
          <h3 style={{ marginBottom: '0.5rem' }}>Target & Security Pre-Check</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div className="actions-row">
              <span className="muted">Jenkins controller:</span>
              <StatusBadge value={config?.jenkins?.health?.status || (config?.jenkins?.configured ? 'unavailable' : 'unconfigured')} />
              <span className="muted">{config?.jenkins?.health?.message}</span>
            </div>
            {relevantTargets.map((t) => (
              <div key={t.target_id} className="actions-row">
                <span className="muted">{t.display_name}:</span>
                <StatusBadge value={t.status} />
                <span className="muted">{t.message}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="actions-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={() => onNavigate('deployments')}>
            View History
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creating & Triggering...' : 'Deploy via Jenkins'}
          </button>
        </div>
      </form>

      {createdDeployment && (
        <DeploymentDetailModal
          deploymentId={createdDeployment.id}
          initialData={createdDeployment}
          onClose={() => setCreatedDeployment(null)}
        />
      )}
    </div>
  );
}
