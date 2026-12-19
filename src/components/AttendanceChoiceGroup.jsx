
import { ATTENDANCE_STATUSES } from '../data/attendanceData';

const CHOICE_CLASS = {
  Present: 'choice-present',
  Absent: 'choice-absent',
  Late: 'choice-late',
  Excused: 'choice-excused',
};

export default function AttendanceChoiceGroup({ studentName, selectedStatus, disabled = false, onSelect }) {
  return (
    <div className="attendance-choice-group" role="group" aria-label={`Attendance status for ${studentName}`}>
      {ATTENDANCE_STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          className={`attendance-choice-btn ${CHOICE_CLASS[status]}`}
          aria-pressed={selectedStatus === status}
          disabled={disabled}
          onClick={() => onSelect(status)}
        >
          {status}
        </button>
      ))}
    </div>
  );
}
