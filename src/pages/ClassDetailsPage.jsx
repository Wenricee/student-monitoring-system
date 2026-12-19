import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ConfirmModal from '../components/ConfirmModal';
import DataStateView from '../components/DataStateView';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import { fetchClassAttendanceForDate, getTodayIsoDate } from '../data/attendanceData';
import {
  addClassworkItem,
  fetchClassDetailsBundle,
  postClassAnnouncement,
  regenerateClassCode,
  removeStudentFromClass,
} from '../data/classroomData';

const TABS = ['Stream', 'Classwork', 'People', 'Attendance'];

export default function ClassDetailsPage({ session }) {
  const { classId } = useParams();
  const role = session?.profile?.role;
  const isTeacher = role === 'teacher';
  const teacherId = session?.roleEntity?.teacher_id;
  const studentId = session?.roleEntity?.student_id;

  const [activeTab, setActiveTab] = useState('Stream');
  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const [announcementText, setAnnouncementText] = useState('');
  const [workTitle, setWorkTitle] = useState('');
  const [workType, setWorkType] = useState('Activity');
  const [workInstructions, setWorkInstructions] = useState('');
  const [workDue, setWorkDue] = useState('');
  const [attDate, setAttDate] = useState(getTodayIsoDate());
  const [attRecords, setAttRecords] = useState([]);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadBundle = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchClassDetailsBundle(classId);
      setBundle(data);
    } catch (err) {
      setError(err.message || 'Could not load class details.');
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    loadBundle();
  }, [loadBundle]);

  useEffect(() => {
    if (activeTab !== 'Attendance' || !classId || !attDate) return;
    fetchClassAttendanceForDate(classId, attDate)
      .then((rows) => {
        setAttRecords(isTeacher ? rows : rows.filter((r) => r.student_id === studentId));
      })
      .catch(() => setAttRecords([]));
  }, [activeTab, classId, attDate, isTeacher, studentId]);

  async function handlePostAnnouncement(e) {
    e.preventDefault();
    if (!announcementText.trim()) return;
    setBusy(true);
    try {
      await postClassAnnouncement({
        classId,
        teacherId,
        teacherName: session.profile.full_name,
        content: announcementText,
      });
      setAnnouncementText('');
      await loadBundle();
      setNotice({ type: 'success', message: 'Announcement posted to Stream.' });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddClasswork(e) {
    e.preventDefault();
    if (!workTitle.trim()) return;
    setBusy(true);
    try {
      await addClassworkItem({
        classId,
        teacherId,
        title: workTitle,
        instructions: workInstructions,
        itemType: workType,
        dueDate: workDue,
      });
      setWorkTitle('');
      setWorkInstructions('');
      setWorkDue('');
      await loadBundle();
      setNotice({ type: 'success', message: 'Classwork item added.' });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyCode() {
    if (!bundle?.classInfo?.class_code) return;
    await navigator.clipboard.writeText(bundle.classInfo.class_code);
    setNotice({ type: 'info', message: `Copied class code: ${bundle.classInfo.class_code}` });
  }

  async function handleRegenerateCode() {
    setBusy(true);
    try {
      const nextCode = await regenerateClassCode(classId, teacherId);
      await loadBundle();
      setNotice({ type: 'success', message: `New class code generated: ${nextCode}` });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRemove() {
    if (!removeTarget) return;
    setBusy(true);
    try {
      await removeStudentFromClass(classId, removeTarget.student_id);
      setRemoveTarget(null);
      await loadBundle();
      setNotice({ type: 'success', message: 'Student removed from class.' });
    } catch (err) {
      setNotice({ type: 'error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  const studentNameMap = new Map(
    (bundle?.students || []).map((s) => [s.student_id, `${s.first_name} ${s.last_name}`])
  );

  return (
    <div className="d-grid gap-4">
      <DataStateView loading={loading} error={error} onRetry={loadBundle} empty={!bundle} emptyTitle="Class not found">
        {bundle && (
          <>
            <div className="app-surface overflow-hidden">
              <div className="p-4 text-white" style={{ backgroundColor: '#800000' }}>
                <h1 className="h3 mb-1">{bundle.classInfo.class_name || bundle.classInfo.subject}</h1>
                <p className="mb-0 small opacity-90">
                  {bundle.classInfo.subject} | Section {bundle.classInfo.section} | {bundle.classInfo.teacher_name}
                  {bundle.classInfo.room_number ? ` | ${bundle.classInfo.room_number}` : ''}
                </p>
              </div>
              <ul className="nav nav-tabs px-3 pt-2 bg-white" role="tablist">
                {TABS.map((tab) => (
                  <li className="nav-item" key={tab}>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab}
                      className={`nav-link btn-touch ${activeTab === tab ? 'active fw-semibold' : 'text-secondary'}`}
                      onClick={() => setActiveTab(tab)}
                    >
                      {tab}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

            {activeTab === 'Stream' && (
              <div className="d-grid gap-3">
                {isTeacher && (
                  <form onSubmit={handlePostAnnouncement} className="app-surface p-3 p-md-4">
                    <label htmlFor="ann-input" className="form-label fw-semibold">
                      Post an announcement to your class
                    </label>
                    <textarea
                      id="ann-input"
                      className="form-control mb-2"
                      rows={2}
                      value={announcementText}
                      onChange={(e) => setAnnouncementText(e.target.value)}
                      placeholder="Share an update or reminder with your students..."
                    />
                    <button type="submit" className="btn btn-primary btn-touch" disabled={busy || !announcementText.trim()}>
                      Post Announcement
                    </button>
                  </form>
                )}

                {bundle.announcements.length === 0 ? (
                  <div className="app-surface p-4 text-secondary">No announcements posted yet.</div>
                ) : (
                  bundle.announcements.map((ann) => (
                    <article className="app-surface p-3 p-md-4" key={ann.announcement_id}>
                      <div className="d-flex justify-content-between align-items-center mb-2 small text-secondary">
                        <strong className="text-dark">{ann.teacher_name}</strong>
                        <span className="tabular-nums">{new Date(ann.created_at).toLocaleString()}</span>
                      </div>
                      <p className="mb-0">{ann.content}</p>
                    </article>
                  ))
                )}
              </div>
            )}

            {activeTab === 'Classwork' && (
              <div className="d-grid gap-3">
                {isTeacher && (
                  <form onSubmit={handleAddClasswork} className="app-surface p-3 p-md-4">
                    <h2 className="h5 mb-3">Add Classwork</h2>
                    <div className="row g-2 mb-2">
                      <div className="col-12 col-md-6">
                        <input
                          type="text"
                          className="form-control"
                          value={workTitle}
                          onChange={(e) => setWorkTitle(e.target.value)}
                          placeholder="Activity or material title"
                          aria-label="Classwork title"
                        />
                      </div>
                      <div className="col-6 col-md-3">
                        <select className="form-select" value={workType} onChange={(e) => setWorkType(e.target.value)} aria-label="Classwork type">
                          <option value="Activity">Activity</option>
                          <option value="Assignment">Assignment</option>
                          <option value="Material">Material</option>
                        </select>
                      </div>
                      <div className="col-6 col-md-3">
                        <input type="date" className="form-control" value={workDue} onChange={(e) => setWorkDue(e.target.value)} aria-label="Due date" />
                      </div>
                    </div>
                    <textarea
                      className="form-control mb-2"
                      rows={2}
                      value={workInstructions}
                      onChange={(e) => setWorkInstructions(e.target.value)}
                      placeholder="Optional instructions"
                      aria-label="Classwork instructions"
                    />
                    <button type="submit" className="btn btn-primary btn-touch" disabled={busy || !workTitle.trim()}>
                      Add Classwork
                    </button>
                  </form>
                )}

                {bundle.classwork.length === 0 ? (
                  <div className="app-surface p-4 text-secondary">No classwork or materials posted yet.</div>
                ) : (
                  bundle.classwork.map((item) => (
                    <article className="app-surface p-3 p-md-4" key={item.work_id}>
                      <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                        <h3 className="h6 mb-0">{item.title}</h3>
                        <span className="badge text-bg-light border">{item.item_type}</span>
                      </div>
                      {item.instructions && <p className="small text-secondary mb-1">{item.instructions}</p>}
                      {item.due_date && <div className="small text-secondary tabular-nums">Due: {item.due_date}</div>}
                    </article>
                  ))
                )}
              </div>
            )}

            {activeTab === 'People' && (
              <div className="d-grid gap-3">
                {isTeacher && (
                  <section className="app-surface p-3 p-md-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
                    <div>
                      <div className="small text-secondary">Class Code (share with students to join)</div>
                      <div className="h4 mb-0 tabular-nums text-primary">{bundle.classInfo.class_code}</div>
                    </div>
                    <div className="d-flex flex-wrap gap-2">
                      <button type="button" className="btn btn-outline-primary btn-touch" onClick={handleCopyCode}>
                        Copy Code
                      </button>
                      <button type="button" className="btn btn-outline-secondary btn-touch" onClick={handleRegenerateCode} disabled={busy}>
                        Regenerate Code
                      </button>
                    </div>
                  </section>
                )}

                <section className="app-surface p-3 p-md-4">
                  <h2 className="h5 mb-3">Enrolled Students ({bundle.students.length})</h2>
                  {bundle.students.length === 0 ? (
                    <p className="text-secondary mb-0">No students enrolled yet.</p>
                  ) : (
                    <div className="table-responsive">
                      <table className="table table-striped align-middle mb-0">
                        <thead>
                          <tr>
                            <th scope="col">Name</th>
                            <th scope="col">Email</th>
                            <th scope="col">Status</th>
                            {isTeacher && <th scope="col">Action</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {bundle.students.map((st) => (
                            <tr key={st.student_id}>
                              <td className="fw-semibold">{st.first_name} {st.last_name}</td>
                              <td className="small">{st.email}</td>
                              <td className="text-capitalize">{st.enrollment_status}</td>
                              {isTeacher && (
                                <td>
                                  <button type="button" className="btn btn-sm btn-outline-danger btn-touch" onClick={() => setRemoveTarget(st)}>
                                    Remove
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'Attendance' && (
              <section className="app-surface p-3 p-md-4">
                <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
                  <div>
                    <label htmlFor="cd-att-date" className="form-label fw-semibold">Filter by Date</label>
                    <input id="cd-att-date" type="date" className="form-control tabular-nums" value={attDate} onChange={(e) => setAttDate(e.target.value)} />
                  </div>
                  {isTeacher && (
                    <Link to={`/teacher/attendance?classId=${classId}`} className="btn btn-primary btn-touch">
                      Record / Correct Attendance
                    </Link>
                  )}
                </div>

                {attRecords.length === 0 ? (
                  <p className="text-secondary mb-0">No attendance recorded for {attDate}.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-striped align-middle mb-0">
                      <thead>
                        <tr>
                          <th scope="col">Student</th>
                          <th scope="col">Status</th>
                          <th scope="col">Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attRecords.map((rec) => (
                          <tr key={rec.attendance_id}>
                            <td className="fw-semibold">{studentNameMap.get(rec.student_id) || 'Student'}</td>
                            <td><StatusBadge value={rec.status} /></td>
                            <td className="small text-secondary">{rec.remarks || 'None'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </DataStateView>

      <ConfirmModal
        isOpen={Boolean(removeTarget)}
        title="Remove Student from Class"
        confirmLabel="Remove Student"
        confirmVariant="danger"
        busy={busy}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveTarget(null)}
      >
        <p className="mb-0">
          Remove <strong>{removeTarget?.first_name} {removeTarget?.last_name}</strong> from this class? Existing attendance records will be preserved.
        </p>
      </ConfirmModal>
    </div>
  );
}
