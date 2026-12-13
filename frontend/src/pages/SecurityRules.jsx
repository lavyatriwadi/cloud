import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';

const INITIAL_FORM = {
  target: 'aws_ec2',
  name: '',
  protocol: 'tcp',
  port: '8000',
  source_cidr: '203.0.113.10/32',
  description: '',
  enabled: true,
};

export function SecurityRules() {
  const [rules, setRules] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const [confirmRule, setConfirmRule] = useState(null);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [rulesData, auditData] = await Promise.all([
        apiClient.listSecurityRules(),
        apiClient.listSecurityAuditLogs(),
      ]);
      setRules(rulesData || []);
      setAuditLogs(auditData || []);
    } catch (err) {
      setError(err.message || 'Failed to load security rules.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const isPublicSshRisk =
    Number(form.port) === 22 &&
    form.protocol === 'tcp' &&
    (form.source_cidr.trim() === '0.0.0.0/0' || form.source_cidr.trim() === '::/0');

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      target: form.target,
      name: form.name.trim(),
      protocol: form.protocol,
      port: Number(form.port),
      source_cidr: form.source_cidr.trim(),
      description: form.description.trim() || null,
      enabled: Boolean(form.enabled),
    };

    try {
      if (editingId) {
        await apiClient.updateSecurityRule(editingId, payload);
        setNotice('Saved rule edits locally. Click Apply to push changes to infrastructure.');
      } else {
        await apiClient.createSecurityRule(payload);
        setNotice('Rule saved in BridgeOps. Click Apply to configure AWS Security Group or UFW.');
      }
      setForm(INITIAL_FORM);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to save rule.');
    } finally {
      setSaving(false);
    }
  }

  function startEdit(rule) {
    setEditingId(rule.id);
    setForm({
      target: rule.target,
      name: rule.name,
      protocol: rule.protocol,
      port: String(rule.port),
      source_cidr: rule.source_cidr,
      description: rule.description || '',
      enabled: Boolean(rule.enabled),
    });
    setNotice('');
    setError('');
  }

  async function handleDelete(ruleId) {
    setError('');
    setNotice('');
    try {
      await apiClient.deleteSecurityRule(ruleId);
      setNotice('Saved rule deleted from BridgeOps.');
      if (editingId === ruleId) {
        setEditingId(null);
        setForm(INITIAL_FORM);
      }
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to delete rule.');
    }
  }

  async function executeApply(rule, confirmPublicExposure) {
    setApplyingId(rule.id);
    setError('');
    setNotice('');
    try {
      const res = await apiClient.applySecurityRule(rule.id, { confirmPublicExposure });
      if (res.applied) {
        setNotice(res.message);
      } else {
        setError(res.message);
      }
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to apply security rule.');
    } finally {
      setApplyingId(null);
      setConfirmRule(null);
    }
  }

  function handleApplyClick(rule) {
    if (rule.enabled && rule.is_broad_public) {
      setConfirmRule(rule);
      return;
    }
    executeApply(rule, false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <form className="card" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div className="modal-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 style={{ marginBottom: '0.2rem' }}>{editingId ? 'Edit Saved Rule' : 'Add Inbound Security Rule'}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Saving stores the rule in SQLite. Use <strong>Apply</strong> to push it to AWS Security Group or Ubuntu UFW.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setEditingId(null);
                setForm(INITIAL_FORM);
              }}
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="ruleTarget">Target</label>
            <select
              id="ruleTarget"
              value={form.target}
              onChange={(e) => setForm((f) => ({ ...f, target: e.target.value }))}
            >
              <option value="aws_ec2">AWS EC2 Security Group</option>
              <option value="virtualbox">VirtualBox Ubuntu UFW</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="ruleName">Rule Name</label>
            <input
              id="ruleName"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Allow Sample App HTTP"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="ruleProto">Protocol</label>
            <select
              id="ruleProto"
              value={form.protocol}
              onChange={(e) => setForm((f) => ({ ...f, protocol: e.target.value }))}
            >
              <option value="tcp">TCP</option>
              <option value="udp">UDP</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="rulePort">Port (1–65535)</label>
            <input
              id="rulePort"
              type="number"
              min="1"
              max="65535"
              value={form.port}
              onChange={(e) => setForm((f) => ({ ...f, port: e.target.value }))}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="ruleCidr">Source CIDR</label>
            <input
              id="ruleCidr"
              value={form.source_cidr}
              onChange={(e) => setForm((f) => ({ ...f, source_cidr: e.target.value }))}
              placeholder="203.0.113.10/32"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="ruleDesc">Description</label>
            <input
              id="ruleDesc"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Operator IP or public app port"
            />
          </div>
        </div>

        <label className="actions-row" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
          />
          <span>Rule enabled (uncheck and Apply to revoke from infrastructure)</span>
        </label>

        {isPublicSshRisk && (
          <div className="alert alert-warning">
            Safe SSH policy blocks TCP 22 from <code>0.0.0.0/0</code> or <code>::/0</code>. Use your trusted{' '}
            <code>/32</code> operator IP or private subnet instead.
          </div>
        )}

        <div className="actions-row" style={{ justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save Rule'}
          </button>
        </div>
      </form>

      <section className="card">
        <h2>Saved Rules vs. Applied Infrastructure State</h2>
        {loading ? (
          <p className="muted">Loading security rules...</p>
        ) : rules.length === 0 ? (
          <div className="alert alert-info">No saved security rules yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Target</th>
                  <th>Saved Spec</th>
                  <th>Infrastructure State</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule) => (
                  <tr key={rule.id}>
                    <td>
                      <div><strong>{rule.name}</strong></div>
                      {rule.description && <div className="muted">{rule.description}</div>}
                    </td>
                    <td className="mono">{rule.target}</td>
                    <td className="mono">
                      {rule.protocol.toUpperCase()} {rule.port} from {rule.source_cidr}
                      <div className="muted">{rule.enabled ? 'enabled' : 'disabled (revoke on apply)'}</div>
                    </td>
                    <td>
                      <StatusBadge value={rule.apply_status} />
                      {rule.last_apply_message && (
                        <div className="muted" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                          {rule.last_apply_message}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="actions-row">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={applyingId === rule.id}
                          onClick={() => handleApplyClick(rule)}
                        >
                          {applyingId === rule.id ? 'Applying...' : rule.enabled ? 'Apply' : 'Revoke'}
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => startEdit(rule)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(rule.id)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Rule Audit Log</h2>
        {auditLogs.length === 0 ? (
          <p className="muted">No rule actions recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Rule</th>
                  <th>Target</th>
                  <th>Action</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.slice(0, 20).map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono muted">{new Date(entry.created_at).toLocaleString()}</td>
                    <td>{entry.rule_name}</td>
                    <td className="mono">{entry.target}</td>
                    <td className="mono">{entry.action}</td>
                    <td><StatusBadge value={entry.status} /></td>
                    <td className="muted">{entry.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(confirmRule)}
        title="Confirm Broad Public Access"
        message={
          confirmRule
            ? `Rule "${confirmRule.name}" opens ${confirmRule.protocol.toUpperCase()} port ${confirmRule.port} to ${confirmRule.source_cidr} on ${confirmRule.target}. Confirm that public exposure is intentional.`
            : ''
        }
        confirmLabel="Apply Rule"
        requireCheckboxLabel="I understand this rule broadens public network access."
        busy={Boolean(confirmRule && applyingId === confirmRule.id)}
        onCancel={() => setConfirmRule(null)}
        onConfirm={() => confirmRule && executeApply(confirmRule, true)}
      />
    </div>
  );
}
