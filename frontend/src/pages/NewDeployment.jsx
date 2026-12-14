import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { DeploymentDetailModal } from '../components/DeploymentDetailModal';
import { StatusBadge } from '../components/StatusBadge';

const DEPLOYMENT_TYPES = [
  {
    id: 'public',
    title: 'Public Cloud',
    description: 'Deploy to a public cloud provider (EC2 container or serverless Lambda).',
  },
  {
    id: 'private',
    title: 'Private Cloud',
    description: 'Deploy inside your local private network on selected hypervisor VM(s).',
  },
  {
    id: 'hybrid',
    title: 'Hybrid (Public + Private)',
    description: 'Build one deterministic Docker image and deploy to both Public AWS EC2 and Private VM.',
  },
];

const FALLBACK_PROVIDERS = [
  { id: 'aws', name: 'Amazon Web Services (AWS)', implemented: true, status: 'unconfigured', services: [] },
  { id: 'azure', name: 'Microsoft Azure', implemented: false, status: 'not_configured', services: [] },
  { id: 'gcp', name: 'Google Cloud (GCP)', implemented: false, status: 'not_configured', services: [] },
  { id: 'oracle', name: 'Oracle Cloud (OCI)', implemented: false, status: 'not_configured', services: [] },
];

const FALLBACK_HYPERVISORS = [
  { id: 'virtualbox', name: 'Oracle VirtualBox (Ubuntu VM)', implemented: true, status: 'unconfigured' },
  { id: 'vmware', name: 'VMware Workstation / ESXi', implemented: false, status: 'not_configured' },
  { id: 'kvm', name: 'Linux KVM / libvirt', implemented: false, status: 'not_configured' },
  { id: 'hyperv', name: 'Microsoft Hyper-V', implemented: false, status: 'not_configured' },
];

export function NewDeployment({ onNavigate }) {
  const [projectName, setProjectName] = useState('bridgeops-sample-app');
  const [repositoryUrl, setRepositoryUrl] = useState('https://github.com/lavyatriwadi/cloud.git');
  const [branch, setBranch] = useState('main');

  const [deploymentType, setDeploymentType] = useState('public');
  const [selectedProvider, setSelectedProvider] = useState('aws');
  const [awsCompute, setAwsCompute] = useState('aws_ec2');
  const [selectedHypervisors, setSelectedHypervisors] = useState(['virtualbox']);

  const [catalog, setCatalog] = useState({
    providers: FALLBACK_PROVIDERS,
    hypervisors: FALLBACK_HYPERVISORS,
  });
  const [targets, setTargets] = useState([]);
  const [config, setConfig] = useState(null);
  const [rules, setRules] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdDeployment, setCreatedDeployment] = useState(null);

  useEffect(() => {
    Promise.all([
      apiClient.getCatalog(),
      apiClient.getTargets(),
      apiClient.getConfig(),
      apiClient.listSecurityRules(),
    ])
      .then(([cat, tgs, cfg, ruleList]) => {
        if (cat?.providers && cat?.hypervisors) setCatalog(cat);
        setTargets(tgs || []);
        setConfig(cfg);
        setRules(ruleList || []);
      })
      .catch(() => {});
  }, []);

  const needsCloudProvider = deploymentType === 'public' || deploymentType === 'hybrid';
  const needsHypervisor = deploymentType === 'private' || deploymentType === 'hybrid';

  const resolvedPair = (() => {
    if (deploymentType === 'public') {
      return awsCompute === 'aws_lambda'
        ? { mode: 'lambda', target: 'aws_lambda' }
        : { mode: 'public', target: 'aws_ec2' };
    }
    if (deploymentType === 'private') {
      return { mode: 'private', target: 'virtualbox' };
    }
    return { mode: 'hybrid', target: 'both' };
  })();

  const awsProvider = catalog.providers.find((p) => p.id === 'aws') || FALLBACK_PROVIDERS[0];
  const awsServices =
    awsProvider.services && awsProvider.services.length > 0
      ? awsProvider.services
      : [
          { target_id: 'aws_ec2', name: 'AWS EC2 (Docker over SSH)', status: 'unconfigured' },
          { target_id: 'aws_lambda', name: 'AWS Lambda (Serverless ZIP)', status: 'unconfigured' },
        ];

  const relevantTargetIds =
    resolvedPair.target === 'both' ? ['aws_ec2', 'virtualbox'] : [resolvedPair.target];

  const relevantTargets = targets.filter((t) => relevantTargetIds.includes(t.target_id));
  const relevantRules = rules.filter((r) => relevantTargetIds.includes(r.target));
  const appliedRuleCount = relevantRules.filter((r) => r.apply_status === 'applied').length;

  function toggleHypervisor(hv) {
    if (!hv.implemented) return;
    setSelectedHypervisors((prev) =>
      prev.includes(hv.id) ? prev.filter((id) => id !== hv.id) : [...prev, hv.id]
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    if (!projectName.trim() || !repositoryUrl.trim() || !branch.trim()) {
      setError('Project name, Git repository URL, and branch are all required.');
      return;
    }
    if (needsHypervisor && selectedHypervisors.length === 0) {
      setError('Select at least one configured hypervisor for Private or Hybrid deployment.');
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
        deployment_mode: resolvedPair.mode,
        target: resolvedPair.target,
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
            Choose deployment type, cloud provider, compute/hypervisor target, security policy, and deploy via Jenkins CI/CD.
          </p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <section className="wizard-section">
          <h3 className="wizard-step-title">1. Choose Deployment Type</h3>
          <div className="mode-grid">
            {DEPLOYMENT_TYPES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`mode-card ${deploymentType === item.id ? 'selected' : ''}`}
                onClick={() => {
                  setDeploymentType(item.id);
                  if (item.id === 'hybrid') setAwsCompute('aws_ec2');
                }}
              >
                <div style={{ marginBottom: '0.35rem' }}>
                  <strong>{item.title}</strong>
                </div>
                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  {item.description}
                </div>
              </button>
            ))}
          </div>
        </section>

        {needsCloudProvider && (
          <section className="wizard-section">
            <h3 className="wizard-step-title">2. Choose Cloud Provider</h3>
            <div className="mode-grid">
              {catalog.providers.map((provider) => {
                const disabled = !provider.implemented;
                return (
                  <button
                    key={provider.id}
                    type="button"
                    disabled={disabled}
                    className={`mode-card ${selectedProvider === provider.id ? 'selected' : ''}`}
                    onClick={() => setSelectedProvider(provider.id)}
                  >
                    <div className="actions-row" style={{ justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                      <strong>{provider.name}</strong>
                      <StatusBadge value={provider.status} />
                    </div>
                    <div className="muted" style={{ fontSize: '0.82rem' }}>
                      {disabled
                        ? 'Extensible adapter slot (credentials/provider not configured).'
                        : provider.message}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="wizard-section">
          <h3 className="wizard-step-title">3. Choose Infrastructure &amp; Hypervisor(s)</h3>

          {needsCloudProvider && (
            <div>
              <div className="muted" style={{ marginBottom: '0.45rem' }}>
                AWS Compute Service {deploymentType === 'hybrid' ? '(Hybrid requires Docker-compatible AWS EC2)' : ''}
              </div>
              <div className="mode-grid">
                {awsServices.map((svc) => {
                  const isDisabled = deploymentType === 'hybrid' && svc.target_id === 'aws_lambda';
                  const isSelected = awsCompute === svc.target_id;
                  return (
                    <button
                      key={svc.target_id}
                      type="button"
                      disabled={isDisabled}
                      className={`mode-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => setAwsCompute(svc.target_id)}
                    >
                      <div className="actions-row" style={{ justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <strong>{svc.name}</strong>
                        <StatusBadge value={svc.status} />
                      </div>
                      <div className="mono muted">
                        {svc.target_id === 'aws_ec2' ? 'Docker container over SSH' : 'Serverless ZIP function'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {needsHypervisor && (
            <div>
              <div className="muted" style={{ marginBottom: '0.45rem' }}>
                Private Hypervisors (multi-hypervisor selection supported by adapter interface)
              </div>
              <div className="mode-grid">
                {catalog.hypervisors.map((hv) => {
                  const checked = selectedHypervisors.includes(hv.id);
                  return (
                    <button
                      key={hv.id}
                      type="button"
                      disabled={!hv.implemented}
                      className={`mode-card ${checked ? 'selected' : ''}`}
                      onClick={() => toggleHypervisor(hv)}
                    >
                      <div className="actions-row" style={{ justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <span className="actions-row">
                          <input
                            type="checkbox"
                            readOnly
                            checked={checked}
                            disabled={!hv.implemented}
                          />
                          <strong>{hv.name}</strong>
                        </span>
                        <StatusBadge value={hv.status} />
                      </div>
                      <div className="muted" style={{ fontSize: '0.82rem' }}>
                        {hv.implemented
                          ? hv.message
                          : 'Multi-hypervisor adapter slot — not installed on host.'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mono muted">
            Resolved Jenkins dispatch: mode={resolvedPair.mode} → target={resolvedPair.target}
          </div>
        </section>

        <section className="wizard-section">
          <h3 className="wizard-step-title">4. Application Repository</h3>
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
              placeholder="https://github.com/lavyatriwadi/cloud.git"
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
        </section>

        <section className="wizard-section">
          <div className="actions-row" style={{ justifyContent: 'space-between' }}>
            <h3 className="wizard-step-title">5. Security Rules &amp; Pipeline Pre-Flight Check</h3>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('security')}>
              Configure Firewall Rules
            </button>
          </div>

          {resolvedPair.target === 'aws_lambda' ? (
            <div className="muted">
              Serverless AWS Lambda uses IAM execution roles and does not expose public host firewall ports by default.
            </div>
          ) : (
            <div className="muted">
              Saved rules for selected target(s): <strong>{relevantRules.length}</strong> ({appliedRuleCount} applied to live infrastructure; TCP 22 from 0.0.0.0/0 blocked by policy).
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <div className="actions-row">
              <span className="muted">Jenkins CI/CD:</span>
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
        </section>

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
