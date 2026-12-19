import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ClassCard from '../components/ClassCard';
import CreateClassModal from '../components/CreateClassModal';
import DataStateView from '../components/DataStateView';
import ProfileSummaryCard from '../components/ProfileSummaryCard';
import ToastBanner from '../components/ToastBanner';
import { fetchTeacherClassesWithStatus, getTodayIsoDate } from '../data/attendanceData';
import { createClassForTeacher } from '../data/classroomData';
import { fetchTeacherSmsLogs } from '../data/smsData';

export default function TeacherDashboardPage({ session }) {
  const teacherId = session?.roleEntity?.teacher_id;
  const [classes, setClasses] = useState([]);
  const [failedSmsCount, setFailedSmsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadDashboard = useCallback(async () => {
    if (!teacherId) return;
    setLoading(true);
    setError('');
    try {
      const [classRows, smsRows] = await Promise.all([
        fetchTeacherClassesWithStatus(teacherId),
        fetchTeacherSmsLogs(teacherId),
      ]);
      setClasses(classRows);
      setFailedSmsCount(smsRows.filter((s) => s.status === 'Failed').length);
    } catch (err) {
      setError(err.message || 'Could not load teacher dashboard.');
    } finally {
      setLoading(false);
    }
  }, [teacherId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const recordedCount = classes.filter((c) => c.recorded_today).length;

  async function handleCreateClass(payload) {
    const created = await createClassForTeacher({ ...payload, teacherId });
    await loadDashboard();
    setNotice({
      type: 'success',
      title: `Class created: ${created.class_name}`,
      message: `Share class code ${created.class_code} with your students so they can join.`,
    });
  }

  return (
    <div className="d-grid gap-4">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2">
        <div>
          <h1 className="h3 mb-1">Teacher Dashboard</h1>
          <p className="text-secondary mb-0 tabular-nums">
            Today ({getTodayIsoDate()}): {recordedCount} of {classes.length} assigned classes recorded
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary btn-touch" onClick={() => setCreateOpen(true)}>
            + Create Class
          </button>
          <Link to="/teacher/attendance" className="btn btn-outline-primary btn-touch">
            Record Attendance
          </Link>
          <Link to="/teacher/reports" className="btn btn-outline-secondary btn-touch">
            Open Reports
          </Link>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {failedSmsCount > 0 && (
        <div className="alert alert-warning d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 mb-0" role="alert">
          <span>
            <strong>Attention:</strong> {failedSmsCount} parent SMS alert(s) failed and need teacher follow-up.
          </span>
          <Link to="/teacher/sms-logs?status=Failed" className="btn btn-sm btn-outline-dark btn-touch">
            Review SMS Logs
          </Link>
        </div>
      )}

      <DataStateView
        loading={loading}
        loadingText="Loading assigned classes..."
        error={error}
        onRetry={loadDashboard}
        empty={classes.length === 0}
        emptyTitle="No classes assigned"
        emptyDetail="Ask your school ICT coordinator or registrar to assign your classes before recording attendance."
      >
        <section aria-label="My Classes">
          <h2 className="h5 mb-3">My Classes</h2>
          <div className="row g-3">
            {classes.map((cls, idx) => (
              <div className="col-12 col-md-6" key={cls.class_id}>
                <ClassCard cls={cls} index={idx} role="teacher" />
              </div>
            ))}
          </div>
        </section>
      </DataStateView>

      <ProfileSummaryCard session={session} />

      <CreateClassModal isOpen={createOpen} onClose={() => setCreateOpen(false)} onCreateClass={handleCreateClass} />
    </div>
  );
}
