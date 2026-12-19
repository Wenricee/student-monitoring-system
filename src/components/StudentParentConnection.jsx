import { useCallback, useEffect, useState } from 'react';
import { fetchStudentParentLinks, respondToLinkRequest } from '../data/linkingData';

export default function StudentParentConnection({ studentId, studentNo, profileId }) {
  const [links, setLinks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadConnection = useCallback(async () => {
    if (!studentId) return;
    try {
      const linkRows = await fetchStudentParentLinks(studentId);
      setLinks(linkRows);
    } catch (err) {
      setError(err.message || 'Could not load parent connection.');
    }
  }, [studentId]);

  useEffect(() => {
    loadConnection();
  }, [loadConnection]);

  async function handleDecision(linkId, decision) {
    setBusy(true);
    setError('');
    try {
      await respondToLinkRequest(linkId, decision, profileId);
      await loadConnection();
    } catch (err) {
      setError(err.message || 'Could not update link request.');
    } finally {
      setBusy(false);
    }
  }

  const pendingLinks = links.filter((l) => l.approval_status === 'pending');
  const approvedLinks = links.filter((l) => l.approval_status === 'approved');

  return (
    <section className="app-surface p-3 p-md-4" aria-label="Parent or Guardian Connection">
      <h2 className="h5 mb-1">Parent / Guardian Connection</h2>
      <p className="text-secondary small mb-3">
        Parents can request to link to your account using your Student ID. Requests require your approval or administrator approval.
      </p>

      {error && (
        <div className="alert alert-danger py-2" role="alert">
          {error}
        </div>
      )}

      <div className="border rounded p-3 bg-light mb-3">
        <div className="small text-secondary">Your Student ID / Student Number</div>
        <div className="h4 mb-0 tabular-nums text-primary">{studentNo || 'Not assigned'}</div>
      </div>

      {pendingLinks.length > 0 && (
        <div className="mb-3">
          <h3 className="h6 mb-2">Pending Link Requests ({pendingLinks.length})</h3>
          <ul className="list-group">
            {pendingLinks.map((req) => (
              <li key={req.link_id} className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                  <strong>{req.guardian_name}</strong> ({req.relationship})
                  <div className="small text-secondary">{req.guardian_email}</div>
                </div>
                <div className="d-flex gap-2">
                  <button type="button" className="btn btn-sm btn-primary btn-touch" disabled={busy} onClick={() => handleDecision(req.link_id, 'approved')}>
                    Approve
                  </button>
                  <button type="button" className="btn btn-sm btn-outline-danger btn-touch" disabled={busy} onClick={() => handleDecision(req.link_id, 'rejected')}>
                    Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="h6 mb-2">Linked Parents / Guardians ({approvedLinks.length})</h3>
        {approvedLinks.length === 0 ? (
          <p className="text-secondary small mb-0">No parent or guardian linked yet.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {approvedLinks.map((link) => (
              <li key={link.link_id} className="list-group-item px-0 d-flex justify-content-between align-items-center">
                <span>
                  <strong>{link.guardian_name}</strong> ({link.relationship})
                </span>
                <span className="status-chip status-present">Linked</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
