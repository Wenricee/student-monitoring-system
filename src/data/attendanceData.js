import { supabase, isSupabaseConfigured } from './supabaseClient';
import { readLocalDb, writeLocalDb, generateLocalId } from './localStore';
import { triggerSmsForAttendance } from './smsData';

export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Excused'];

export function getTodayIsoDate() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

export function getDaysDifference(dateString) {
  const today = new Date(`${getTodayIsoDate()}T00:00:00`);
  const target = new Date(`${dateString}T00:00:00`);
  return Math.floor((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
}

export async function fetchTeacherClassesWithStatus(teacherId) {
  const today = getTodayIsoDate();
  if (isSupabaseConfigured) {
    const { data: classes, error } = await supabase
      .from('classes')
      .select('class_id, class_name, subject, section, description, school_year, room_number, schedule, class_code, created_at, class_enrollments(count)')
      .eq('teacher_id', teacherId)
      .eq('is_active', true)
      .order('subject');
    if (error) throw new Error(error.message);

    const { data: todayRows } = await supabase
      .from('attendance_records')
      .select('class_id')
      .eq('attendance_date', today)
      .in('class_id', (classes || []).map((c) => c.class_id));

    const recordedSet = new Set((todayRows || []).map((r) => r.class_id));
    return (classes || []).map((c) => ({
      ...c,
      student_count: c.class_enrollments?.[0]?.count || 0,
      recorded_today: recordedSet.has(c.class_id),
    }));
  }

  const db = readLocalDb();
  return db.classes
    .filter((c) => c.teacher_id === teacherId && c.is_active)
    .map((c) => {
      const studentCount = db.class_enrollments.filter((e) => e.class_id === c.class_id).length;
      const recordedToday = db.attendance_records.some(
        (r) => r.class_id === c.class_id && r.attendance_date === today
      );
      return { ...c, student_count: studentCount, recorded_today: recordedToday };
    });
}

export async function fetchClassRoster(classId) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('class_enrollments')
      .select('students(student_id, student_no, first_name, last_name, grade_level, section)')
      .eq('class_id', classId);
    if (error) throw new Error(error.message);
    return (data || [])
      .map((row) => row.students)
      .sort((a, b) => a.last_name.localeCompare(b.last_name));
  }

  const db = readLocalDb();
  const enrolledIds = new Set(
    db.class_enrollments.filter((e) => e.class_id === classId).map((e) => e.student_id)
  );
  return db.students
    .filter((s) => enrolledIds.has(s.student_id) && s.is_active)
    .sort((a, b) => a.last_name.localeCompare(b.last_name));
}

export async function fetchClassAttendanceForDate(classId, attendanceDate) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('attendance_records')
      .select('attendance_id, class_id, student_id, attendance_date, status, remarks, recorded_at, updated_at')
      .eq('class_id', classId)
      .eq('attendance_date', attendanceDate);
    if (error) throw new Error(error.message);
    return data || [];
  }

  const db = readLocalDb();
  return db.attendance_records.filter(
    (r) => r.class_id === classId && r.attendance_date === attendanceDate
  );
}

export async function submitClassAttendance({ classId, attendanceDate, entries, teacherId, simulateSmsFailure = false }) {
  const today = getTodayIsoDate();
  if (!attendanceDate || attendanceDate > today) {
    throw new Error('Future attendance dates are not allowed.');
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('No students selected to record.');
  }
  for (const item of entries) {
    if (!ATTENDANCE_STATUSES.includes(item.status)) {
      throw new Error(`Invalid attendance status: ${item.status}`);
    }
  }

  let savedRecords = [];
  if (isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('record_class_attendance', {
      p_class_id: classId,
      p_attendance_date: attendanceDate,
      p_entries: entries,
    });
    if (error) throw new Error(error.message);
    savedRecords = data || [];
  } else {
    const db = readLocalDb();
    const cls = db.classes.find((c) => c.class_id === classId && c.teacher_id === teacherId);
    if (!cls) throw new Error('Access denied: you are not assigned to this class.');

    const existing = db.attendance_records.some(
      (r) => r.class_id === classId && r.attendance_date === attendanceDate
    );
    if (existing) {
      throw new Error('Attendance for this class and date is already recorded. Use Correction to edit an entry.');
    }

    const nowIso = new Date().toISOString();
    savedRecords = entries.map((item) => ({
      attendance_id: generateLocalId('att'),
      class_id: classId,
      student_id: item.student_id,
      attendance_date: attendanceDate,
      status: item.status,
      remarks: String(item.remarks || '').trim(),
      recorded_by: teacherId,
      recorded_at: nowIso,
      updated_at: nowIso,
    }));
    db.attendance_records.push(...savedRecords);
    writeLocalDb(db);
  }

  // Trigger SMS asynchronously after atomic save so SMS failures never roll back attendance (FR-36, NFR-04, NFR-13)
  const notifiableIds = savedRecords
    .filter((r) => r.status === 'Absent' || r.status === 'Late')
    .map((r) => r.attendance_id);

  let smsResult = { logs: [], warnings: [] };
  if (notifiableIds.length > 0) {
    smsResult = await triggerSmsForAttendance(notifiableIds, { simulateSmsFailure });
  }
  return { savedRecords, smsResult };
}

export async function correctAttendanceRecord({ attendanceId, newStatus, reason, teacherId, simulateSmsFailure = false }) {
  if (!ATTENDANCE_STATUSES.includes(newStatus)) {
    throw new Error('Choose a valid attendance status.');
  }
  const trimmedReason = String(reason || '').trim();
  if (trimmedReason.length < 5) {
    throw new Error('Please provide a correction reason of at least 5 characters.');
  }

  let updatedRecord;
  if (isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('correct_attendance_record', {
      p_attendance_id: attendanceId,
      p_new_status: newStatus,
      p_reason: trimmedReason,
    });
    if (error) throw new Error(error.message);
    updatedRecord = data;
  } else {
    const db = readLocalDb();
    const idx = db.attendance_records.findIndex((r) => r.attendance_id === attendanceId);
    if (idx === -1) throw new Error('Attendance record not found.');
    const record = db.attendance_records[idx];
    const cls = db.classes.find((c) => c.class_id === record.class_id && c.teacher_id === teacherId);
    if (!cls) throw new Error('Access denied: only the assigned teacher can correct attendance.');

    const windowDays = db.settings?.correction_window_days || 7;
    if (getDaysDifference(record.attendance_date) > windowDays) {
      throw new Error(`Corrections are only allowed within ${windowDays} calendar days after the attendance date.`);
    }

    const nowIso = new Date().toISOString();
    db.attendance_corrections.unshift({
      correction_id: generateLocalId('corr'),
      attendance_id: record.attendance_id,
      old_status: record.status,
      new_status: newStatus,
      reason: trimmedReason,
      corrected_by: teacherId,
      corrected_at: nowIso,
    });
    db.attendance_records[idx] = { ...record, status: newStatus, updated_at: nowIso };
    updatedRecord = db.attendance_records[idx];
    writeLocalDb(db);
  }

  let smsResult = { logs: [], warnings: [] };
  if (updatedRecord.status === 'Absent' || updatedRecord.status === 'Late') {
    smsResult = await triggerSmsForAttendance([updatedRecord.attendance_id], { simulateSmsFailure });
  }
  return { updatedRecord, smsResult };
}

export async function fetchTeacherAttendanceHistory({ teacherId, classId = '', studentId = '', startDate = '', endDate = '', status = '' }) {
  if (isSupabaseConfigured) {
    let query = supabase
      .from('attendance_records')
      .select(`
        attendance_id, class_id, student_id, attendance_date, status, remarks, updated_at,
        classes!inner(subject, section, teacher_id),
        students(student_no, first_name, last_name),
        attendance_corrections(correction_id, old_status, new_status, reason, corrected_at)
      `)
      .eq('classes.teacher_id', teacherId)
      .order('attendance_date', { ascending: false });

    if (classId) query = query.eq('class_id', classId);
    if (studentId) query = query.eq('student_id', studentId);
    if (startDate) query = query.gte('attendance_date', startDate);
    if (endDate) query = query.lte('attendance_date', endDate);
    if (status) query = query.eq('status', status);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []).map((row) => ({
      ...row,
      student_no: row.students.student_no,
      student_name: `${row.students.first_name} ${row.students.last_name}`,
      class_label: `${row.classes.subject} (${row.classes.section})`,
      corrections: row.attendance_corrections || [],
    }));
  }

  const db = readLocalDb();
  const teacherClassMap = new Map(
    db.classes.filter((c) => c.teacher_id === teacherId).map((c) => [c.class_id, c])
  );
  return db.attendance_records
    .filter((r) => teacherClassMap.has(r.class_id))
    .filter((r) => (!classId || r.class_id === classId))
    .filter((r) => (!studentId || r.student_id === studentId))
    .filter((r) => (!startDate || r.attendance_date >= startDate))
    .filter((r) => (!endDate || r.attendance_date <= endDate))
    .filter((r) => (!status || r.status === status))
    .map((r) => {
      const student = db.students.find((s) => s.student_id === r.student_id);
      const cls = teacherClassMap.get(r.class_id);
      const corrections = db.attendance_corrections.filter((c) => c.attendance_id === r.attendance_id);
      return {
        ...r,
        student_no: student?.student_no || '',
        student_name: student ? `${student.first_name} ${student.last_name}` : 'Unknown',
        class_label: cls ? `${cls.subject} (${cls.section})` : 'Class',
        corrections,
      };
    })
    .sort((a, b) => (a.attendance_date < b.attendance_date ? 1 : -1));
}
