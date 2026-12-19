import { Link } from 'react-router-dom';

const HEADER_COLORS = ['#800000', '#1b4370', '#14532d', '#4c1d95'];

export default function ClassCard({ cls, index = 0, role }) {
  const headerBg = HEADER_COLORS[index % HEADER_COLORS.length];
  const detailPath = role === 'teacher' ? `/teacher/classes/${cls.class_id}` : `/student/classes/${cls.class_id}`;

  return (
    <div className="app-surface overflow-hidden h-100 d-flex flex-column">
      <div className="p-3 text-white" style={{ backgroundColor: headerBg }}>
        <h3 className="h5 mb-1 text-truncate">{cls.class_name || `${cls.subject} - ${cls.section}`}</h3>
        <div className="small opacity-90">
          {cls.subject} | Section {cls.section}
        </div>
      </div>

      <div className="p-3 flex-grow-1 d-flex flex-column justify-content-between gap-2">
        <div>
          {cls.description && <p className="small text-secondary mb-2">{cls.description}</p>}
          <div className="small tabular-nums">
            {role === 'teacher' ? (
              <div>
                Class Code: <strong className="text-primary">{cls.class_code || 'N/A'}</strong>
              </div>
            ) : (
              <div>
                Teacher: <strong>{cls.teacher_name || 'Assigned Teacher'}</strong>
              </div>
            )}
            <div>Enrolled Students: {cls.student_count ?? 0}</div>
            {cls.created_at && (
              <div className="text-secondary">Created: {new Date(cls.created_at).toLocaleDateString()}</div>
            )}
          </div>
        </div>

        <div className="pt-2 border-top d-flex flex-wrap gap-2">
          <Link to={detailPath} className="btn btn-sm btn-primary btn-touch">
            Open Class
          </Link>
          {role === 'teacher' && (
            <Link to={`/teacher/attendance?classId=${cls.class_id}`} className="btn btn-sm btn-outline-secondary btn-touch">
              Take Attendance
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
