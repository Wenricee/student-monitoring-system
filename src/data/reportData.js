import { supabase, isSupabaseConfigured } from './supabaseClient';
import { readLocalDb } from './localStore';

// SRS Section 1.4 formula: (Present + Late) / (Total recorded class days - Excused days) * 100
export function calculateAttendanceRate(presentCount, lateCount, totalCount, excusedCount) {
  const denominator = totalCount - excusedCount;
  if (denominator <= 0) return null;
  return Number((((presentCount + lateCount) / denominator) * 100).toFixed(1));
}

export function summarizeAttendanceRecords(records) {
  const counts = { present: 0, absent: 0, late: 0, excused: 0, total: records.length };
  for (const r of records) {
    if (r.status === 'Present') counts.present += 1;
    else if (r.status === 'Absent') counts.absent += 1;
    else if (r.status === 'Late') counts.late += 1;
    else if (r.status === 'Excused') counts.excused += 1;
  }
  const rate = calculateAttendanceRate(counts.present, counts.late, counts.total, counts.excused);
  return { ...counts, rate };
}

function getIsoWeekKey(dateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(date);
  monday.setDate(date.getDate() + diffToMonday);
  return `Week of ${monday.toISOString().slice(0, 10)}`;
}

export function groupSummariesByPeriod(records, periodType = 'monthly') {
  const groups = new Map();
  for (const rec of records) {
    let key = rec.attendance_date;
    if (periodType === 'weekly') key = getIsoWeekKey(rec.attendance_date);
    else if (periodType === 'monthly') key = rec.attendance_date.slice(0, 7);

    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(rec);
  }

  return Array.from(groups.entries())
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([period, items]) => ({ period, ...summarizeAttendanceRecords(items) }));
}

export async function generateClassAttendanceReport({ classId, startDate, endDate }) {
  let roster = [];
  let records = [];
  let settings = { absent_alert_threshold: 3, late_alert_threshold: 5 };

  if (isSupabaseConfigured) {
    const [{ data: enrolled }, { data: recs }, { data: setRow }] = await Promise.all([
      supabase
        .from('class_enrollments')
        .select('students(student_id, student_no, first_name, last_name)')
        .eq('class_id', classId),
      supabase
        .from('attendance_records')
        .select('attendance_id, student_id, attendance_date, status')
        .eq('class_id', classId)
        .gte('attendance_date', startDate)
        .lte('attendance_date', endDate),
      supabase.from('attendance_settings').select('absent_alert_threshold, late_alert_threshold').limit(1).single(),
    ]);
    roster = (enrolled || []).map((e) => e.students);
    records = recs || [];
    if (setRow) settings = setRow;
  } else {
    const db = readLocalDb();
    const enrolledIds = new Set(db.class_enrollments.filter((e) => e.class_id === classId).map((e) => e.student_id));
    roster = db.students.filter((s) => enrolledIds.has(s.student_id));
    records = db.attendance_records.filter(
      (r) => r.class_id === classId && r.attendance_date >= startDate && r.attendance_date <= endDate
    );
    if (db.settings) settings = db.settings;
  }

  const absentLimit = settings.absent_alert_threshold || 3;
  const lateLimit = settings.late_alert_threshold || 5;

  const studentRows = roster
    .map((student) => {
      const studentRecords = records.filter((r) => r.student_id === student.student_id);
      const summary = summarizeAttendanceRecords(studentRecords);

      // FR-43: check calendar-month threshold (>= 3 Absent or >= 5 Late in any month in range)
      const byMonth = new Map();
      for (const r of studentRecords) {
        const month = r.attendance_date.slice(0, 7);
        if (!byMonth.has(month)) byMonth.set(month, { absent: 0, late: 0 });
        const bucket = byMonth.get(month);
        if (r.status === 'Absent') bucket.absent += 1;
        if (r.status === 'Late') bucket.late += 1;
      }

      const attentionReasons = [];
      for (const [month, counts] of byMonth.entries()) {
        if (counts.absent >= absentLimit) attentionReasons.push(`${counts.absent} absences in ${month}`);
        if (counts.late >= lateLimit) attentionReasons.push(`${counts.late} late arrivals in ${month}`);
      }

      return {
        student_id: student.student_id,
        student_no: student.student_no,
        full_name: `${student.first_name} ${student.last_name}`,
        ...summary,
        needs_attention: attentionReasons.length > 0,
        attention_reasons: attentionReasons,
      };
    })
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  return {
    studentRows,
    classSummary: summarizeAttendanceRecords(records),
    dailyRates: groupSummariesByPeriod(records, 'daily'),
    weeklyRates: groupSummariesByPeriod(records, 'weekly'),
    monthlyRates: groupSummariesByPeriod(records, 'monthly'),
    thresholds: { absentLimit, lateLimit },
  };
}

export function exportReportCsv(filename, rows) {
  const headers = ['Student No', 'Student Name', 'Present', 'Absent', 'Late', 'Excused', 'Total Days', 'Attendance Rate (%)', 'Needs Attention'];
  const csvLines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        `"${r.student_no}"`,
        `"${r.full_name}"`,
        r.present,
        r.absent,
        r.late,
        r.excused,
        r.total,
        r.rate === null ? 'N/A' : `${r.rate}%`,
        r.needs_attention ? `"Yes (${r.attention_reasons.join('; ')})"` : 'No',
      ].join(',')
    ),
  ];

  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
