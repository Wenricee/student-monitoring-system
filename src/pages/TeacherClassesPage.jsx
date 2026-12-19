import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DataStateView from '../components/DataStateView';
import { fetchClassRoster, fetchTeacherClassesWithStatus } from '../data/attendanceData';

export default function TeacherClassesPage({ session }) {
  const teacherId = session?.roleEntity?.teacher_id;
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [roster, setRoster] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [error, setError] = useState('');

  const loadClasses = useCallback(async () => {
    if (!teacherId) return;
    setLoadingClasses(true);
    setError('');
    try {
      const rows = await fetchTeacherClassesWithStatus(teacherId);
      setClasses(rows);
      if (rows.length > 0 && !selectedClassId) {
        setSelectedClassId(rows[0].class_id);
      }
    } catch (err) {
      setError(err.message || 'Could not load classes.');
    } finally {
      setLoadingClasses(false);
    }
  }, [teacherId, selectedClassId]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    if (!selectedClassId) return;
    let active = true;
    setLoadingRoster(true);
    fetchClassRoster(selectedClassId)
      .then((students) => {
        if (active) setRoster(students);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load student roster.');
      })
      .finally(() => {
        if (active) setLoadingRoster(false);
      });
    return () => {
      active = false;
    };
  }, [selectedClassId]);

  const selectedClass = classes.find((c) => c.class_id === selectedClassId);

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Assigned Classes and Student Rosters</h1>
        <p className="text-secondary mb-0">
          Select a class to inspect its enrolled students before recording attendance.
        </p>
      </div>

      <DataStateView
        loading={loadingClasses}
        loadingText="Loading assigned classes..."
        error={error}
        onRetry={loadClasses}
        empty={classes.length === 0}
        emptyTitle="No classes assigned"
        emptyDetail="Contact your school registrar or ICT coordinator to load class assignments."
      >
        <section className="app-surface p-3 p-md-4">
          <h2 className="h5 mb-3">Assigned Classes</h2>
          <div className="table-responsive">
            <table className="table table-striped align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col">Section</th>
                  <th scope="col">School Year</th>
                  <th scope="col">Schedule</th>
                  <th scope="col" className="text-end">Students</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((cls) => (
                  <tr key={cls.class_id} className={cls.class_id === selectedClassId ? 'table-primary' : ''}>
                    <td className="fw-semibold">{cls.subject}</td>
                    <td>{cls.section}</td>
                    <td className="tabular-nums">{cls.school_year}</td>
                    <td>{cls.schedule}</td>
                    <td className="text-end tabular-nums">{cls.student_count}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary btn-touch"
                        onClick={() => setSelectedClassId(cls.class_id)}
                      >
                        View Roster
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {selectedClass && (
          <section className="app-surface p-3 p-md-4">
            <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2 mb-3">
              <div>
                <h2 className="h5 mb-0">
                  Enrolled Students: {selectedClass.subject} ({selectedClass.section})
                </h2>
              </div>
              <Link to={`/teacher/attendance?classId=${selectedClass.class_id}`} className="btn btn-primary btn-touch">
                Record Attendance for Class
              </Link>
            </div>

            <DataStateView
              loading={loadingRoster}
              loadingText="Loading student list..."
              empty={roster.length === 0}
              emptyTitle="No enrolled students"
              emptyDetail="No students are currently enrolled in this class."
            >
              <div className="table-responsive">
                <table className="table table-striped align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Student No.</th>
                      <th scope="col">Full Name</th>
                      <th scope="col">Grade Level</th>
                      <th scope="col">Section</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.map((st) => (
                      <tr key={st.student_id}>
                        <td className="tabular-nums">{st.student_no}</td>
                        <td className="fw-semibold">
                          {st.last_name}, {st.first_name}
                        </td>
                        <td>{st.grade_level}</td>
                        <td>{st.section}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </DataStateView>
          </section>
        )}
      </DataStateView>
    </div>
  );
}
