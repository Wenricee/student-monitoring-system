import { useCallback, useEffect, useState } from 'react';
import DataStateView from '../components/DataStateView';
import { fetchParentPortalData } from '../data/portalData';

export default function ParentStudentsPage({ session }) {
  const guardianId = session?.roleEntity?.guardian_id;
  const [children, setChildren] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!guardianId) return;
    setLoading(true);
    setError('');
    try {
      const result = await fetchParentPortalData(guardianId);
      setChildren(result);
    } catch (err) {
      setError(err.message || 'Could not load linked student details.');
    } finally {
      setLoading(false);
    }
  }, [guardianId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="d-grid gap-4">
      <div>
        <h1 className="h3 mb-1">Linked Student Information</h1>
        <p className="text-secondary mb-0">Read-only student enrollment details registered by the school.</p>
      </div>

      <DataStateView
        loading={loading}
        loadingText="Loading student information..."
        error={error}
        onRetry={loadData}
        empty={children.length === 0}
        emptyTitle="No linked students"
        emptyDetail="Ask the school registrar to link your account to your child."
      >
        <div className="d-grid gap-4">
          {children.map((child) => (
            <section className="app-surface p-3 p-md-4" key={child.student.student_id}>
              <h2 className="h5 mb-3">
                {child.student.first_name} {child.student.last_name} ({child.relationship})
              </h2>
              <dl className="row mb-3">
                <dt className="col-sm-3 text-secondary">Student Number</dt>
                <dd className="col-sm-9 tabular-nums">{child.student.student_no}</dd>

                <dt className="col-sm-3 text-secondary">Grade Level</dt>
                <dd className="col-sm-9">{child.student.grade_level}</dd>

                <dt className="col-sm-3 text-secondary">Section</dt>
                <dd className="col-sm-9">{child.student.section}</dd>
              </dl>

              <h3 className="h6 mb-2">Enrolled Class List</h3>
              {child.enrolledClasses.length === 0 ? (
                <p className="text-secondary small mb-0">No classes enrolled.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-striped align-middle mb-0">
                    <thead>
                      <tr>
                        <th scope="col">Subject</th>
                        <th scope="col">Section</th>
                        <th scope="col">School Year</th>
                        <th scope="col">Schedule</th>
                      </tr>
                    </thead>
                    <tbody>
                      {child.enrolledClasses.map((cls) => (
                        <tr key={cls.class_id}>
                          <td className="fw-semibold">{cls.subject}</td>
                          <td>{cls.section}</td>
                          <td className="tabular-nums">{cls.school_year}</td>
                          <td>{cls.schedule}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      </DataStateView>
    </div>
  );
}
