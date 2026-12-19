const ATTENDANCE_STYLE_MAP = {
  Present: 'status-present',
  Absent: 'status-absent',
  Late: 'status-late',
  Excused: 'status-excused',
};

const SMS_STYLE_MAP = {
  Sent: 'status-present',
  Delivered: 'status-present',
  Pending: 'status-excused',
  Retrying: 'status-late',
  Failed: 'status-absent',
};

export default function StatusBadge({ value, kind = 'attendance' }) {
  const map = kind === 'sms' ? SMS_STYLE_MAP : ATTENDANCE_STYLE_MAP;
  const variantClass = map[value] || 'status-neutral';
  return <span className={`status-chip ${variantClass}`}>{value}</span>;
}
