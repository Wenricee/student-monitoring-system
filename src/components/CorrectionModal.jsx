import { useEffect, useState } from 'react';
import { ATTENDANCE_STATUSES } from '../data/attendanceData';
import ConfirmModal from './ConfirmModal';

export default function CorrectionModal({ record, isOpen, onClose, onSubmitCorrection }) {
  const [newStatus, setNewStatus] = useState(record?.status || 'Present');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && record) {
      setNewStatus(record.status);
      setReason('');
      setError('');
      setConfirmOpen(false);
    }
  }, [isOpen, record]);

  useEffect(() => {
    if (!isOpen || confirmOpen) return undefined;
    function onKey(event) {
      if (event.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, confirmOpen, saving, onClose]);

  if (!isOpen || !record) return null;

  const trimmedReason = reason.trim();
  const isFormValid = trimmedReason.length >= 5 && newStatus !== record.status;

  function handleValidate(event) {
    event.preventDefault();
    if (newStatus === record.status) {
      setError('Select a different status to record a correction.');
      return;
    }
    if (trimmedReason.length < 5) {
      setError('Correction reason must be at least 5 characters.');
      return;
    }
    setError('');
    setConfirmOpen(true);
  }

  async function handleConfirmedSave() {
    setSaving(true);
    setError('');
    try {
      await onSubmitCorrection({
        attendanceId: record.attendance_id,
        newStatus,
        reason: trimmedReason,
      });
      setConfirmOpen(false);
      onClose();
    } catch (err) {
      setConfirmOpen(false);
      setError(err.message || 'Could not save attendance correction.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="modal-backdrop-custom" role="dialog" aria-modal="true" aria-labelledby="correction-modal-title">
        <div className="modal-panel-custom p-4">
          <div className="d-flex align-items-start justify-content-between gap-2 mb-3">
            <h2 id="correction-modal-title" className="h5 mb-0">
              Correct Attendance Record
            </h2>
            <button type="button" className="btn btn-outline-secondary btn-touch" onClick={onClose} disabled={saving}>
              Close
            </button>
          </div>

          <p className="mb-3 text-secondary">
            Student: <strong className="text-dark">{record.student_name}</strong> ({record.attendance_date})
            <br />
            Current status: <strong className="text-dark">{record.status}</strong>
          </p>

          <form onSubmit={handleValidate} noValidate>
            <div className="mb-3">
              <label htmlFor="correction-status-select" className="form-label fw-semibold">
                New Attendance Status
              </label>
              <select
                id="correction-status-select"
                className="form-select"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
              >
                {ATTENDANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-3">
              <label htmlFor="correction-reason-input" className="form-label fw-semibold">
                Reason for Correction (minimum 5 characters)
              </label>
              <textarea
                id="correction-reason-input"
                className="form-control"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Example: Student presented a signed excuse slip from the clinic."
                required
              />
              <div className="form-text">
                {trimmedReason.length}/5 minimum characters. Every correction is logged with your name and timestamp.
              </div>
            </div>

            {error && (
              <div className="alert alert-danger py-2" role="alert">
                {error}
              </div>
            )}

            <div className="d-flex flex-wrap justify-content-end gap-2">
              <button type="button" className="btn btn-secondary btn-touch" onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-touch" disabled={!isFormValid || saving}>
                Review Correction
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmOpen}
        title="Confirm Attendance Correction"
        confirmLabel="Save Correction"
        busy={saving}
        onConfirm={handleConfirmedSave}
        onCancel={() => setConfirmOpen(false)}
      >
        <p className="mb-2">
          Change <strong>{record.student_name}</strong> on {record.attendance_date} from{' '}
          <strong>{record.status}</strong> to <strong>{newStatus}</strong>?
        </p>
        <p className="mb-0 text-secondary">
          Reason: {trimmedReason}
          {(newStatus === 'Absent' || newStatus === 'Late') &&
            ' An SMS alert will be sent to the primary parent/guardian if not already sent for this status.'}
        </p>
      </ConfirmModal>
    </>
  );
}
