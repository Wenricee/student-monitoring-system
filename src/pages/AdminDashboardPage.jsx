import { useCallback, useEffect, useState } from 'react';
import DataStateView from '../components/DataStateView';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import {
  adminManualLink,
  adminRemoveLink,
  fetchAdminOverview,
  respondToLinkRequest,
  updateSmsSettings,
} from '../data/linkingData';

export default function AdminDashboardPage({ session }) {
  const profileId = session?.profile?.profile_id;
  const [tab, setTab] = useState('links');
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const [manualGuardianId, setManualGuardianId] = useState('');
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualRel, setManualRel] = useState('Mother');
  const [smsFilter, setSmsFilter] = useState('');
  const [settingsForm, setSettingsForm] = useState({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
      setSettingsForm(data.settings || {});
      if (!manualGuardianId && data.guardians.length > 0) setManualGuardianId(data.guardians[0].guardian_id);
      if (!manualStudentId && data.students.length > 0) setManualStudentId(data.students[0].student_id);
    } catch (err) {
      setError(err.message || 'Could not load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, [manualGuardianId, manualStudentId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function handleLinkAction(linkId, decision) {
    setBusy(true);
    try {
      await respondToLinkRequest(linkId, decision, profileId);
      await loadOverview();
      setNotice({ type: 'success', message: `Link request ${decision}.` });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleManualLink(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await adminManualLink(manualGuardianId, manualStudentId, manualRel, profileId);
      await loadOverview();
      setNotice({ type: 'success', message: 'Parent and student linked.' });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveLink(linkId) {
    setBusy(true);
    try {
      await adminRemoveLink(linkId);
      await loadOverview();
      setNotice({ type: 'info', message: 'Relationship removed.' });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateSmsSettings(settingsForm);
      await loadOverview();
      setNotice({ type: 'success', message: 'SMS templates and preferences saved.' });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Administrator Dashboard</h1>
        <p className="text-secondary mb-0">
          Manage parent-student relationships, SMS notification history, and TextBee templates.
        </p>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      <ul className="nav nav-tabs">
        <li className="nav-item">
          <button type="button" className={`nav-link btn-touch ${tab === 'links' ? 'active fw-semibold' : ''}`} onClick={() => setTab('links')}>
            Parent-Student Links
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-touch ${tab === 'sms' ? 'active fw-semibold' : ''}`} onClick={() => setTab('sms')}>
            SMS History
          </button>
        </li>
        <li className="nav-item">
          <button type="button" className={`nav-link btn-touch ${tab === 'templates' ? 'active fw-semibold' : ''}`} onClick={() => setTab('templates')}>
            SMS Templates &amp; Preferences
          </button>
        </li>
      </ul>

      <DataStateView loading={loading} error={error} onRetry={loadOverview} empty={!overview}>
        {overview && tab === 'links' && (
          <div className="d-grid gap-4">
            <form onSubmit={handleManualLink} className="app-surface p-3 p-md-4">
              <h2 className="h5 mb-3">Manually Link Parent and Student</h2>
              <div className="row g-2 align-items-end">
                <div className="col-12 col-md-4">
                  <label htmlFor="adm-par" className="form-label small fw-semibold">Parent / Guardian</label>
                  <select id="adm-par" className="form-select" value={manualGuardianId} onChange={(e) => setManualGuardianId(e.target.value)}>
                    {overview.guardians.map((g) => (
                      <option key={g.guardian_id} value={g.guardian_id}>{g.full_name} ({g.mobile_no || 'No mobile'})</option>
                    ))}
                  </select>
                </div>
                <div className="col-12 col-md-4">
                  <label htmlFor="adm-stu" className="form-label small fw-semibold">Student</label>
                  <select id="adm-stu" className="form-select" value={manualStudentId} onChange={(e) => setManualStudentId(e.target.value)}>
                    {overview.students.map((s) => (
                      <option key={s.student_id} value={s.student_id}>{s.first_name} {s.last_name} ({s.student_no})</option>
                    ))}
                  </select>
                </div>
                <div className="col-6 col-md-2">
                  <label htmlFor="adm-rel" className="form-label small fw-semibold">Relationship</label>
                  <select id="adm-rel" className="form-select" value={manualRel} onChange={(e) => setManualRel(e.target.value)}>
                    <option value="Mother">Mother</option>
                    <option value="Father">Father</option>
                    <option value="Guardian">Guardian</option>
                  </select>
                </div>
                <div className="col-6 col-md-2 d-grid">
                  <button type="submit" className="btn btn-primary btn-touch" disabled={busy}>Link</button>
                </div>
              </div>
            </form>

            <section className="app-surface p-3 p-md-4">
              <h2 className="h5 mb-3">All Relationships ({overview.links.length})</h2>
              <div className="table-responsive">
                <table className="table table-striped align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Parent / Guardian</th>
                      <th scope="col">Student</th>
                      <th scope="col">Relationship</th>
                      <th scope="col">Status</th>
                      <th scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.links.map((l) => (
                      <tr key={l.link_id}>
                        <td>
                          <div className="fw-semibold">{l.guardian_name}</div>
                          <div className="small text-secondary tabular-nums">{l.mobile_no || 'No mobile'}</div>
                        </td>
                        <td>{l.student_name} <span className="small text-secondary">({l.student_no})</span></td>
                        <td>{l.relationship}</td>
                        <td className="text-capitalize">{l.approval_status}</td>
                        <td>
                          <div className="d-flex flex-wrap gap-1">
                            {l.approval_status === 'pending' && (
                              <>
                                <button type="button" className="btn btn-sm btn-primary btn-touch" disabled={busy} onClick={() => handleLinkAction(l.link_id, 'approved')}>Approve</button>
                                <button type="button" className="btn btn-sm btn-outline-danger btn-touch" disabled={busy} onClick={() => handleLinkAction(l.link_id, 'rejected')}>Reject</button>
                              </>
                            )}
                            <button type="button" className="btn btn-sm btn-outline-secondary btn-touch" disabled={busy} onClick={() => handleRemoveLink(l.link_id)}>Remove</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {overview && tab === 'sms' && (
          <section className="app-surface p-3 p-md-4">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h2 className="h5 mb-0">SMS Notification History</h2>
              <select className="form-select w-auto" value={smsFilter} onChange={(e) => setSmsFilter(e.target.value)} aria-label="Filter SMS status">
                <option value="">All statuses</option>
                <option value="Sent">Sent</option>
                <option value="Delivered">Delivered</option>
                <option value="Retrying">Retrying</option>
                <option value="Failed">Failed</option>
              </select>
            </div>
            <div className="table-responsive">
              <table className="table table-striped align-middle mb-0">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Recipient</th>
                    <th scope="col">Status</th>
                    <th scope="col">Batch ID</th>
                    <th scope="col">Message</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.smsLogs.filter((s) => !smsFilter || s.status === smsFilter).map((log) => (
                    <tr key={log.sms_id}>
                      <td className="small tabular-nums">{new Date(log.created_at).toLocaleString()}</td>
                      <td className="tabular-nums">{log.recipient_no || 'Missing'}</td>
                      <td><StatusBadge value={log.status} kind="sms" /></td>
                      <td className="small tabular-nums">{log.provider_message_id || 'N/A'}</td>
                      <td className="small">{log.message_body}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {overview && tab === 'templates' && (
          <form onSubmit={handleSaveSettings} className="app-surface p-3 p-md-4 d-grid gap-3">
            <h2 className="h5 mb-0">SMS Notification Preferences &amp; Templates</h2>
            <div className="d-flex flex-wrap gap-3">
              {['present', 'absent', 'late', 'excused'].map((st) => (
                <label className="form-check d-inline-flex align-items-center gap-2" key={st}>
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={Boolean(settingsForm[`notify_${st}`])}
                    onChange={(e) => setSettingsForm((prev) => ({ ...prev, [`notify_${st}`]: e.target.checked }))}
                  />
                  <span className="text-capitalize">Notify on {st}</span>
                </label>
              ))}
            </div>
            {['present', 'absent', 'late', 'excused'].map((st) => (
              <div key={st}>
                <label htmlFor={`tpl-${st}`} className="form-label small fw-semibold text-capitalize">{st} SMS Template</label>
                <textarea
                  id={`tpl-${st}`}
                  className="form-control"
                  rows={2}
                  value={settingsForm[`template_${st}`] || ''}
                  onChange={(e) => setSettingsForm((prev) => ({ ...prev, [`template_${st}`]: e.target.value }))}
                />
              </div>
            ))}
            <div>
              <button type="submit" className="btn btn-primary btn-touch" disabled={busy}>
                {busy ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </form>
        )}
      </DataStateView>
    </div>
  );
}
