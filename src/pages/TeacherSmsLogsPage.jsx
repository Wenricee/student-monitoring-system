import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DataStateView from '../components/DataStateView';
import PaginationControls from '../components/PaginationControls';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import { fetchTeacherSmsLogs, retrySmsLogEntry } from '../data/smsData';

const SMS_STATUS_FILTERS = ['', 'Pending', 'Sent', 'Delivered', 'Retrying', 'Failed'];

export default function TeacherSmsLogsPage({ session }) {
  const teacherId = session?.roleEntity?.teacher_id;
  const [searchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const loadLogs = useCallback(async () => {
    if (!teacherId) return;
    setLoading(true);
    setError('');
    try {
      const rows = await fetchTeacherSmsLogs(teacherId);
      setLogs(rows);
      setPage(1);
    } catch (err) {
      setError(err.message || 'Could not load SMS logs.');
    } finally {
      setLoading(false);
    }
  }, [teacherId]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  async function handleRetry(smsId) {
    setBusyId(smsId);
    setNotice(null);
    try {
      const updated = await retrySmsLogEntry(smsId);
      await loadLogs();
      setNotice({
        type: updated?.status === 'Failed' ? 'warning' : 'success',
        title: 'Retry attempt processed.',
        message: `Current SMS status: ${updated?.status || 'Updated'}.`,
      });
    } catch (err) {
      setNotice({ type: 'error', title: 'Retry failed', message: err.message });
    } finally {
      setBusyId('');
    }
  }

  const filtered = logs.filter((l) => !statusFilter || l.status === statusFilter);
  const pageSize = 25;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="d-grid gap-4">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
        <div>
          <h1 className="h3 mb-1">SMS Notification Logs</h1>
          <p className="text-secondary mb-0">
            Track parent alerts for Absent and Late records. Failed messages are highlighted for follow-up.
          </p>
        </div>
        <div style={{ minWidth: '210px' }}>
          <label htmlFor="sms-status-filter" className="form-label small fw-semibold mb-1">
            Filter by Status
          </label>
          <select
            id="sms-status-filter"
            className="form-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            {SMS_STATUS_FILTERS.map((st) => (
              <option key={st || 'all'} value={st}>
                {st || 'All statuses'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      <DataStateView
        loading={loading}
        loadingText="Loading SMS notification logs..."
        error={error}
        onRetry={loadLogs}
        empty={filtered.length === 0}
        emptyTitle="No SMS logs found"
        emptyDetail="SMS logs appear automatically when a student is marked Absent or Late."
      >
        <section className="app-surface p-3 p-md-4">
          <div className="table-responsive">
            <table className="table table-striped align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Date / Time</th>
                  <th scope="col">Student</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="text-end">Attempts</th>
                  <th scope="col">Details / Action</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((log) => (
                  <tr key={log.sms_id} className={log.status === 'Failed' ? 'table-danger' : ''}>
                    <td className="tabular-nums small">{new Date(log.updated_at).toLocaleString()}</td>
                    <td>
                      <div className="fw-semibold">{log.student_name}</div>
                      <div className="small text-secondary">{log.class_label}</div>
                    </td>
                    <td className="tabular-nums">{log.recipient_no || 'Missing number'}</td>
                    <td>
                      <StatusBadge value={log.status} kind="sms" />
                    </td>
                    <td className="text-end tabular-nums">{log.attempt_count}</td>
                    <td className="small">
                      <div className="mb-1">{log.error_message || log.message_body}</div>
                      {log.status === 'Retrying' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary btn-touch"
                          disabled={busyId === log.sms_id}
                          onClick={() => handleRetry(log.sms_id)}
                        >
                          {busyId === log.sms_id ? 'Retrying...' : 'Retry Now'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationControls
            totalItems={filtered.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
          />
        </section>
      </DataStateView>
    </div>
  );
}
