import { useCallback, useEffect, useState } from 'react';
import CorrectionModal from '../components/CorrectionModal';
import DataStateView from '../components/DataStateView';
import PaginationControls from '../components/PaginationControls';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import {
  ATTENDANCE_STATUSES,
  correctAttendanceRecord,
  fetchTeacherAttendanceHistory,
  fetchTeacherClassesWithStatus,
  getDaysDifference,
  getTodayIsoDate,
} from '../data/attendanceData';

export default function TeacherHistoryPage({ session }) {
  const teacherId = session?.roleEntity?.teacher_id;
  const today = getTodayIsoDate();

  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState('');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [correctionTarget, setCorrectionTarget] = useState(null);

  useEffect(() => {
    if (!teacherId) return;
    fetchTeacherClassesWithStatus(teacherId)
      .then(setClasses)
      .catch(() => {});
  }, [teacherId]);

  const loadHistory = useCallback(async () => {
    if (!teacherId) return;
    setLoading(true);
    setError('');
    try {
      const rows = await fetchTeacherAttendanceHistory({
        teacherId,
        classId,
        startDate,
        endDate,
        status: statusFilter,
      });
      setRecords(rows);
      setPage(1);
    } catch (err) {
      setError(err.message || 'Could not load attendance history.');
    } finally {
      setLoading(false);
    }
  }, [teacherId, classId, startDate, endDate, statusFilter]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const sorted = [...records].sort((a, b) =>
    sortAsc
      ? a.attendance_date.localeCompare(b.attendance_date)
      : b.attendance_date.localeCompare(a.attendance_date)
  );
  const pageSize = 25;
  const pageRows = sorted.slice((page - 1) * pageSize, page * pageSize);

  async function handleCorrectionSubmit(payload) {
    const { smsResult } = await correctAttendanceRecord({ ...payload, teacherId });
    await loadHistory();
    setNotice({
      type: smsResult.warnings.length > 0 ? 'warning' : 'success',
      title: 'Correction saved.',
      message: 'The correction history entry has been recorded.',
      details: smsResult.warnings,
    });
  }

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Attendance History</h1>
        <p className="text-secondary mb-0">
          Filter past attendance records across your assigned classes and review correction history.
        </p>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      <section className="app-surface p-3 p-md-4">
        <div className="row g-3 align-items-end">
          <div className="col-12 col-md-3">
            <label htmlFor="hist-class" className="form-label fw-semibold">
              Class
            </label>
            <select id="hist-class" className="form-select" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">All assigned classes</option>
              {classes.map((c) => (
                <option key={c.class_id} value={c.class_id}>
                  {c.subject} ({c.section})
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-3">
            <label htmlFor="hist-start" className="form-label fw-semibold">
              From Date
            </label>
            <input
              id="hist-start"
              type="date"
              className="form-control tabular-nums"
              value={startDate}
              max={today}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="col-6 col-md-3">
            <label htmlFor="hist-end" className="form-label fw-semibold">
              To Date
            </label>
            <input
              id="hist-end"
              type="date"
              className="form-control tabular-nums"
              value={endDate}
              max={today}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div className="col-12 col-md-3">
            <label htmlFor="hist-status" className="form-label fw-semibold">
              Status
            </label>
            <select
              id="hist-status"
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              {ATTENDANCE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <DataStateView
        loading={loading}
        loadingText="Loading attendance history..."
        error={error}
        onRetry={loadHistory}
        empty={sorted.length === 0}
        emptyTitle="No matching attendance records"
        emptyDetail="Adjust the date range or filters, or record attendance for your classes first."
      >
        <section className="app-surface p-3 p-md-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h2 className="h5 mb-0">Records ({sorted.length})</h2>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary btn-touch"
              onClick={() => setSortAsc((prev) => !prev)}
            >
              Sort by date: {sortAsc ? 'Oldest first' : 'Newest first'}
            </button>
          </div>

          <div className="table-responsive">
            <table className="table table-striped align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Class</th>
                  <th scope="col">Student</th>
                  <th scope="col">Status</th>
                  <th scope="col">Corrections</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => {
                  const canCorrect = getDaysDifference(row.attendance_date) <= 7;
                  return (
                    <tr key={row.attendance_id}>
                      <td className="tabular-nums">{row.attendance_date}</td>
                      <td>{row.class_label}</td>
                      <td>
                        <div className="fw-semibold">{row.student_name}</div>
                        <div className="small text-secondary tabular-nums">{row.student_no}</div>
                      </td>
                      <td>
                        <StatusBadge value={row.status} />
                      </td>
                      <td className="small">
                        {row.corrections?.length > 0
                          ? row.corrections.map((c) => `${c.old_status} -> ${c.new_status} (${c.reason})`).join('; ')
                          : 'None'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary btn-touch"
                          disabled={!canCorrect}
                          onClick={() => setCorrectionTarget(row)}
                        >
                          Correct
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PaginationControls
            totalItems={sorted.length}
            pageSize={pageSize}
            currentPage={page}
            onPageChange={setPage}
          />
        </section>
      </DataStateView>

      <CorrectionModal
        record={correctionTarget}
        isOpen={Boolean(correctionTarget)}
        onClose={() => setCorrectionTarget(null)}
        onSubmitCorrection={handleCorrectionSubmit}
      />
    </div>
  );
}
