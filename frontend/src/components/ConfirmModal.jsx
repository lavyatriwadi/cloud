import { useState } from 'react';

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  requireCheckboxLabel = '',
  busy = false,
  onCancel,
  onConfirm,
}) {
  const [checked, setChecked] = useState(false);

  if (!open) return null;

  const canConfirm = !requireCheckboxLabel || checked;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <h2 style={{ margin: 0 }}>{title}</h2>
        </div>
        <p>{message}</p>
        {requireCheckboxLabel ? (
          <label className="actions-row" style={{ marginBottom: '1rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>{requireCheckboxLabel}</span>
          </label>
        ) : null}
        <div className="actions-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canConfirm || busy}
            onClick={() => {
              setChecked(false);
              onConfirm();
            }}
          >
            {busy ? 'Applying...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
