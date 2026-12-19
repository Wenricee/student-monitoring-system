import { useCallback, useEffect, useState } from 'react';
import DataStateView from '../components/DataStateView';
import PaginationControls from '../components/PaginationControls';
import StatusBadge from '../components/StatusBadge';
import SummaryTable from '../components/SummaryTable';
import { getTodayIsoDate } from '../data/attendanceData';
import { fetchParentPortalData } from '../data/portalData';

export default function ParentMonitoringPage({ session }) {
  const guardianId = session?.roleEntity?.guardian_id;
  const today = getTodayIsoDate();

  const [children, setChildren] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState(today);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!guardianId) return;
    setLoading(true);
    setError('');
    try {
      const result = await fetchParentPortalData(guardianId);
      setChildren(result);
      if (result.length > 0 && !selectedStudentId) {
        setSelectedStudentId(result[0].student.student_id);
      }
    } catch (err) {
      setError(err.message || 'Could not load student attendance.');
    } finally {
      setLoading(false);
    }
  }, [guardianId, selectedStudentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeChild = children.find((c) => c.student.student_id === selectedStudentId) || children[0];
  const filteredHistory = (activeChild?.records || []).filter((r) => {
    if (startDate && r.attendance_date < startDate) return false;
    if (endDate && r.attendance_date > endDate) return false;
    return true;
  });

  const pageSize = 25;
  const pageRows = filteredHistory.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Student Attendance Monitoring</h1>
        <p className="text-secondary mb-0">
          Review daily status, attendance history by date range, and daily, weekly, and monthly summaries.
        </p>
      </div>

      <DataStateView
        loading={loading}
        loadingText="Loading student attendance records..."
        error={error}
        onRetry={loadData}
        empty={children.length === 0}
        emptyTitle="No linked students"
        emptyDetail="Contact the school registrar to link your account to your child."
      >
        {activeChild && (
          <>
            <section className="app-surface p-3 p-md-4">
              <div className="row g-3">
                <div className="col-12 col-md-4">
                  <label htmlFor="par-student-select" className="form-label fw-semibold">
                    Linked Student
                  </label>
                  <select
                    id="par-student-select"
                    className="form-select"
                    value={activeChild.student.student_id}
                    onChange={(e) => {
                      setSelectedStudentId(e.target.value);
                      setPage(1);
                    }}
                  >
                    {children.map((c) => (
                      <option key={c.student.student_id} value={c.student.student_id}>
                        {c.student.first_name} {c.student.last_name} ({c.student.grade_level})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6 col-md-4">
                  <label htmlFor="par-start" className="form-label fw-semibold">
                    From Date
                  </label>
                  <input
                    id="par-start"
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
                  <label htmlFor="par-end" className="form-label fw-semibold">
                    To Date
                  </label>
                  <input
                    id="par-end"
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

            <section className="app-surface p-3 p-md-4">
              <h2 className="h5 mb-3">Attendance History ({filteredHistory.length})</h2>
              {filteredHistory.length === 0 ? (
                <p className="text-secondary mb-0">No attendance records match the selected date range.</p>
              ) : (
                <>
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
                    totalItems={filteredHistory.length}
                    pageSize={pageSize}
                    currentPage={page}
                    onPageChange={setPage}
                  />
                </>
              )}
            </section>

            <div className="d-grid gap-3">
              <SummaryTable title="Monthly Summary" rows={activeChild.monthlySummaries} periodLabel="Month" />
              <SummaryTable title="Weekly Summary" rows={activeChild.weeklySummaries} periodLabel="Week" />
              <SummaryTable title="Daily Summary" rows={activeChild.dailySummaries} periodLabel="Date" />
            </div>
          </>
        )}
      </DataStateView>
    </div>
  );
}
