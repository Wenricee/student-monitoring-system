import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DataStateView from '../components/DataStateView';
import LinkStudentModal from '../components/LinkStudentModal';
import ProfileSummaryCard from '../components/ProfileSummaryCard';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import { getTodayIsoDate } from '../data/attendanceData';
import { requestLinkByStudentNo } from '../data/linkingData';
import { fetchParentPendingLinks, fetchParentPortalData, fetchParentSmsNotifications } from '../data/portalData';

export default function ParentDashboardPage({ session }) {
  const guardianId = session?.roleEntity?.guardian_id;
  const mobileNo = session?.roleEntity?.mobile_no;
  const [children, setChildren] = useState([]);
  const [pendingLinks, setPendingLinks] = useState([]);
  const [smsLogs, setSmsLogs] = useState([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!guardianId) return;
    setLoading(true);
    setError('');
    try {
      const [result, pending, logs] = await Promise.all([
        fetchParentPortalData(guardianId),
        fetchParentPendingLinks(guardianId),
        fetchParentSmsNotifications(guardianId),
      ]);
      setChildren(result);
      setPendingLinks(pending);
      setSmsLogs(logs);
    } catch (err) {
      setError(err.message || 'Could not load parent dashboard.');
    } finally {
      setLoading(false);
    }
  }, [guardianId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleLinkStudent(studentNo, relationship) {
    await requestLinkByStudentNo(studentNo, guardianId, relationship);
    await loadData();
    setNotice({
      type: 'success',
      title: 'Your request has been submitted and is awaiting approval.',
      message: 'Once approved by the student or administrator, their classes and attendance will appear here.',
    });
  }

  return (
    <div className="d-grid gap-4">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
        <div>
          <h1 className="h3 mb-1">Parent / Guardian Dashboard</h1>
          <p className="text-secondary mb-0 tabular-nums">Today ({getTodayIsoDate()}) attendance overview</p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary btn-touch" onClick={() => setLinkOpen(true)}>
            + Link Student
          </button>
          <Link to="/parent/monitoring" className="btn btn-outline-primary btn-touch">
            Attendance Monitoring
          </Link>
          <Link to="/parent/contact" className="btn btn-outline-secondary btn-touch">
            Update Mobile Number
          </Link>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {pendingLinks.length > 0 && (
        <section className="app-surface p-3 p-md-4" aria-label="Pending Link Requests">
          <h2 className="h6 mb-2">Pending Link Requests ({pendingLinks.length})</h2>
          <p className="small text-secondary mb-2">
            Waiting for approval from the student or school administrator:
          </p>
          <ul className="list-group list-group-flush">
            {pendingLinks.map((req) => (
              <li key={req.link_id} className="list-group-item px-0 d-flex justify-content-between align-items-center">
                <span>
                  <strong>{req.student_name}</strong> ({req.student_no}) - {req.relationship}
                </span>
                <span className="status-chip status-late">Pending Approval</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!mobileNo && (
        <div className="alert alert-warning d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 mb-0" role="alert">
          <span>
            <strong>Action needed:</strong> Add your Philippine mobile number so you receive SMS alerts when your
            child is Absent or Late.
          </span>
          <Link to="/parent/contact" className="btn btn-sm btn-outline-dark btn-touch">
            Add Mobile Number
          </Link>
        </div>
      )}

      <DataStateView
        loading={loading}
        loadingText="Loading linked students..."
        error={error}
        onRetry={loadData}
        empty={children.length === 0}
        emptyTitle="No linked students"
        emptyDetail="Ask the school registrar or ICT coordinator to link your guardian account to your child."
      >
        <section aria-label="Linked students today">
          <h2 className="h5 mb-3">Linked Students Today</h2>
          <div className="row g-3">
            {children.map((child) => (
              <div className="col-12 col-md-6" key={child.student.student_id}>
                <div className="app-surface p-3 p-md-4 h-100 d-flex flex-column justify-content-between gap-3">
                  <div>
                    <h3 className="h5 mb-1">
                      {child.student.first_name} {child.student.last_name}
                    </h3>
                    <p className="text-secondary small mb-3 tabular-nums">
                      {child.student.grade_level} - {child.student.section} | Student No. {child.student.student_no}
                    </p>

                    {child.todayRecords.length === 0 ? (
                      <p className="text-secondary small mb-0">No attendance recorded for today yet.</p>
                    ) : (
                      <ul className="list-group list-group-flush">
                        {child.todayRecords.map((rec) => (
                          <li
                            key={rec.attendance_id}
                            className="list-group-item px-0 d-flex justify-content-between align-items-center"
                          >
                            <span>{rec.class_label}</span>
                            <StatusBadge value={rec.status} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="d-flex justify-content-between align-items-center border-top pt-2 small">
                    <span className="text-secondary tabular-nums">
                      This month rate:{' '}
                      <strong>
                        {child.currentMonthSummary.rate === null ? 'N/A' : `${child.currentMonthSummary.rate}%`}
                      </strong>
                    </span>
                    <Link to="/parent/monitoring" className="fw-semibold">
                      View Details
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </DataStateView>

      {children.length > 0 && (
        <section aria-label="My Children's Classes">
          <h2 className="h5 mb-3">My Children&apos;s Classes</h2>
          <div className="d-grid gap-4">
            {children.map((child) => (
              <div className="app-surface p-3 p-md-4" key={`classes-${child.student.student_id}`}>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                  <div>
                    <h3 className="h5 mb-0">
                      {child.student.first_name} {child.student.last_name}
                    </h3>
                    <div className="small text-secondary tabular-nums">
                      Student ID: {child.student.student_no} | {child.student.grade_level} - {child.student.section}
                    </div>
                  </div>
                  <Link to="/parent/monitoring" className="btn btn-sm btn-outline-primary btn-touch">
                    Attendance History
                  </Link>
                </div>

                {child.enrolledClasses.length === 0 ? (
                  <p className="text-secondary small mb-0">No enrolled classes found for this student.</p>
                ) : (
                  <div className="row g-3">
                    {child.enrolledClasses.map((cls) => (
                      <div className="col-12 col-md-6" key={cls.class_id}>
                        <div className="border rounded p-3 h-100 bg-light">
                          <div className="fw-semibold">{cls.class_name || cls.subject}</div>
                          <div className="small text-secondary mb-2">
                            {cls.subject} | Section {cls.section} | {cls.school_year}
                          </div>
                          <div className="small mb-1">
                            Teacher: <strong>{cls.teacher_name || 'Assigned Teacher'}</strong>
                          </div>
                          <div className="small text-secondary tabular-nums">
                            Attendance Rate:{' '}
                            <strong>
                              {cls.attendanceSummary?.rate === null || cls.attendanceSummary?.rate === undefined
                                ? 'N/A'
                                : `${cls.attendanceSummary.rate}%`}
                            </strong>
                            {cls.attendanceSummary
                              ? ` (P: ${cls.attendanceSummary.present}, A: ${cls.attendanceSummary.absent}, L: ${cls.attendanceSummary.late})`
                              : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="app-surface p-3 p-md-4">
        <h2 className="h5 mb-3">Recent SMS Notifications</h2>
        {smsLogs.length === 0 ? (
          <p className="text-secondary small mb-0">No SMS notifications sent to your number yet.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {smsLogs.slice(0, 5).map((log) => (
              <li key={log.sms_id} className="list-group-item px-0 d-flex justify-content-between align-items-start gap-2">
                <div className="small">
                  <div>{log.message_body}</div>
                  <div className="text-secondary tabular-nums">{new Date(log.created_at).toLocaleString()}</div>
                </div>
                <StatusBadge value={log.status} kind="sms" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <ProfileSummaryCard session={session} />

      <LinkStudentModal isOpen={linkOpen} onClose={() => setLinkOpen(false)} onLinkStudent={handleLinkStudent} />
    </div>
  );
}
