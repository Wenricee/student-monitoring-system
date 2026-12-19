import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import DataStateView from '../components/DataStateView';
import SummaryTable from '../components/SummaryTable';
import { fetchTeacherClassesWithStatus, getTodayIsoDate } from '../data/attendanceData';
import { exportReportCsv, generateClassAttendanceReport } from '../data/reportData';

function firstDayOfMonthIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

export default function TeacherReportsPage({ session }) {
  const teacherId = session?.roleEntity?.teacher_id;
  const [searchParams] = useSearchParams();
  const today = getTodayIsoDate();

  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState(searchParams.get('classId') || '');
  const [startDate, setStartDate] = useState(firstDayOfMonthIso());
  const [endDate, setEndDate] = useState(today);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!teacherId) return;
    fetchTeacherClassesWithStatus(teacherId)
      .then((rows) => {
        setClasses(rows);
        if (!classId && rows.length > 0) setClassId(rows[0].class_id);
      })
      .catch((err) => setError(err.message || 'Could not load classes.'));
  }, [teacherId, classId]);

  const loadReport = useCallback(async () => {
    if (!classId || !startDate || !endDate) return;
    if (startDate > endDate) {
      setError('Start date cannot be after end date.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await generateClassAttendanceReport({ classId, startDate, endDate });
      setReport(result);
    } catch (err) {
      setError(err.message || 'Could not generate attendance report.');
    } finally {
      setLoading(false);
    }
  }, [classId, startDate, endDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const activeClass = classes.find((c) => c.class_id === classId);

  return (
    <div className="d-grid gap-4">
      <nav aria-label="breadcrumb">
        <ol className="breadcrumb mb-0">
          <li className="breadcrumb-item">
            <Link to="/teacher">Dashboard</Link>
          </li>
          <li className="breadcrumb-item active" aria-current="page">
            Attendance Reports
          </li>
        </ol>
      </nav>

      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
        <div>
          <h1 className="h3 mb-1">Class Attendance Reports</h1>
          <p className="text-secondary mb-0">
            Attendance rate = (Present + Late) / (Total recorded days - Excused days) x 100.
          </p>
        </div>
        {report && report.studentRows.length > 0 && (
          <button
            type="button"
            className="btn btn-outline-primary btn-touch"
            onClick={() =>
              exportReportCsv(
                `attendance-report-${activeClass?.subject || 'class'}-${startDate}-to-${endDate}.csv`,
                report.studentRows
              )
            }
          >
            Export CSV
          </button>
        )}
      </div>

      <section className="app-surface p-3 p-md-4">
        <div className="row g-3">
          <div className="col-12 col-md-4">
            <label htmlFor="rep-class" className="form-label fw-semibold">
              Class
            </label>
            <select id="rep-class" className="form-select" value={classId} onChange={(e) => setClassId(e.target.value)}>
              {classes.map((c) => (
                <option key={c.class_id} value={c.class_id}>
                  {c.subject} ({c.section})
                </option>
              ))}
            </select>
          </div>
          <div className="col-6 col-md-4">
            <label htmlFor="rep-start" className="form-label fw-semibold">
              Start Date
            </label>
            <input
              id="rep-start"
              type="date"
              className="form-control tabular-nums"
              value={startDate}
              max={today}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="col-6 col-md-4">
            <label htmlFor="rep-end" className="form-label fw-semibold">
              End Date
            </label>
            <input
              id="rep-end"
              type="date"
              className="form-control tabular-nums"
              value={endDate}
              max={today}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>
      </section>

      <DataStateView
        loading={loading}
        loadingText="Computing class report..."
        error={error}
        onRetry={loadReport}
        empty={!report || report.studentRows.length === 0}
        emptyTitle="No student report data"
        emptyDetail="No enrolled students or attendance records match the selected date range."
      >
        {report && (
          <>
            <section className="app-surface p-3 p-md-4">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <h2 className="h5 mb-0">Per-Student Summary</h2>
                <span className="fw-semibold tabular-nums">
                  Class Attendance Rate:{' '}
                  {report.classSummary.rate === null ? 'N/A' : `${report.classSummary.rate}%`}
                </span>
              </div>

              <div className="table-responsive">
                <table className="table table-striped align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Student No.</th>
                      <th scope="col">Student Name</th>
                      <th scope="col" className="text-end">Present</th>
                      <th scope="col" className="text-end">Absent</th>
                      <th scope="col" className="text-end">Late</th>
                      <th scope="col" className="text-end">Excused</th>
                      <th scope="col" className="text-end">Rate (%)</th>
                      <th scope="col">Monitoring Flag</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {report.studentRows.map((row) => (
                      <tr key={row.student_id}>
                        <td>{row.student_no}</td>
                        <td className="fw-semibold">{row.full_name}</td>
                        <td className="text-end">{row.present}</td>
                        <td className="text-end">{row.absent}</td>
                        <td className="text-end">{row.late}</td>
                        <td className="text-end">{row.excused}</td>
                        <td className="text-end fw-semibold">{row.rate === null ? 'N/A' : `${row.rate}%`}</td>
                        <td>
                          {row.needs_attention ? (
                            <div>
                              <span className="status-chip status-absent">Needs attention</span>
                              <div className="small text-secondary mt-1">{row.attention_reasons.join(', ')}</div>
                            </div>
                          ) : (
                            <span className="text-secondary small">Within threshold</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small text-secondary mt-3 mb-0">
                Early warning threshold: {report.thresholds.absentLimit} or more Absent, or{' '}
                {report.thresholds.lateLimit} or more Late in a calendar month.
              </p>
            </section>

            <div className="row g-3">
              <div className="col-12 col-lg-4">
                <SummaryTable title="Class Rate by Day" rows={report.dailyRates} periodLabel="Date" />
              </div>
              <div className="col-12 col-lg-4">
                <SummaryTable title="Class Rate by Week" rows={report.weeklyRates} periodLabel="Week" />
              </div>
              <div className="col-12 col-lg-4">
                <SummaryTable title="Class Rate by Month" rows={report.monthlyRates} periodLabel="Month" />
              </div>
            </div>
          </>
        )}
      </DataStateView>
    </div>
  );
}
