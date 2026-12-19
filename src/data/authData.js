import { supabase, isSupabaseConfigured } from './supabaseClient';
import { readLocalDb, writeLocalDb, readLocalSession, writeLocalSession, generateLocalId } from './localStore';
import { validateAndNormalizePhMobile } from './smsData';

const VALID_ROLES = ['teacher', 'student', 'parent', 'admin'];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function hashPassword(password) {
  const data = new TextEncoder().encode(String(password));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function loadRoleContextSupabase(profile) {
  if (profile.role === 'teacher') {
    const { data: teacher } = await supabase
      .from('teachers')
      .select('teacher_id, employee_no')
      .eq('profile_id', profile.profile_id)
      .single();
    const { data: classes } = await supabase
      .from('classes')
      .select('class_id, subject, section, school_year, schedule')
      .eq('teacher_id', teacher.teacher_id)
      .eq('is_active', true);
    return { profile, roleEntity: teacher, assignedClasses: classes || [], linkedStudents: [] };
  }

  if (profile.role === 'student') {
    const { data: student } = await supabase
      .from('students')
      .select('student_id, student_no, first_name, last_name, grade_level, section')
      .eq('profile_id', profile.profile_id)
      .single();
    return { profile, roleEntity: student, assignedClasses: [], linkedStudents: [] };
  }

  if (profile.role === 'admin') {
    return { profile, roleEntity: { admin_id: profile.profile_id }, assignedClasses: [], linkedStudents: [] };
  }

  const { data: guardian } = await supabase
    .from('guardians')
    .select('guardian_id, mobile_no, mobile_updated_at')
    .eq('profile_id', profile.profile_id)
    .single();
  const { data: links } = await supabase
    .from('parent_student_links')
    .select('relationship, is_primary_contact, students(student_id, student_no, first_name, last_name, grade_level, section)')
    .eq('guardian_id', guardian.guardian_id);

  const linkedStudents = (links || []).map((l) => ({
    ...l.students,
    relationship: l.relationship,
    is_primary_contact: l.is_primary_contact,
  }));
  return { profile, roleEntity: guardian, assignedClasses: [], linkedStudents };
}

function loadRoleContextLocal(db, profile) {
  if (profile.role === 'teacher') {
    const teacher = db.teachers.find((t) => t.profile_id === profile.profile_id) || null;
    const assignedClasses = teacher ? db.classes.filter((c) => c.teacher_id === teacher.teacher_id && c.is_active) : [];
    return { profile, roleEntity: teacher, assignedClasses, linkedStudents: [] };
  }
  if (profile.role === 'student') {
    const student = db.students.find((s) => s.profile_id === profile.profile_id) || null;
    return { profile, roleEntity: student, assignedClasses: [], linkedStudents: [] };
  }
  if (profile.role === 'admin') {
    return { profile, roleEntity: { admin_id: profile.profile_id }, assignedClasses: [], linkedStudents: [] };
  }
  const guardian = db.guardians.find((g) => g.profile_id === profile.profile_id) || null;
  const links = guardian ? db.parent_student_links.filter((l) => l.guardian_id === guardian.guardian_id) : [];
  const linkedStudents = links
    .map((l) => {
      const student = db.students.find((s) => s.student_id === l.student_id);
      return student ? { ...student, relationship: l.relationship, is_primary_contact: l.is_primary_contact } : null;
    })
    .filter(Boolean);
  return { profile, roleEntity: guardian, assignedClasses: [], linkedStudents };
}

export async function getCurrentSessionContext() {
  if (isSupabaseConfigured) {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    if (sessionErr) throw new Error('Sign-in failed. Please try again.');
    if (!sessionData?.session) return null;

    const { data: profile, error: rpcErr } = await supabase.rpc('link_authenticated_profile');
    if (rpcErr || !profile) {
      await supabase.auth.signOut();
      throw new Error('Account not authorized');
    }
    return loadRoleContextSupabase(profile);
  }

  const localSession = readLocalSession();
  if (!localSession?.email) return null;
  const db = readLocalDb();
  const profile = db.profiles.find((p) => p.email.toLowerCase() === localSession.email.toLowerCase() && p.is_active);
  if (!profile) {
    writeLocalSession(null);
    throw new Error('Account not authorized');
  }
  return loadRoleContextLocal(db, profile);
}

export async function signInWithEmailPassword({ email, password, role }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) throw new Error('Enter a valid email address.');
  if (!password) throw new Error('Enter your password.');
  if (!VALID_ROLES.includes(role)) throw new Error('Select a role (Teacher, Student, or Parent).');

  if (isSupabaseConfigured) {
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });
    if (authErr) throw new Error('Invalid email or password.');

    const { data: profile, error: rpcErr } = await supabase.rpc('link_authenticated_profile');
    if (rpcErr || !profile) {
      await supabase.auth.signOut();
      throw new Error('Account not authorized.');
    }
    if (profile.role !== role) {
      await supabase.auth.signOut();
      throw new Error(`Invalid role selected. This account is registered as ${profile.role}.`);
    }
    return loadRoleContextSupabase(profile);
  }

  const db = readLocalDb();
  const profile = db.profiles.find((p) => p.email.toLowerCase() === normalizedEmail && p.is_active);
  if (!profile) throw new Error('Invalid email or password.');

  const incomingHash = await hashPassword(password);
  const defaultHash = await hashPassword('Password123!');
  const storedHash = profile.password_hash || defaultHash;
  if (incomingHash !== storedHash) {
    throw new Error('Invalid email or password.');
  }
  if (profile.role !== role) {
    throw new Error(`Invalid role selected. This account is registered as ${profile.role}.`);
  }

  writeLocalSession({ email: profile.email, signed_in_at: new Date().toISOString() });
  return loadRoleContextLocal(db, profile);
}

export async function signUpWithEmailPassword({
  firstName,
  lastName,
  suffix = '',
  email,
  mobile,
  password,
  confirmPassword,
  role,
}) {
  const cleanFirst = String(firstName || '').trim();
  const cleanLast = String(lastName || '').trim();
  const cleanSuffix = String(suffix || '').trim();
  if (!cleanFirst) throw new Error('Enter your first name.');
  if (!cleanLast) throw new Error('Enter your last name.');

  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) throw new Error('Enter a valid email address.');

  const mobileCheck = validateAndNormalizePhMobile(mobile);
  if (!mobileCheck.valid) throw new Error(mobileCheck.error);

  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters.');
  }
  if (password !== confirmPassword) {
    throw new Error('Password and re-entered password do not match.');
  }
  if (!VALID_ROLES.includes(role)) {
    throw new Error('Select a role (Teacher, Student, or Parent).');
  }

  if (isSupabaseConfigured) {
    const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
    });
    if (signUpErr) throw new Error(signUpErr.message);
    if (!signUpData.session) {
      throw new Error('Registration created. Please verify your email before signing in.');
    }

    const { error: rpcErr } = await supabase.rpc('register_user_profile', {
      p_email: normalizedEmail,
      p_mobile_no: mobileCheck.normalized,
      p_role: role,
      p_first_name: cleanFirst,
      p_last_name: cleanLast,
      p_suffix: cleanSuffix,
    });
    if (rpcErr) {
      await supabase.auth.signOut();
      throw new Error(rpcErr.message);
    }
    await supabase.auth.signOut();
    return { email: normalizedEmail, role };
  }

  const db = readLocalDb();
  if (db.profiles.some((p) => p.email.toLowerCase() === normalizedEmail)) {
    throw new Error('Email address is already registered.');
  }
  if (
    db.guardians.some((g) => g.mobile_no === mobileCheck.normalized) ||
    db.profiles.some((p) => p.mobile_no === mobileCheck.normalized)
  ) {
    throw new Error('Mobile number is already registered.');
  }

  const passwordHash = await hashPassword(password);
  const profileId = generateLocalId('prof');
  const displayName = [cleanFirst, cleanLast, cleanSuffix].filter(Boolean).join(' ');

  db.profiles.push({
    profile_id: profileId,
    email: normalizedEmail,
    full_name: displayName,
    role,
    mobile_no: mobileCheck.normalized,
    password_hash: passwordHash,
    is_active: true,
    privacy_consented_at: null,
  });

  if (role === 'teacher') {
    db.teachers.push({
      teacher_id: generateLocalId('teach'),
      profile_id: profileId,
      employee_no: `TCH-${Date.now().toString().slice(-6)}`,
    });
  } else if (role === 'student') {
    db.students.push({
      student_id: generateLocalId('stud'),
      profile_id: profileId,
      student_no: `2026-${Date.now().toString().slice(-4)}`,
      first_name: cleanFirst,
      last_name: [cleanLast, cleanSuffix].filter(Boolean).join(' '),
      grade_level: 'Unassigned',
      section: 'Unassigned',
      is_active: true,
    });
  } else if (role === 'parent') {
    db.guardians.push({
      guardian_id: generateLocalId('guard'),
      profile_id: profileId,
      mobile_no: mobileCheck.normalized,
      mobile_updated_at: new Date().toISOString(),
    });
  }

  writeLocalDb(db);
  return { email: normalizedEmail, role };
}

export async function acceptPrivacyNotice(profileId) {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('profiles')
      .update({ privacy_consented_at: nowIso })
      .eq('profile_id', profileId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const db = readLocalDb();
  const idx = db.profiles.findIndex((p) => p.profile_id === profileId);
  if (idx !== -1) {
    db.profiles[idx] = { ...db.profiles[idx], privacy_consented_at: nowIso };
    writeLocalDb(db);
    return db.profiles[idx];
  }
  return null;
}

export async function signOutUser() {
  if (isSupabaseConfigured) {
    await supabase.auth.signOut();
  }
  writeLocalSession(null);
}
