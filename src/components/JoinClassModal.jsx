import { useEffect, useState } from 'react';

export default function JoinClassModal({ isOpen, onClose, onJoinClass }) {
  const [classCode, setClassCode] = useState('');
  const [error, setError] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKey(e) {
      if (e.key === 'Escape' && !joining) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, joining, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!classCode.trim()) {
      setError('Invalid class code. Please check the code and try again.');
      return;
    }
    setJoining(true);
    setError('');
    try {
      await onJoinClass(classCode);
      setClassCode('');
      onClose();
    } catch (err) {
      setError(err.message || 'Invalid class code. Please check the code and try again.');
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="modal-backdrop-custom" role="dialog" aria-modal="true" aria-labelledby="join-class-title">
      <div className="modal-panel-custom p-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h2 id="join-class-title" className="h5 mb-0">
            Join Class
          </h2>
          <button type="button" className="btn btn-outline-secondary btn-touch" onClick={onClose} disabled={joining}>
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-3">
            <label htmlFor="join-code-input" className="form-label fw-semibold">
              Class Code
            </label>
            <input
              id="join-code-input"
              type="text"
              className="form-control text-uppercase tabular-nums"
              value={classCode}
              onChange={(e) => setClassCode(e.target.value.toUpperCase())}
              placeholder="Ask your teacher for the class code (e.g., MATH2026)"
              required
            />
          </div>

          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
            </div>
          )}

          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-secondary btn-touch" onClick={onClose} disabled={joining}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-touch" disabled={joining}>
              {joining ? 'Joining...' : 'Join Class'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
