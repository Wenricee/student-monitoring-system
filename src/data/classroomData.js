import { supabase, isSupabaseConfigured } from './supabaseClient';
import { readLocalDb, writeLocalDb, generateLocalId } from './localStore';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateClassCode(existingCodes = new Set()) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = '';
    for (let i = 0; i < 8; i += 1) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  return `CLS${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export async function createClassForTeacher({
  teacherId,
  className,
  subject,
  section,
  description = '',
  schoolYear = '2026-2027',
  roomNumber = '',
}) {
  if (!String(className || '').trim()) throw new Error('Class Name is required.');
  if (!String(subject || '').trim()) throw new Error('Subject is required.');
  if (!String(section || '').trim()) throw new Error('Section is required.');

  if (isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('create_teacher_class', {
      p_class_name: className.trim(),
      p_subject: subject.trim(),
      p_section: section.trim(),
      p_description: description.trim(),
      p_school_year: schoolYear.trim() || '2026-2027',
      p_room_number: roomNumber.trim(),
    });
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  const existingCodes = new Set(db.classes.map((c) => c.class_code));
  const created = {
    class_id: generateLocalId('class'),
    teacher_id: teacherId,
    class_name: className.trim(),
    subject: subject.trim(),
    section: section.trim(),
    description: description.trim(),
    school_year: schoolYear.trim() || '2026-2027',
    room_number: roomNumber.trim(),
    schedule: 'TBA',
    class_code: generateClassCode(existingCodes),
    is_active: true,
    created_at: new Date().toISOString(),
  };
  db.classes.unshift(created);
  writeLocalDb(db);
  return created;
}

export async function regenerateClassCode(classId, teacherId) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('regenerate_class_code', { p_class_id: classId });
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  const idx = db.classes.findIndex((c) => c.class_id === classId && c.teacher_id === teacherId);
  if (idx === -1) throw new Error('Class not found or access denied.');
  const existingCodes = new Set(db.classes.map((c) => c.class_code));
  const nextCode = generateClassCode(existingCodes);
  db.classes[idx] = { ...db.classes[idx], class_code: nextCode };
  writeLocalDb(db);
  return nextCode;
}

export async function joinClassByCode(classCode, studentId, role) {
  if (role !== 'student') {
    throw new Error('Only student accounts can join classes.');
  }
  const normalized = String(classCode || '').trim().toUpperCase();
  if (!normalized) {
    throw new Error('Invalid class code. Please check the code and try again.');
  }

  if (isSupabaseConfigured) {
    const { data, error } = await supabase.rpc('join_class_by_code', { p_class_code: normalized });
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  const cls = db.classes.find((c) => c.class_code?.toUpperCase() === normalized && c.is_active);
  if (!cls) {
    throw new Error('Invalid class code. Please check the code and try again.');
  }

  const already = db.class_enrollments.some(
    (e) => e.class_id === cls.class_id && e.student_id === studentId && e.enrollment_status !== 'removed'
  );
  if (already) {
    throw new Error('You are already enrolled in this class.');
  }

  db.class_enrollments.push({
    enrollment_id: generateLocalId('enr'),
    class_id: cls.class_id,
    student_id: studentId,
    enrollment_status: 'active',
    enrolled_at: new Date().toISOString(),
  });
  writeLocalDb(db);
  return cls;
}

export async function fetchStudentJoinedClasses(studentId) {
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('class_enrollments')
      .select('classes(class_id, class_name, subject, section, description, school_year, room_number, created_at, teachers(profiles(full_name)), class_enrollments(count))')
      .eq('student_id', studentId)
      .eq('enrollment_status', 'active');
    if (error) throw new Error(error.message);
    return (data || []).map((row) => ({
      ...row.classes,
      teacher_name: row.classes.teachers?.profiles?.full_name || 'Teacher',
      student_count: row.classes.class_enrollments?.[0]?.count || 0,
    }));
  }

  const db = readLocalDb();
  const joinedIds = new Set(
    db.class_enrollments
      .filter((e) => e.student_id === studentId && e.enrollment_status !== 'removed')
      .map((e) => e.class_id)
  );

  return db.classes
    .filter((c) => joinedIds.has(c.class_id) && c.is_active)
    .map((c) => {
      const teacher = db.teachers.find((t) => t.teacher_id === c.teacher_id);
      const tProfile = teacher ? db.profiles.find((p) => p.profile_id === teacher.profile_id) : null;
      const studentCount = db.class_enrollments.filter(
        (e) => e.class_id === c.class_id && e.enrollment_status !== 'removed'
      ).length;
      return {
        ...c,
        teacher_name: tProfile?.full_name || 'Teacher',
        student_count: studentCount,
      };
    });
}

export async function fetchClassDetailsBundle(classId) {
  if (isSupabaseConfigured) {
    const [{ data: cls, error: clsErr }, { data: enrollments }, { data: announcements }, { data: classwork }] =
      await Promise.all([
        supabase
          .from('classes')
          .select('*, teachers(profiles(full_name))')
          .eq('class_id', classId)
          .single(),
        supabase
          .from('class_enrollments')
          .select('enrollment_id, enrollment_status, students(student_id, student_no, first_name, last_name, profiles(email))')
          .eq('class_id', classId)
          .eq('enrollment_status', 'active'),
        supabase
          .from('class_announcements')
          .select('announcement_id, content, created_at, teachers(profiles(full_name))')
          .eq('class_id', classId)
          .order('created_at', { ascending: false }),
        supabase
          .from('class_work_items')
          .select('work_id, title, instructions, item_type, due_date, created_at')
          .eq('class_id', classId)
          .order('created_at', { ascending: false }),
      ]);
    if (clsErr) throw new Error(clsErr.message);

    return {
      classInfo: { ...cls, teacher_name: cls.teachers?.profiles?.full_name || 'Teacher' },
      students: (enrollments || []).map((e) => ({
        ...e.students,
        email: e.students.profiles?.email || 'Not linked',
        enrollment_status: e.enrollment_status || 'active',
      })),
      announcements: (announcements || []).map((a) => ({
        ...a,
        teacher_name: a.teachers?.profiles?.full_name || 'Teacher',
      })),
      classwork: classwork || [],
    };
  }

  const db = readLocalDb();
  const cls = db.classes.find((c) => c.class_id === classId);
  if (!cls) throw new Error('Class not found.');

  const teacher = db.teachers.find((t) => t.teacher_id === cls.teacher_id);
  const tProfile = teacher ? db.profiles.find((p) => p.profile_id === teacher.profile_id) : null;

  const students = db.class_enrollments
    .filter((e) => e.class_id === classId && e.enrollment_status !== 'removed')
    .map((e) => {
      const st = db.students.find((s) => s.student_id === e.student_id);
      if (!st) return null;
      const stProf = db.profiles.find((p) => p.profile_id === st.profile_id);
      return {
        ...st,
        email: stProf?.email || 'Not linked',
        enrollment_status: e.enrollment_status || 'active',
      };
    })
    .filter(Boolean);

  const announcements = (db.class_announcements || [])
    .filter((a) => a.class_id === classId)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  const classwork = (db.class_work_items || [])
    .filter((w) => w.class_id === classId)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  return {
    classInfo: { ...cls, teacher_name: tProfile?.full_name || 'Teacher' },
    students,
    announcements,
    classwork,
  };
}

export async function postClassAnnouncement({ classId, teacherId, teacherName, content }) {
  const clean = String(content || '').trim();
  if (!clean) throw new Error('Enter an announcement message.');

  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('class_announcements')
      .insert({ class_id: classId, teacher_id: teacherId, content: clean })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  if (!db.class_announcements) db.class_announcements = [];
  const item = {
    announcement_id: generateLocalId('ann'),
    class_id: classId,
    teacher_id: teacherId,
    teacher_name: teacherName,
    content: clean,
    created_at: new Date().toISOString(),
  };
  db.class_announcements.unshift(item);
  writeLocalDb(db);
  return item;
}

export async function addClassworkItem({ classId, teacherId, title, instructions = '', itemType = 'Activity', dueDate = '' }) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw new Error('Activity title is required.');

  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('class_work_items')
      .insert({
        class_id: classId,
        teacher_id: teacherId,
        title: cleanTitle,
        instructions: instructions.trim(),
        item_type: itemType,
        due_date: dueDate || null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  if (!db.class_work_items) db.class_work_items = [];
  const item = {
    work_id: generateLocalId('work'),
    class_id: classId,
    teacher_id: teacherId,
    title: cleanTitle,
    instructions: instructions.trim(),
    item_type: itemType,
    due_date: dueDate || null,
    created_at: new Date().toISOString(),
  };
  db.class_work_items.unshift(item);
  writeLocalDb(db);
  return item;
}

export async function removeStudentFromClass(classId, studentId) {
  if (isSupabaseConfigured) {
    const { error } = await supabase
      .from('class_enrollments')
      .update({ enrollment_status: 'removed' })
      .eq('class_id', classId)
      .eq('student_id', studentId);
    if (error) throw new Error(error.message);
    return;
  }

  const db = readLocalDb();
  db.class_enrollments = db.class_enrollments.filter(
    (e) => !(e.class_id === classId && e.student_id === studentId)
  );
  writeLocalDb(db);
}
