import { useEffect, useState } from 'react';

export default function LinkStudentModal({ isOpen, onClose, onLinkStudent }) {
  const [code, setCode] = useState('');
  const [relationship, setRelationship] = useState('Mother');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKey(e) {
      if (e.key === 'Escape' && !busy) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!code.trim()) {
      setError('Student ID not found. Please check the ID and try again.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onLinkStudent(code, relationship);
      setCode('');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not link student.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop-custom" role="dialog" aria-modal="true" aria-labelledby="link-student-title">
      <div className="modal-panel-custom p-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h2 id="link-student-title" className="h5 mb-0">
            Link Student Account
          </h2>
          <button type="button" className="btn btn-outline-secondary btn-touch" onClick={onClose} disabled={busy}>
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-3">
            <label htmlFor="ls-code" className="form-label fw-semibold">
              Student ID / Student Number
            </label>
            <input
              id="ls-code"
              type="text"
              className="form-control tabular-nums"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter Student ID (e.g., 2026-0001)"
              required
            />
          </div>

          <div className="mb-3">
            <label htmlFor="ls-rel" className="form-label fw-semibold">
              Relationship
            </label>
            <select id="ls-rel" className="form-select" value={relationship} onChange={(e) => setRelationship(e.target.value)}>
              <option value="Mother">Mother</option>
              <option value="Father">Father</option>
              <option value="Guardian">Guardian</option>
            </select>
          </div>

          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
            </div>
          )}

          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-secondary btn-touch" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-touch" disabled={busy}>
              {busy ? 'Linking...' : 'LINK STUDENT'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
