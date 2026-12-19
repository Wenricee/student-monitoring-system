import { useCallback, useEffect, useState } from 'react';
import DataStateView from '../components/DataStateView';
import PaginationControls from '../components/PaginationControls';
import StatusBadge from '../components/StatusBadge';
import { getTodayIsoDate } from '../data/attendanceData';
import { fetchStudentPortalData } from '../data/portalData';

export default function StudentRecordsPage({ session }) {
  const studentId = session?.roleEntity?.student_id;
  const today = getTodayIsoDate();

  const [data, setData] = useState(null);
  const [classFilter, setClassFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState(today);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError('');
    try {
      const result = await fetchStudentPortalData(studentId);
      setData(result);
    } catch (err) {
      setError(err.message || 'Could not load attendance records.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = (data?.records || []).filter((r) => {
    if (classFilter && r.class_id !== classFilter) return false;
    if (startDate && r.attendance_date < startDate) return false;
    if (endDate && r.attendance_date > endDate) return false;
    return true;
  });

  const pageSize = 25;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Personal Attendance Records</h1>
        <p className="text-secondary mb-0">Filter your attendance history by class and date range.</p>
      </div>

      <section className="app-surface p-3 p-md-4">
        <div className="row g-3">
          <div className="col-12 col-md-4">
            <label htmlFor="st-rec-class" className="form-label fw-semibold">
              Class
            </label>
            <select
              id="st-rec-class"
              className="form-select"
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All enrolled classes</option>
              {(data?.enrolledClasses || []).map((c) => (
                <option key={c.class_id} value={c.class_id}>
                  {c.subject} ({c.section})
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-4">
            <label htmlFor="st-rec-start" className="form-label fw-semibold">
              From Date
            </label>
            <input
              id="st-rec-start"
              type="date"
              className="form-control tabular-nums"
              value={startDate}
              max={today}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-6 col-md-4">
            <label htmlFor="st-rec-end" className="form-label fw-semibold">
              To Date
            </label>
            <input
              id="st-rec-end"
              type="date"
              className="form-control tabular-nums"
              value={endDate}
              max={today}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </section>

      <DataStateView
        loading={loading}
        loadingText="Loading your attendance history..."
        error={error}
        onRetry={loadData}
        empty={filtered.length === 0}
        emptyTitle="No attendance records found"
        emptyDetail="No attendance entries match the selected class or date range."
      >
        <section className="app-surface p-3 p-md-4">
          <div className="table-responsive">
            <table className="table table-striped align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Class</th>
                  <th scope="col">Status</th>
                  <th scope="col">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.attendance_id}>
                    <td className="tabular-nums">{row.attendance_date}</td>
                    <td>{row.class_label}</td>
                    <td>
                      <StatusBadge value={row.status} />
                    </td>
                    <td className="text-secondary small">{row.remarks || 'None'}</td>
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
