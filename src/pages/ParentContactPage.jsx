import { useState } from 'react';
import ToastBanner from '../components/ToastBanner';
import { updateGuardianMobile } from '../data/portalData';
import { validateAndNormalizePhMobile } from '../data/smsData';

export default function ParentContactPage({ session, onSessionRefresh }) {
  const guardian = session?.roleEntity;
  const [mobileInput, setMobileInput] = useState(guardian?.mobile_no || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const validation = validateAndNormalizePhMobile(mobileInput);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    setSaving(true);
    setError('');
    setNotice(null);
    try {
      const updated = await updateGuardianMobile(guardian.guardian_id, mobileInput);
      setMobileInput(updated.mobile_no);
      await onSessionRefresh();
      setNotice({
        type: 'success',
        title: 'Mobile number updated.',
        message: `SMS alerts will be sent to ${updated.mobile_no}.`,
      });
    } catch (err) {
      setError(err.message || 'Could not update mobile number.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="d-grid gap-4" style={{ maxWidth: '640px' }}>
      <div>
        <h1 className="h3 mb-1">Parent Contact Information</h1>
        <p className="text-secondary mb-0">
          Keep your Philippine mobile number current so SMS notifications reach you when your child is Absent or Late.
        </p>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      <section className="app-surface p-3 p-md-4">
        <div className="mb-3 pb-3 border-bottom">
          <div className="small text-secondary">Currently Registered Mobile Number</div>
          <div className="h5 mb-1 tabular-nums">{guardian?.mobile_no || 'Not set'}</div>
          <div className="small text-secondary tabular-nums">
            Last updated:{' '}
            {guardian?.mobile_updated_at ? new Date(guardian.mobile_updated_at).toLocaleString() : 'Never'}
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-3">
            <label htmlFor="parent-mobile-input" className="form-label fw-semibold">
              Philippine Mobile Number
            </label>
            <input
              id="parent-mobile-input"
              type="tel"
              className={`form-control tabular-nums ${mobileInput && !validation.valid ? 'is-invalid' : ''}`}
              value={mobileInput}
              onChange={(e) => {
                setMobileInput(e.target.value);
                setError('');
              }}
              placeholder="09XXXXXXXXX or +639XXXXXXXXX"
              required
            />
            <div className="form-text">
              Accepted formats: 09XXXXXXXXX or +639XXXXXXXXX. Stored in normalized +639XXXXXXXXX format.
            </div>
            {mobileInput && !validation.valid && <div className="invalid-feedback">{validation.error}</div>}
          </div>

          {error && (
            <div className="alert alert-danger py-2" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-touch" disabled={!validation.valid || saving}>
            {saving ? 'Saving...' : 'Save Mobile Number'}
          </button>
        </form>
      </section>
    </div>
  );
}
