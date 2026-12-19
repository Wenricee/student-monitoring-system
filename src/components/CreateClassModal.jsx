import { useEffect, useState } from 'react';

export default function CreateClassModal({ isOpen, onClose, onCreateClass }) {
  const [className, setClassName] = useState('');
  const [subject, setSubject] = useState('');
  const [section, setSection] = useState('');
  const [description, setDescription] = useState('');
  const [schoolYear, setSchoolYear] = useState('2026-2027');
  const [roomNumber, setRoomNumber] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKey(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!className.trim() || !subject.trim() || !section.trim()) {
      setError('Class Name, Subject, and Section are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onCreateClass({ className, subject, section, description, schoolYear, roomNumber });
      setClassName('');
      setSubject('');
      setSection('');
      setDescription('');
      setRoomNumber('');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not create class.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop-custom" role="dialog" aria-modal="true" aria-labelledby="create-class-title">
      <div className="modal-panel-custom p-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h2 id="create-class-title" className="h5 mb-0">
            Create Class
          </h2>
          <button type="button" className="btn btn-outline-secondary btn-touch" onClick={onClose} disabled={saving}>
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-3">
            <label htmlFor="cc-name" className="form-label fw-semibold">
              Class Name *
            </label>
            <input
              id="cc-name"
              type="text"
              className="form-control"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="e.g., Grade 7 Mathematics - Rizal"
              required
            />
          </div>

          <div className="row g-2 mb-3">
            <div className="col-12 col-sm-6">
              <label htmlFor="cc-subject" className="form-label fw-semibold">
                Subject *
              </label>
              <input
                id="cc-subject"
                type="text"
                className="form-control"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Math 7"
                required
              />
            </div>
            <div className="col-12 col-sm-6">
              <label htmlFor="cc-section" className="form-label fw-semibold">
                Section *
              </label>
              <input
                id="cc-section"
                type="text"
                className="form-control"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                placeholder="e.g., Rizal"
                required
              />
            </div>
          </div>

          <div className="mb-3">
            <label htmlFor="cc-desc" className="form-label fw-semibold">
              Class Description
            </label>
            <textarea
              id="cc-desc"
              className="form-control"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional overview of the class"
            />
          </div>

          <div className="row g-2 mb-3">
            <div className="col-6">
              <label htmlFor="cc-sy" className="form-label fw-semibold">
                School Year
              </label>
              <input
                id="cc-sy"
                type="text"
                className="form-control tabular-nums"
                value={schoolYear}
                onChange={(e) => setSchoolYear(e.target.value)}
                placeholder="2026-2027"
              />
            </div>
            <div className="col-6">
              <label htmlFor="cc-room" className="form-label fw-semibold">
                Room Number
              </label>
              <input
                id="cc-room"
                type="text"
                className="form-control"
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder="e.g., Room 204"
              />
            </div>
          </div>

          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
            </div>
          )}

          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-secondary btn-touch" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-touch" disabled={saving}>
              {saving ? 'Creating...' : 'Create Class'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
