import { supabase, isSupabaseConfigured, APP_CONFIG } from './supabaseClient';
import { readLocalDb, writeLocalDb, generateLocalId } from './localStore';

const PH_MOBILE_PATTERN = /^(09\d{9}|\+639\d{9})$/;
const RETRY_INTERVAL_MINUTES = [5, 15, 30];

export function validateAndNormalizePhMobile(rawInput) {
  const cleaned = String(rawInput || '').replace(/[\s-]+/g, '');
  if (!PH_MOBILE_PATTERN.test(cleaned)) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).',
    };
  }
  const normalized = cleaned.startsWith('09') ? `+63${cleaned.slice(1)}` : cleaned;
  return { valid: true, normalized, error: '' };
}

export function buildAttendanceSmsText(schoolName, studentName, subject, attendanceDate, status) {
  return `[${schoolName}] Attendance Alert: ${studentName} was marked ${status.toUpperCase()} in ${subject} on ${attendanceDate}.`;
}

export async function triggerSmsForAttendance(attendanceIds, options = {}) {
  if (!attendanceIds || attendanceIds.length === 0) return { logs: [], warnings: [] };

  if (isSupabaseConfigured) {
    const { data, error } = await supabase.functions.invoke('send-sms', {
      body: { attendance_ids: attendanceIds },
    });
    if (error) {
      return {
        logs: [],
        warnings: ['Attendance saved, but the SMS service could not be reached. Failed alerts will retry.'],
      };
    }
    const logs = data?.logs || [];
    const warnings = logs
      .filter((log) => log.status === 'Failed' || log.status === 'Retrying')
      .map((log) => `${log.error_message || 'SMS delivery issue'} (${log.message_body})`);
    return { logs, warnings };
  }

  const db = readLocalDb();
  const warnings = [];
  const createdLogs = [];
  const simulateFailure = Boolean(options.simulateSmsFailure);

  for (const attendanceId of attendanceIds) {
    const rec = db.attendance_records.find((r) => r.attendance_id === attendanceId);
    if (!rec) continue;

    const statusKey = rec.status.toLowerCase();
    const settings = db.settings || {};
    const shouldNotify =
      statusKey === 'present'
        ? Boolean(settings.notify_present)
        : statusKey === 'excused'
          ? Boolean(settings.notify_excused)
          : statusKey === 'absent'
            ? settings.notify_absent !== false
            : statusKey === 'late'
              ? settings.notify_late !== false
              : false;
    if (!shouldNotify) continue;

    // FR-40: never send duplicate SMS for same record and status
    const duplicate = db.sms_notification_logs.find(
      (l) => l.attendance_id === rec.attendance_id && l.trigger_status === rec.status
    );
    if (duplicate) continue;

    const student = db.students.find((s) => s.student_id === rec.student_id);
    const cls = db.classes.find((c) => c.class_id === rec.class_id);
    const approvedLinks = db.parent_student_links.filter(
      (l) => l.student_id === rec.student_id && (l.approval_status || 'approved') === 'approved'
    );
    const guardians = approvedLinks
      .map((l) => db.guardians.find((g) => g.guardian_id === l.guardian_id))
      .filter(Boolean);

    const studentName = student ? `${student.first_name} ${student.last_name}` : 'Student';
    const schoolName = settings.school_name || APP_CONFIG.schoolName;
    const template = settings[`template_${statusKey}`];
    const messageBody = template
      ? template
          .replace(/\[SCHOOL\]/g, schoolName)
          .replace(/\[STUDENT NAME\]/g, studentName)
          .replace(/\[DATE\]/g, rec.attendance_date)
          .replace(/\[SUBJECT\]/g, cls?.subject || 'Class')
          .replace(/\[SECTION\]/g, cls?.section || '')
      : buildAttendanceSmsText(schoolName, studentName, cls?.subject || 'Class', rec.attendance_date, rec.status);

    const targets = guardians.length > 0 ? guardians : [null];
    for (const guardian of targets) {
      const mobileCheck = validateAndNormalizePhMobile(guardian?.mobile_no || '');
      const nowIso = new Date().toISOString();

      if (!mobileCheck.valid) {
        const logRow = {
          sms_id: generateLocalId('sms'),
          attendance_id: rec.attendance_id,
          guardian_id: guardian?.guardian_id || null,
          trigger_status: rec.status,
          recipient_no: guardian?.mobile_no || '',
          message_body: messageBody,
          status: 'Failed',
          provider_message_id: null,
          error_message: 'No valid mobile number',
          attempt_count: 1,
          next_retry_at: null,
          flagged_for_review: true,
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.sms_notification_logs.unshift(logRow);
        createdLogs.push(logRow);
        warnings.push(`No valid guardian mobile number for ${studentName}. Attendance was saved, please contact the parent directly.`);
        continue;
      }

      if (simulateFailure) {
        const nextRetry = new Date(Date.now() + RETRY_INTERVAL_MINUTES[0] * 60 * 1000).toISOString();
        const logRow = {
          sms_id: generateLocalId('sms'),
          attendance_id: rec.attendance_id,
          guardian_id: guardian.guardian_id,
          trigger_status: rec.status,
          recipient_no: mobileCheck.normalized,
          message_body: messageBody,
          status: 'Retrying',
          provider_message_id: null,
          error_message: 'SMS gateway timeout (10s limit)',
          attempt_count: 1,
          next_retry_at: nextRetry,
          flagged_for_review: false,
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.sms_notification_logs.unshift(logRow);
        createdLogs.push(logRow);
        warnings.push(`SMS to ${mobileCheck.normalized} timed out and is queued for retry.`);
        continue;
      }

      const logRow = {
        sms_id: generateLocalId('sms'),
        attendance_id: rec.attendance_id,
        guardian_id: guardian.guardian_id,
        trigger_status: rec.status,
        recipient_no: mobileCheck.normalized,
        message_body: messageBody,
        status: 'Sent',
        provider_message_id: generateLocalId('msg'),
        error_message: null,
        attempt_count: 1,
        next_retry_at: null,
        flagged_for_review: false,
        created_at: nowIso,
        updated_at: nowIso,
      };
      db.sms_notification_logs.unshift(logRow);
      createdLogs.push(logRow);
    }
  }

  writeLocalDb(db);
  return { logs: createdLogs, warnings };
}

export async function fetchTeacherSmsLogs(teacherId) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('sms_notification_logs')
      .select(`
        sms_id, attendance_id, recipient_no, message_body, status,
        provider_message_id, error_message, attempt_count, next_retry_at,
        flagged_for_review, created_at, updated_at,
        attendance_records!inner(attendance_date, class_id, classes!inner(subject, section, teacher_id), students(student_no, first_name, last_name))
      `)
      .eq('attendance_records.classes.teacher_id', teacherId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);

    return (data || []).map((row) => ({
      ...row,
      student_name: `${row.attendance_records.students.first_name} ${row.attendance_records.students.last_name}`,
      class_label: `${row.attendance_records.classes.subject} (${row.attendance_records.classes.section})`,
      attendance_date: row.attendance_records.attendance_date,
    }));
  }

  const db = readLocalDb();
  const teacherClassIds = new Set(db.classes.filter((c) => c.teacher_id === teacherId).map((c) => c.class_id));
  return db.sms_notification_logs
    .map((log) => {
      const rec = db.attendance_records.find((r) => r.attendance_id === log.attendance_id);
      if (!rec || !teacherClassIds.has(rec.class_id)) return null;
      const student = db.students.find((s) => s.student_id === rec.student_id);
      const cls = db.classes.find((c) => c.class_id === rec.class_id);
      return {
        ...log,
        student_name: student ? `${student.first_name} ${student.last_name}` : 'Unknown student',
        class_label: cls ? `${cls.subject} (${cls.section})` : 'Class',
        attendance_date: rec.attendance_date,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function retrySmsLogEntry(smsId, shouldFail = false) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase.functions.invoke('retry-sms', { body: { sms_id: smsId } });
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  const idx = db.sms_notification_logs.findIndex((l) => l.sms_id === smsId);
  if (idx === -1) throw new Error('SMS log entry not found.');

  const current = db.sms_notification_logs[idx];
  const nextAttempt = (current.attempt_count || 1) + 1;
  const nowIso = new Date().toISOString();

  if (!shouldFail && PH_MOBILE_PATTERN.test(current.recipient_no)) {
    db.sms_notification_logs[idx] = {
      ...current,
      status: 'Sent',
      attempt_count: nextAttempt,
      provider_message_id: generateLocalId('retry'),
      error_message: null,
      next_retry_at: null,
      flagged_for_review: false,
      updated_at: nowIso,
    };
  } else {
    const exhausted = nextAttempt >= 4;
    db.sms_notification_logs[idx] = {
      ...current,
      status: exhausted ? 'Failed' : 'Retrying',
      attempt_count: nextAttempt,
      error_message: current.recipient_no ? 'SMS provider unavailable during retry' : 'No valid mobile number',
      next_retry_at: exhausted ? null : new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      flagged_for_review: exhausted,
      updated_at: nowIso,
    };
  }
  writeLocalDb(db);
  return db.sms_notification_logs[idx];
}
