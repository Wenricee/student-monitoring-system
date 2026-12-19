import { useEffect } from 'react';

export default function ConfirmModal({
  isOpen,
  title,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'primary',
  busy = false,
  onConfirm,
  onCancel,
  children,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, busy, onCancel]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop-custom" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
      <div className="modal-panel-custom p-4">
        <div className="d-flex align-items-start justify-content-between gap-2 mb-3">
          <h2 id="confirm-modal-title" className="h5 mb-0">
            {title}
          </h2>
          <button
            type="button"
            className="btn btn-outline-secondary btn-touch"
            aria-label="Close dialog"
            disabled={busy}
            onClick={onCancel}
          >
            Close
          </button>
        </div>
        <div className="mb-4">{children}</div>
        <div className="d-flex flex-wrap justify-content-end gap-2">
          <button type="button" className="btn btn-secondary btn-touch" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className={`btn btn-${confirmVariant} btn-touch`} disabled={busy} onClick={onConfirm}>
            {busy ? 'Saving...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
