import { supabase, isSupabaseConfigured } from './supabaseClient';
import { readLocalDb, writeLocalDb } from './localStore';
import { getTodayIsoDate } from './attendanceData';
import { summarizeAttendanceRecords, groupSummariesByPeriod } from './reportData';
import { validateAndNormalizePhMobile } from './smsData';

export async function fetchStudentPortalData(studentId) {
  const today = getTodayIsoDate();
  const currentMonth = today.slice(0, 7);

  if (isSupabaseConfigured) {
    const [{ data: enrollments, error: enrErr }, { data: records, error: recErr }] = await Promise.all([
      supabase
        .from('class_enrollments')
        .select('classes(class_id, subject, section, school_year, schedule)')
        .eq('student_id', studentId),
      supabase
        .from('attendance_records')
        .select('attendance_id, class_id, attendance_date, status, remarks, classes(subject, section)')
        .eq('student_id', studentId)
        .order('attendance_date', { ascending: false }),
    ]);
    if (enrErr || recErr) throw new Error(enrErr?.message || recErr?.message);

    const formattedRecords = (records || []).map((r) => ({
      ...r,
      class_label: `${r.classes.subject} (${r.classes.section})`,
    }));

    return {
      enrolledClasses: (enrollments || []).map((e) => e.classes),
      records: formattedRecords,
      todayRecords: formattedRecords.filter((r) => r.attendance_date === today),
      currentMonthSummary: summarizeAttendanceRecords(
        formattedRecords.filter((r) => r.attendance_date.startsWith(currentMonth))
      ),
      dailySummaries: groupSummariesByPeriod(formattedRecords, 'daily'),
      weeklySummaries: groupSummariesByPeriod(formattedRecords, 'weekly'),
      monthlySummaries: groupSummariesByPeriod(formattedRecords, 'monthly'),
    };
  }

  const db = readLocalDb();
  const classIds = new Set(
    db.class_enrollments
      .filter((e) => e.student_id === studentId && e.enrollment_status !== 'removed')
      .map((e) => e.class_id)
  );
  const classMap = new Map(db.classes.map((c) => [c.class_id, c]));

  const formattedRecords = db.attendance_records
    .filter((r) => r.student_id === studentId)
    .map((r) => {
      const cls = classMap.get(r.class_id);
      return {
        ...r,
        class_label: cls ? `${cls.subject} (${cls.section})` : 'Class',
      };
    })
    .sort((a, b) => (a.attendance_date < b.attendance_date ? 1 : -1));

  const enrolledClasses = db.classes
    .filter((c) => classIds.has(c.class_id) && c.is_active)
    .map((c) => {
      const teacher = db.teachers.find((t) => t.teacher_id === c.teacher_id);
      const tProfile = teacher ? db.profiles.find((p) => p.profile_id === teacher.profile_id) : null;
      const classRecs = formattedRecords.filter((r) => r.class_id === c.class_id);
      return {
        ...c,
        teacher_name: tProfile?.full_name || 'Assigned Teacher',
        attendanceSummary: summarizeAttendanceRecords(classRecs),
      };
    });

  return {
    enrolledClasses,
    records: formattedRecords,
    todayRecords: formattedRecords.filter((r) => r.attendance_date === today),
    currentMonthSummary: summarizeAttendanceRecords(
      formattedRecords.filter((r) => r.attendance_date.startsWith(currentMonth))
    ),
    dailySummaries: groupSummariesByPeriod(formattedRecords, 'daily'),
    weeklySummaries: groupSummariesByPeriod(formattedRecords, 'weekly'),
    monthlySummaries: groupSummariesByPeriod(formattedRecords, 'monthly'),
  };
}

export async function fetchParentPortalData(guardianId) {
  const today = getTodayIsoDate();

  if (isSupabaseConfigured) {
    const { data: links, error: linkErr } = await supabase
      .from('parent_student_links')
      .select('relationship, is_primary_contact, approval_status, students(student_id, student_no, first_name, last_name, grade_level, section)')
      .eq('guardian_id', guardianId)
      .eq('approval_status', 'approved');
    if (linkErr) throw new Error(linkErr.message);

    const children = [];
    for (const link of links || []) {
      const childData = await fetchStudentPortalData(link.students.student_id);
      children.push({
        student: link.students,
        relationship: link.relationship,
        is_primary_contact: link.is_primary_contact,
        today,
        ...childData,
      });
    }
    return children;
  }

  const db = readLocalDb();
  const links = db.parent_student_links.filter(
    (l) => l.guardian_id === guardianId && (l.approval_status || 'approved') === 'approved'
  );
  const children = [];
  for (const link of links) {
    const student = db.students.find((s) => s.student_id === link.student_id);
    if (!student) continue;
    const childData = await fetchStudentPortalData(student.student_id);
    children.push({
      student,
      relationship: link.relationship,
      is_primary_contact: link.is_primary_contact,
      today,
      ...childData,
    });
  }
  return children;
}

export async function fetchParentSmsNotifications(guardianId) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('sms_notification_logs')
      .select('sms_id, recipient_no, message_body, status, created_at')
      .eq('guardian_id', guardianId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) return [];
    return data || [];
  }
  const db = readLocalDb();
  return (db.sms_notification_logs || [])
    .filter((l) => l.guardian_id === guardianId)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .slice(0, 20);
}

export async function fetchParentPendingLinks(guardianId) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('parent_student_links')
      .select('link_id, relationship, created_at, students(student_no, first_name, last_name)')
      .eq('guardian_id', guardianId)
      .eq('approval_status', 'pending')
      .order('created_at', { ascending: false });
    if (error) return [];
    return (data || []).map((row) => ({
      link_id: row.link_id,
      relationship: row.relationship,
      created_at: row.created_at,
      student_no: row.students?.student_no || '',
      student_name: `${row.students?.first_name || ''} ${row.students?.last_name || ''}`.trim(),
    }));
  }

  const db = readLocalDb();
  return db.parent_student_links
    .filter((l) => l.guardian_id === guardianId && l.approval_status === 'pending')
    .map((l) => {
      const st = db.students.find((s) => s.student_id === l.student_id);
      return {
        link_id: l.link_id,
        relationship: l.relationship,
        created_at: l.created_at,
        student_no: st?.student_no || '',
        student_name: st ? `${st.first_name} ${st.last_name}` : 'Student',
      };
    });
}

export async function updateGuardianMobile(guardianId, rawMobile) {
  const check = validateAndNormalizePhMobile(rawMobile);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('guardians')
      .update({ mobile_no: check.normalized, mobile_updated_at: nowIso })
      .eq('guardian_id', guardianId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  const idx = db.guardians.findIndex((g) => g.guardian_id === guardianId);
  if (idx === -1) throw new Error('Guardian profile not found.');
  db.guardians[idx] = {
    ...db.guardians[idx],
    mobile_no: check.normalized,
    mobile_updated_at: nowIso,
  };
  writeLocalDb(db);
  return db.guardians[idx];
}
