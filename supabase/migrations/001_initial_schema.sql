-- Versioned SQL Migration 001: Initial Schema (SRS Section 7.3)
-- Creates all core tables, foreign keys, unique constraints, and validation checks.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.attendance_settings (
  setting_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_name TEXT NOT NULL DEFAULT 'Polytechnic University of the Philippines - Biñan Campus',
  correction_window_days INTEGER NOT NULL DEFAULT 7 CHECK (correction_window_days >= 1),
  absent_alert_threshold INTEGER NOT NULL DEFAULT 3 CHECK (absent_alert_threshold >= 1),
  late_alert_threshold INTEGER NOT NULL DEFAULT 5 CHECK (late_alert_threshold >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  profile_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('teacher', 'student', 'parent')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  privacy_consented_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teachers (
  teacher_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE NOT NULL REFERENCES public.profiles(profile_id) ON DELETE RESTRICT,
  employee_no TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS public.students (
  student_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE NOT NULL REFERENCES public.profiles(profile_id) ON DELETE RESTRICT,
  student_no TEXT UNIQUE NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  grade_level TEXT NOT NULL,
  section TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.guardians (
  guardian_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE NOT NULL REFERENCES public.profiles(profile_id) ON DELETE RESTRICT,
  mobile_no TEXT CHECK (mobile_no IS NULL OR mobile_no ~ '^\+639[0-9]{9}$'),
  mobile_updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.classes (
  class_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES public.teachers(teacher_id) ON DELETE RESTRICT,
  subject TEXT NOT NULL,
  section TEXT NOT NULL,
  school_year TEXT NOT NULL,
  schedule TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.class_enrollments (
  enrollment_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(class_id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(student_id) ON DELETE RESTRICT,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.parent_student_links (
  link_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_id UUID NOT NULL REFERENCES public.guardians(guardian_id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(student_id) ON DELETE RESTRICT,
  relationship TEXT NOT NULL,
  is_primary_contact BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (guardian_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.attendance_records (
  attendance_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(class_id) ON DELETE RESTRICT,
  student_id UUID NOT NULL REFERENCES public.students(student_id) ON DELETE RESTRICT,
  attendance_date DATE NOT NULL CHECK (attendance_date <= CURRENT_DATE),
  status TEXT NOT NULL CHECK (status IN ('Present', 'Absent', 'Late', 'Excused')),
  remarks TEXT NOT NULL DEFAULT '',
  recorded_by UUID NOT NULL REFERENCES public.teachers(teacher_id) ON DELETE RESTRICT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, student_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS public.attendance_corrections (
  correction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL REFERENCES public.attendance_records(attendance_id) ON DELETE RESTRICT,
  old_status TEXT NOT NULL CHECK (old_status IN ('Present', 'Absent', 'Late', 'Excused')),
  new_status TEXT NOT NULL CHECK (new_status IN ('Present', 'Absent', 'Late', 'Excused')),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 5),
  corrected_by UUID NOT NULL REFERENCES public.teachers(teacher_id) ON DELETE RESTRICT,
  corrected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sms_notification_logs (
  sms_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL REFERENCES public.attendance_records(attendance_id) ON DELETE RESTRICT,
  guardian_id UUID REFERENCES public.guardians(guardian_id) ON DELETE RESTRICT,
  trigger_status TEXT NOT NULL CHECK (trigger_status IN ('Absent', 'Late')),
  recipient_no TEXT NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Sent', 'Delivered', 'Retrying', 'Failed')),
  provider_message_id TEXT,
  error_message TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  flagged_for_review BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attendance_id, trigger_status)
);

CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON public.attendance_records (class_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance_records (student_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_sms_status_retry ON public.sms_notification_logs (status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON public.class_enrollments (student_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_student ON public.parent_student_links (student_id);
