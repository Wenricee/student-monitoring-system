import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AttendanceRosterList from '../components/AttendanceRosterList';
import CorrectionModal from '../components/CorrectionModal';
import DataStateView from '../components/DataStateView';
import ToastBanner from '../components/ToastBanner';
import {
  correctAttendanceRecord,
  fetchClassAttendanceForDate,
  fetchClassRoster,
  fetchTeacherClassesWithStatus,
  getDaysDifference,
  getTodayIsoDate,
  submitClassAttendance,
} from '../data/attendanceData';
import { isSupabaseConfigured } from '../data/supabaseClient';

export default function TeacherAttendancePage({ session }) {
  const teacherId = session?.roleEntity?.teacher_id;
  const [searchParams] = useSearchParams();
  const today = getTodayIsoDate();

  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState(searchParams.get('classId') || '');
  const [attendanceDate, setAttendanceDate] = useState(today);
  const [roster, setRoster] = useState([]);
  const [existingRecords, setExistingRecords] = useState([]);
  const [draftStatuses, setDraftStatuses] = useState({});
  const [draftRemarks, setDraftRemarks] = useState({});
  const [simulateSmsFailure, setSimulateSmsFailure] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [correctionTarget, setCorrectionTarget] = useState(null);

  useEffect(() => {
    if (!teacherId) return;
    fetchTeacherClassesWithStatus(teacherId)
      .then((rows) => {
        setClasses(rows);
        if (!classId && rows.length > 0) setClassId(rows[0].class_id);
      })
      .catch((err) => setError(err.message || 'Could not load classes.'));
  }, [teacherId, classId]);

  const loadClassAndDate = useCallback(async () => {
    if (!classId || !attendanceDate) return;
    if (attendanceDate > today) {
      setError('Future attendance dates are not accepted. Choose today or an earlier date.');
      setRoster([]);
      setExistingRecords([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [students, records] = await Promise.all([
        fetchClassRoster(classId),
        fetchClassAttendanceForDate(classId, attendanceDate),
      ]);
      setRoster(students);
      setExistingRecords(records);

      const nextStatuses = {};
      const nextRemarks = {};
      for (const st of students) {
        nextStatuses[st.student_id] = 'Present';
        nextRemarks[st.student_id] = '';
      }
      setDraftStatuses(nextStatuses);
      setDraftRemarks(nextRemarks);
    } catch (err) {
      setError(err.message || 'Could not load attendance data.');
    } finally {
      setLoading(false);
    }
  }, [classId, attendanceDate, today]);

  useEffect(() => {
    loadClassAndDate();
  }, [loadClassAndDate]);

  const existingByStudent = new Map(existingRecords.map((r) => [r.student_id, r]));
  const isAlreadyRecorded = existingRecords.length > 0;
  const withinCorrectionWindow = getDaysDifference(attendanceDate) <= 7;

  function handleMarkAllPresent() {
    const next = {};
    for (const st of roster) next[st.student_id] = 'Present';
    setDraftStatuses(next);
  }

  async function handleSaveAll(event) {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    setError('');
    try {
      const entries = roster.map((st) => ({
        student_id: st.student_id,
        status: draftStatuses[st.student_id] || 'Present',
        remarks: draftRemarks[st.student_id] || '',
      }));
      const { savedRecords, smsResult } = await submitClassAttendance({
        classId,
        attendanceDate,
        entries,
        teacherId,
        simulateSmsFailure,
      });
      await loadClassAndDate();
      const hasWarnings = smsResult.warnings.length > 0;
      setNotice({
        type: hasWarnings ? 'warning' : 'success',
        title: `Saved attendance for ${savedRecords.length} student(s).`,
        message: hasWarnings
          ? 'Attendance was saved, with SMS notification alerts to review:'
          : 'Any Absent or Late notifications were processed.',
        details: smsResult.warnings,
      });
    } catch (err) {
      setError(err.message || 'Could not save attendance.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCorrectionSubmit(payload) {
    const { smsResult } = await correctAttendanceRecord({
      ...payload,
      teacherId,
      simulateSmsFailure,
    });
    await loadClassAndDate();
    setNotice({
      type: smsResult.warnings.length > 0 ? 'warning' : 'success',
      title: 'Attendance correction logged.',
      message: 'Correction history has been updated.',
      details: smsResult.warnings,
    });
  }

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Student Attendance</h1>
        <p className="text-secondary mb-0">
          Record daily attendance for the whole class in one submission, or correct an entry within 7 calendar days.
        </p>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      <section className="app-surface p-3 p-md-4">
        <div className="row g-3 align-items-end">
          <div className="col-12 col-md-5">
            <label htmlFor="att-class-select" className="form-label fw-semibold">
              Class
            </label>
            <select
              id="att-class-select"
              className="form-select"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
            >
              {classes.map((c) => (
                <option key={c.class_id} value={c.class_id}>
                  {c.subject} - {c.section} ({c.schedule})
                </option>
              ))}
            </select>
          </div>
          <div className="col-12 col-md-4">
            <label htmlFor="att-date-input" className="form-label fw-semibold">
              Attendance Date
            </label>
            <input
              id="att-date-input"
              type="date"
              className="form-control tabular-nums"
              max={today}
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
            />
          </div>
          {!isAlreadyRecorded && roster.length > 0 && (
            <div className="col-12 col-md-3 d-grid">
              <button type="button" className="btn btn-outline-secondary btn-touch" onClick={handleMarkAllPresent}>
                Mark All Present
              </button>
            </div>
          )}
        </div>

        {!isSupabaseConfigured && (
          <div className="form-check mt-3">
            <input
              id="simulate-sms-fail"
              type="checkbox"
              className="form-check-input"
              checked={simulateSmsFailure}
              onChange={(e) => setSimulateSmsFailure(e.target.checked)}
            />
            <label htmlFor="simulate-sms-fail" className="form-check-label small text-secondary">
              Sandbox test option: simulate SMS gateway timeout (verifies attendance saves and retry queue starts)
            </label>
          </div>
        )}
      </section>

      <DataStateView
        loading={loading}
        loadingText="Loading class roster and attendance..."
        error={error}
        onRetry={loadClassAndDate}
        empty={roster.length === 0}
        emptyTitle="No students to display"
        emptyDetail="Select an assigned class with enrolled students and a non-future date."
      >
        <form onSubmit={handleSaveAll} className="app-surface p-3 p-md-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h2 className="h5 mb-0">
              {isAlreadyRecorded ? 'Recorded Attendance' : 'Mark Daily Attendance'} ({roster.length} students)
            </h2>
            {isAlreadyRecorded && !withinCorrectionWindow && (
              <span className="small text-secondary">7-day correction window has closed for this date.</span>
            )}
          </div>

          <AttendanceRosterList
            roster={roster}
            existingByStudent={existingByStudent}
            isAlreadyRecorded={isAlreadyRecorded}
            withinCorrectionWindow={withinCorrectionWindow}
            draftStatuses={draftStatuses}
            draftRemarks={draftRemarks}
            onStatusChange={(studentId, status) =>
              setDraftStatuses((prev) => ({ ...prev, [studentId]: status }))
            }
            onRemarksChange={(studentId, remarks) =>
              setDraftRemarks((prev) => ({ ...prev, [studentId]: remarks }))
            }
            onOpenCorrection={setCorrectionTarget}
          />

          {!isAlreadyRecorded && (
            <div className="d-flex justify-content-end mt-3">
              <button type="submit" className="btn btn-primary btn-touch px-4" disabled={saving}>
                {saving ? 'Saving Attendance...' : 'Save Class Attendance'}
              </button>
            </div>
          )}
        </form>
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
