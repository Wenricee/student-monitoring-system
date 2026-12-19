export default function ProfileSummaryCard({ session }) {
  const { profile, roleEntity, assignedClasses, linkedStudents } = session;

  return (
    <section className="app-surface p-3 p-md-4">
      <h2 className="h5 mb-3">Signed-In Profile</h2>
      <dl className="row mb-0">
        <dt className="col-sm-4 text-secondary">Full Name</dt>
        <dd className="col-sm-8">{profile.full_name}</dd>

        <dt className="col-sm-4 text-secondary">Google Email</dt>
        <dd className="col-sm-8">{profile.email}</dd>

        <dt className="col-sm-4 text-secondary">Role</dt>
        <dd className="col-sm-8 text-capitalize">{profile.role}</dd>

        {profile.role === 'teacher' && (
          <>
            <dt className="col-sm-4 text-secondary">Employee No.</dt>
            <dd className="col-sm-8 tabular-nums">{roleEntity?.employee_no || 'Not set'}</dd>
            <dt className="col-sm-4 text-secondary">Assigned Classes</dt>
            <dd className="col-sm-8">
              {assignedClasses.length === 0
                ? 'None assigned'
                : assignedClasses.map((c) => `${c.subject} (${c.section})`).join(', ')}
            </dd>
          </>
        )}

        {profile.role === 'student' && (
          <>
            <dt className="col-sm-4 text-secondary">Student No.</dt>
            <dd className="col-sm-8 tabular-nums">{roleEntity?.student_no || 'Not set'}</dd>
            <dt className="col-sm-4 text-secondary">Grade & Section</dt>
            <dd className="col-sm-8">
              {roleEntity ? `${roleEntity.grade_level} - ${roleEntity.section}` : 'Not set'}
            </dd>
          </>
        )}

        {profile.role === 'parent' && (
          <>
            <dt className="col-sm-4 text-secondary">Registered Mobile</dt>
            <dd className="col-sm-8 tabular-nums">{roleEntity?.mobile_no || 'Not set'}</dd>
            <dt className="col-sm-4 text-secondary">Linked Students</dt>
            <dd className="col-sm-8">
              {linkedStudents.length === 0
                ? 'None linked'
                : linkedStudents.map((s) => `${s.first_name} ${s.last_name} (${s.relationship})`).join(', ')}
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}
