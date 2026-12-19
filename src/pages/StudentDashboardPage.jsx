import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ClassCard from '../components/ClassCard';
import DataStateView from '../components/DataStateView';
import JoinClassModal from '../components/JoinClassModal';
import ProfileSummaryCard from '../components/ProfileSummaryCard';
import StatusBadge from '../components/StatusBadge';
import StudentParentConnection from '../components/StudentParentConnection';
import ToastBanner from '../components/ToastBanner';
import { getTodayIsoDate } from '../data/attendanceData';
import { fetchStudentJoinedClasses, joinClassByCode } from '../data/classroomData';
import { fetchStudentPortalData } from '../data/portalData';

export default function StudentDashboardPage({ session }) {
  const studentId = session?.roleEntity?.student_id;
  const role = session?.profile?.role;
  const [data, setData] = useState(null);
  const [joinedClasses, setJoinedClasses] = useState([]);
  const [joinOpen, setJoinOpen] = useState(false);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError('');
    try {
      const [result, classes] = await Promise.all([
        fetchStudentPortalData(studentId),
        fetchStudentJoinedClasses(studentId),
      ]);
      setData(result);
      setJoinedClasses(classes);
    } catch (err) {
      setError(err.message || 'Could not load student dashboard.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleJoinClass(code) {
    const joined = await joinClassByCode(code, studentId, role);
    await loadData();
    setNotice({
      type: 'success',
      title: `Joined ${joined.class_name || joined.subject}.`,
      message: 'You are now enrolled in this class.',
    });
  }

  return (
    <div className="d-grid gap-4">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
        <div>
          <h1 className="h3 mb-1">Student Dashboard</h1>
          <p className="text-secondary mb-0 tabular-nums">Today ({getTodayIsoDate()}) and current month summary</p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary btn-touch" onClick={() => setJoinOpen(true)}>
            + Join Class
          </button>
          <Link to="/student/records" className="btn btn-outline-primary btn-touch">
            View Attendance Records
          </Link>
          <Link to="/student/summaries" className="btn btn-outline-secondary btn-touch">
            View Summaries
          </Link>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      <DataStateView
        loading={loading}
        loadingText="Loading your attendance summary..."
        error={error}
        onRetry={loadData}
        empty={!data}
        emptyTitle="No student profile data"
        emptyDetail="Your student enrollment details are not loaded yet."
      >
        {data && (
          <div className="row g-3">
            <div className="col-12 col-lg-6">
              <section className="app-surface p-3 p-md-4 h-100">
                <h2 className="h5 mb-3">Today's Status</h2>
                {data.todayRecords.length === 0 ? (
                  <p className="text-secondary mb-0">
                    No attendance has been recorded for your classes today yet.
                  </p>
                ) : (
                  <ul className="list-group list-group-flush">
                    {data.todayRecords.map((rec) => (
                      <li
                        key={rec.attendance_id}
                        className="list-group-item px-0 d-flex justify-content-between align-items-center gap-2"
                      >
                        <div>
                          <div className="fw-semibold">{rec.class_label}</div>
                          {rec.remarks && <div className="small text-secondary">{rec.remarks}</div>}
                        </div>
                        <StatusBadge value={rec.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="col-12 col-lg-6">
              <section className="app-surface p-3 p-md-4 h-100">
                <h2 className="h5 mb-3">Current Month Summary</h2>
                <div className="row g-2 tabular-nums">
                  <div className="col-6">
                    <div className="border rounded p-2 bg-light">
                      <div className="small text-secondary">Present</div>
                      <div className="h4 mb-0">{data.currentMonthSummary.present}</div>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="border rounded p-2 bg-light">
                      <div className="small text-secondary">Absent</div>
                      <div className="h4 mb-0">{data.currentMonthSummary.absent}</div>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="border rounded p-2 bg-light">
                      <div className="small text-secondary">Late</div>
                      <div className="h4 mb-0">{data.currentMonthSummary.late}</div>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className="border rounded p-2 bg-light">
                      <div className="small text-secondary">Attendance Rate</div>
                      <div className="h4 mb-0">
                        {data.currentMonthSummary.rate === null ? 'N/A' : `${data.currentMonthSummary.rate}%`}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </DataStateView>

      <section aria-label="My Classes">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h2 className="h5 mb-0">My Classes ({joinedClasses.length})</h2>
        </div>
        {joinedClasses.length === 0 ? (
          <div className="app-surface p-4 text-secondary">
            You have not joined any classes yet. Click <strong>+ Join Class</strong> and enter your teacher&apos;s class code.
          </div>
        ) : (
          <div className="row g-3">
            {joinedClasses.map((cls, idx) => (
              <div className="col-12 col-md-6" key={cls.class_id}>
                <ClassCard cls={cls} index={idx} role="student" />
              </div>
            ))}
          </div>
        )}
      </section>

      <StudentParentConnection
        studentId={studentId}
        studentNo={session?.roleEntity?.student_no}
        profileId={session?.profile?.profile_id}
      />

      <ProfileSummaryCard session={session} />

      <JoinClassModal isOpen={joinOpen} onClose={() => setJoinOpen(false)} onJoinClass={handleJoinClass} />
    </div>
  );
}
