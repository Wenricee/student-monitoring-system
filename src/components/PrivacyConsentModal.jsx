import { useState } from 'react';
import { APP_CONFIG } from '../data/supabaseClient';

export default function PrivacyConsentModal({ userEmail, onAccept, onDecline }) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleAccept() {
    setBusy(true);
    try {
      await onAccept();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop-custom" role="dialog" aria-modal="true" aria-labelledby="privacy-modal-title">
      <div className="modal-panel-custom p-4">
        <h2 id="privacy-modal-title" className="h4 mb-2">
          Data Privacy Notice and Consent (RA 10173)
        </h2>
        <p className="text-secondary small mb-3">Signed in as {userEmail}</p>

        <p className="mb-2">
          {APP_CONFIG.schoolName} collects and processes only the personal information needed for daily attendance
          monitoring and parent SMS notifications: full name, student number, class enrollment, attendance status, and
          parent or guardian mobile number.
        </p>
        <p className="mb-3">
          Access is restricted strictly by your assigned school role. Attendance records are retained for 3 school years
          and SMS logs for 1 school year in line with school policy.
        </p>
        <p className="small text-secondary mb-3">
          Privacy contact: {APP_CONFIG.dpoName} ({APP_CONFIG.dpoEmail})
        </p>

        <div className="form-check mb-4">
          <input
            id="privacy-consent-checkbox"
            type="checkbox"
            className="form-check-input"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
          />
          <label htmlFor="privacy-consent-checkbox" className="form-check-label">
            I have read and understood the Data Privacy Notice and consent to the processing of my attendance data.
          </label>
        </div>

        <div className="d-flex flex-wrap justify-content-end gap-2">
          <button type="button" className="btn btn-secondary btn-touch" onClick={onDecline} disabled={busy}>
            Sign Out
          </button>
          <button type="button" className="btn btn-primary btn-touch" onClick={handleAccept} disabled={!checked || busy}>
            {busy ? 'Saving...' : 'Agree and Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
