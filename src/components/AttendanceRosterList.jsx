import AttendanceChoiceGroup from './AttendanceChoiceGroup';
import StatusBadge from './StatusBadge';

export default function AttendanceRosterList({
  roster,
  existingByStudent,
  isAlreadyRecorded,
  withinCorrectionWindow,
  draftStatuses,
  draftRemarks,
  onStatusChange,
  onRemarksChange,
  onOpenCorrection,
}) {
  return (
    <>
      <div className="desktop-table-wrap table-responsive">
        <table className="table table-striped align-middle">
          <thead>
            <tr>
              <th scope="col">Student No.</th>
              <th scope="col">Student Name</th>
              <th scope="col">Status</th>
              <th scope="col">{isAlreadyRecorded ? 'Remarks / Correction' : 'Optional Remarks'}</th>
            </tr>
          </thead>
          <tbody>
            {roster.map((st) => {
              const fullName = `${st.last_name}, ${st.first_name}`;
              const existing = existingByStudent.get(st.student_id);
              return (
                <tr key={st.student_id}>
                  <td className="tabular-nums">{st.student_no}</td>
                  <td className="fw-semibold">{fullName}</td>
                  <td>
                    {existing ? (
                      <StatusBadge value={existing.status} />
                    ) : (
                      <AttendanceChoiceGroup
                        studentName={fullName}
                        selectedStatus={draftStatuses[st.student_id] || 'Present'}
                        onSelect={(status) => onStatusChange(st.student_id, status)}
                      />
                    )}
                  </td>
                  <td>
                    {existing ? (
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="small text-secondary">{existing.remarks || 'No remarks'}</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary btn-touch"
                          disabled={!withinCorrectionWindow}
                          onClick={() =>
                            onOpenCorrection({
                              ...existing,
                              student_name: `${st.first_name} ${st.last_name}`,
                            })
                          }
                        >
                          Correct
                        </button>
                      </div>
                    ) : (
                      <input
                        type="text"
                        aria-label={`Remarks for ${fullName}`}
                        className="form-control"
                        value={draftRemarks[st.student_id] || ''}
                        onChange={(e) => onRemarksChange(st.student_id, e.target.value)}
                        placeholder="Optional note"
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mobile-card-list d-grid gap-3">
        {roster.map((st) => {
          const fullName = `${st.last_name}, ${st.first_name}`;
          const existing = existingByStudent.get(st.student_id);
          return (
            <div className="border rounded p-3 bg-light" key={st.student_id}>
              <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <div className="fw-semibold">{fullName}</div>
                  <div className="small text-secondary tabular-nums">{st.student_no}</div>
                </div>
                {existing && <StatusBadge value={existing.status} />}
              </div>
              {existing ? (
                <div className="d-flex justify-content-between align-items-center gap-2 mt-2">
                  <span className="small text-secondary">{existing.remarks || 'No remarks'}</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary btn-touch"
                    disabled={!withinCorrectionWindow}
                    onClick={() =>
                      onOpenCorrection({
                        ...existing,
                        student_name: `${st.first_name} ${st.last_name}`,
                      })
                    }
                  >
                    Correct
                  </button>
                </div>
              ) : (
                <div className="d-grid gap-2">
                  <AttendanceChoiceGroup
                    studentName={fullName}
                    selectedStatus={draftStatuses[st.student_id] || 'Present'}
                    onSelect={(status) => onStatusChange(st.student_id, status)}
                  />
                  <input
                    type="text"
                    aria-label={`Remarks for ${fullName}`}
                    className="form-control"
                    value={draftRemarks[st.student_id] || ''}
                    onChange={(e) => onRemarksChange(st.student_id, e.target.value)}
                    placeholder="Optional note"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
