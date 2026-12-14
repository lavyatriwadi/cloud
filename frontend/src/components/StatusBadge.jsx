const VARIANT_MAP = {
  success: 'badge-success',
  connected: 'badge-success',
  applied: 'badge-success',
  ok: 'badge-success',
  running: 'badge-info',
  queued: 'badge-warning',
  partially_failed: 'badge-warning',
  drift_pending_apply: 'badge-warning',
  stopped: 'badge-warning',
  failed: 'badge-danger',
  unavailable: 'badge-danger',
  cancelled: 'badge-muted',
  unconfigured: 'badge-muted',
  not_configured: 'badge-muted',
  not_applied: 'badge-muted',
  revoked: 'badge-muted',
};

export function StatusBadge({ value }) {
  const normalized = String(value || 'unknown').toLowerCase();
  const cls = VARIANT_MAP[normalized] || 'badge-muted';
  return <span className={`badge ${cls}`}>{normalized.replace(/_/g, ' ')}</span>;
}
