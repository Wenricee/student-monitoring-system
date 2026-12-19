import { supabase, isSupabaseConfigured } from './supabaseClient';
import { readLocalDb, writeLocalDb, generateLocalId } from './localStore';

export async function fetchStudentParentLinks(studentId) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('parent_student_links')
      .select('link_id, relationship, approval_status, created_at, guardians(guardian_id, mobile_no, profiles(full_name, email))')
      .eq('student_id', studentId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((row) => ({
      link_id: row.link_id,
      relationship: row.relationship,
      approval_status: row.approval_status || 'approved',
      created_at: row.created_at,
      guardian_name: row.guardians?.profiles?.full_name || 'Parent/Guardian',
      guardian_email: row.guardians?.profiles?.email || '',
      mobile_no: row.guardians?.mobile_no || '',
    }));
  }

  const db = readLocalDb();
  return db.parent_student_links
    .filter((l) => l.student_id === studentId)
    .map((l) => {
      const g = db.guardians.find((item) => item.guardian_id === l.guardian_id);
      const prof = g ? db.profiles.find((p) => p.profile_id === g.profile_id) : null;
      return {
        link_id: l.link_id,
        relationship: l.relationship,
        approval_status: l.approval_status || 'approved',
        created_at: l.created_at || new Date().toISOString(),
        guardian_name: prof?.full_name || 'Parent/Guardian',
        guardian_email: prof?.email || '',
        mobile_no: g?.mobile_no || '',
      };
    });
}

export async function respondToLinkRequest(linkId, decision, actorProfileId) {
  const status = decision === 'approved' ? 'approved' : 'rejected';
  const nowIso = new Date().toISOString();

  if (isSupabaseConfigured) {
    const { error } = await supabase
      .from('parent_student_links')
      .update({ approval_status: status, approved_by: actorProfileId, approved_at: nowIso })
      .eq('link_id', linkId);
    if (error) throw new Error(error.message);
    return;
  }

  const db = readLocalDb();
  const idx = db.parent_student_links.findIndex((l) => l.link_id === linkId);
  if (idx === -1) throw new Error('Link request not found.');
  db.parent_student_links[idx] = {
    ...db.parent_student_links[idx],
    approval_status: status,
    approved_by: actorProfileId,
    approved_at: nowIso,
  };
  writeLocalDb(db);
}

export async function requestLinkByStudentNo(studentNo, guardianId, relationship = 'Guardian') {
  const cleanNo = String(studentNo || '').trim().toUpperCase();
  if (!cleanNo) throw new Error('Student ID not found. Please check the ID and try again.');

  if (isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('request_parent_link_by_student_no', {
      p_student_no: cleanNo,
      p_relationship: relationship,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  const student = db.students.find((s) => s.student_no?.toUpperCase() === cleanNo && s.is_active);
  if (!student) {
    throw new Error('Student ID not found. Please check the ID and try again.');
  }

  const existing = db.parent_student_links.find(
    (l) => l.guardian_id === guardianId && l.student_id === student.student_id && l.approval_status !== 'rejected'
  );
  if (existing) {
    if (existing.approval_status === 'pending') {
      throw new Error('A link request for this student is already pending approval.');
    }
    throw new Error('This student is already linked to your account.');
  }

  const nowIso = new Date().toISOString();
  const created = {
    link_id: generateLocalId('link'),
    guardian_id: guardianId,
    student_id: student.student_id,
    relationship: relationship || 'Guardian',
    is_primary_contact: true,
    approval_status: 'pending',
    created_at: nowIso,
  };
  db.parent_student_links.unshift(created);
  writeLocalDb(db);
  return created;
}

export async function fetchAdminOverview() {
  if (isSupabaseConfigured) {
    const [{ data: links }, { data: students }, { data: guardians }, { data: smsLogs }, { data: settings }] =
      await Promise.all([
        supabase
          .from('parent_student_links')
          .select('link_id, relationship, approval_status, created_at, students(student_id, student_no, first_name, last_name), guardians(guardian_id, mobile_no, profiles(full_name, email))')
          .order('created_at', { ascending: false }),
        supabase.from('students').select('student_id, student_no, first_name, last_name, grade_level, section'),
        supabase.from('guardians').select('guardian_id, mobile_no, profiles(full_name, email)'),
        supabase.from('sms_notification_logs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('attendance_settings').select('*').limit(1).single(),
      ]);

    return {
      links: (links || []).map((l) => ({
        link_id: l.link_id,
        relationship: l.relationship,
        approval_status: l.approval_status || 'approved',
        created_at: l.created_at,
        student_name: `${l.students?.first_name || ''} ${l.students?.last_name || ''}`.trim(),
        student_no: l.students?.student_no || '',
        guardian_name: l.guardians?.profiles?.full_name || 'Parent',
        mobile_no: l.guardians?.mobile_no || '',
      })),
      students: students || [],
      guardians: (guardians || []).map((g) => ({
        guardian_id: g.guardian_id,
        mobile_no: g.mobile_no || '',
        full_name: g.profiles?.full_name || 'Parent',
        email: g.profiles?.email || '',
      })),
      smsLogs: smsLogs || [],
      settings: settings || {},
    };
  }

  const db = readLocalDb();
  const links = db.parent_student_links.map((l) => {
    const st = db.students.find((s) => s.student_id === l.student_id);
    const g = db.guardians.find((item) => item.guardian_id === l.guardian_id);
    const gp = g ? db.profiles.find((p) => p.profile_id === g.profile_id) : null;
    return {
      link_id: l.link_id,
      relationship: l.relationship,
      approval_status: l.approval_status || 'approved',
      created_at: l.created_at || new Date().toISOString(),
      student_name: st ? `${st.first_name} ${st.last_name}` : 'Student',
      student_no: st?.student_no || '',
      guardian_name: gp?.full_name || 'Parent',
      mobile_no: g?.mobile_no || '',
    };
  });

  const guardians = db.guardians.map((g) => {
    const gp = db.profiles.find((p) => p.profile_id === g.profile_id);
    return {
      guardian_id: g.guardian_id,
      mobile_no: g.mobile_no || '',
      full_name: gp?.full_name || 'Parent',
      email: gp?.email || '',
    };
  });

  return {
    links,
    students: db.students,
    guardians,
    smsLogs: db.sms_notification_logs || [],
    settings: db.settings || {},
  };
}

export async function adminManualLink(guardianId, studentId, relationship, adminProfileId) {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('parent_student_links').insert({
      guardian_id: guardianId,
      student_id: studentId,
      relationship: relationship || 'Guardian',
      is_primary_contact: true,
      approval_status: 'approved',
      approved_by: adminProfileId,
      approved_at: nowIso,
    });
    if (error) throw new Error(error.message);
    return;
  }

  const db = readLocalDb();
  if (db.parent_student_links.some((l) => l.guardian_id === guardianId && l.student_id === studentId)) {
    throw new Error('This parent and student are already linked.');
  }
  db.parent_student_links.unshift({
    link_id: generateLocalId('link'),
    guardian_id: guardianId,
    student_id: studentId,
    relationship: relationship || 'Guardian',
    is_primary_contact: true,
    approval_status: 'approved',
    approved_by: adminProfileId,
    approved_at: nowIso,
    created_at: nowIso,
  });
  writeLocalDb(db);
}

export async function adminRemoveLink(linkId) {
  if (isSupabaseConfigured) {
    const { error } = await supabase.from('parent_student_links').delete().eq('link_id', linkId);
    if (error) throw new Error(error.message);
    return;
  }
  const db = readLocalDb();
  db.parent_student_links = db.parent_student_links.filter((l) => l.link_id !== linkId);
  writeLocalDb(db);
}

export async function updateSmsSettings(nextSettings) {
  if (isSupabaseConfigured) {
    const { data: existing } = await supabase.from('attendance_settings').select('setting_id').limit(1).single();
    const { error } = await supabase
      .from('attendance_settings')
      .update(nextSettings)
      .eq('setting_id', existing.setting_id);
    if (error) throw new Error(error.message);
    return;
  }
  const db = readLocalDb();
  db.settings = { ...db.settings, ...nextSettings };
  writeLocalDb(db);
}
