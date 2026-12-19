-- Versioned SQL Migration 002: Database Functions, Triggers, and RLS Policies (SRS Section 7.3 & FR-01..44)

-- Link authenticated Google user to pre-registered active profile on first sign-in (FR-01, FR-02, FR-03)
CREATE OR REPLACE FUNCTION public.link_authenticated_profile()
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_profile public.profiles;
BEGIN
  v_email := lower(auth.jwt() ->> 'email');
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Account not authorized';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE lower(email) = v_email AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not authorized';
  END IF;

  IF v_profile.auth_user_id IS NULL THEN
    UPDATE public.profiles
    SET auth_user_id = auth.uid()
    WHERE profile_id = v_profile.profile_id
    RETURNING * INTO v_profile;
  ELSIF v_profile.auth_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Account not authorized';
  END IF;

  RETURN v_profile;
END;
$$;

-- Helper: current teacher_id for logged-in user
CREATE OR REPLACE FUNCTION public.current_teacher_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.teacher_id
  FROM public.teachers t
  JOIN public.profiles p ON p.profile_id = t.profile_id
  WHERE p.auth_user_id = auth.uid() AND p.is_active = TRUE AND p.role = 'teacher';
$$;

-- Helper: current student_id for logged-in user
CREATE OR REPLACE FUNCTION public.current_student_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.student_id
  FROM public.students s
  JOIN public.profiles p ON p.profile_id = s.profile_id
  WHERE p.auth_user_id = auth.uid() AND p.is_active = TRUE AND p.role = 'student';
$$;

-- Helper: current guardian_id for logged-in user
CREATE OR REPLACE FUNCTION public.current_guardian_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.guardian_id
  FROM public.guardians g
  JOIN public.profiles p ON p.profile_id = g.profile_id
  WHERE p.auth_user_id = auth.uid() AND p.is_active = TRUE AND p.role = 'parent';
$$;

-- Atomic bulk attendance recording (FR-12, FR-25..29, NFR-14)
CREATE OR REPLACE FUNCTION public.record_class_attendance(
  p_class_id UUID,
  p_attendance_date DATE,
  p_entries JSONB
)
RETURNS SETOF public.attendance_records
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_teacher_id UUID;
BEGIN
  v_teacher_id := public.current_teacher_id();
  IF v_teacher_id IS NULL THEN
    RAISE EXCEPTION 'Access denied: only assigned teachers can record attendance.';
  END IF;

  IF p_attendance_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Future attendance dates are not allowed.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.classes c
    WHERE c.class_id = p_class_id AND c.teacher_id = v_teacher_id AND c.is_active = TRUE
  ) THEN
    RAISE EXCEPTION 'Access denied: you are not assigned to this class.';
  END IF;

  RETURN QUERY
  INSERT INTO public.attendance_records (class_id, student_id, attendance_date, status, remarks, recorded_by)
  SELECT
    p_class_id,
    (item ->> 'student_id')::UUID,
    p_attendance_date,
    item ->> 'status',
    COALESCE(item ->> 'remarks', ''),
    v_teacher_id
  FROM jsonb_array_elements(p_entries) AS item
  RETURNING *;
END;
$$;

-- Authorized attendance correction within school window (FR-13, FR-29, NFR-15)
CREATE OR REPLACE FUNCTION public.correct_attendance_record(
  p_attendance_id UUID,
  p_new_status TEXT,
  p_reason TEXT
)
RETURNS public.attendance_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_teacher_id UUID;
  v_window_days INTEGER;
  v_record public.attendance_records;
  v_updated public.attendance_records;
BEGIN
  v_teacher_id := public.current_teacher_id();
  IF v_teacher_id IS NULL THEN
    RAISE EXCEPTION 'Access denied: only assigned teachers can correct attendance.';
  END IF;

  IF char_length(trim(COALESCE(p_reason, ''))) < 5 THEN
    RAISE EXCEPTION 'Correction reason must be at least 5 characters.';
  END IF;

  SELECT r.* INTO v_record
  FROM public.attendance_records r
  JOIN public.classes c ON c.class_id = r.class_id
  WHERE r.attendance_id = p_attendance_id AND c.teacher_id = v_teacher_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access denied or attendance record not found.';
  END IF;

  SELECT COALESCE(MAX(correction_window_days), 7) INTO v_window_days FROM public.attendance_settings;
  IF (CURRENT_DATE - v_record.attendance_date) > v_window_days THEN
    RAISE EXCEPTION 'Correction window of % days has expired for this record.', v_window_days;
  END IF;

  UPDATE public.attendance_records
  SET status = p_new_status, updated_at = NOW()
  WHERE attendance_id = p_attendance_id
  RETURNING * INTO v_updated;

  INSERT INTO public.attendance_corrections (attendance_id, old_status, new_status, reason, corrected_by)
  VALUES (p_attendance_id, v_record.status, p_new_status, trim(p_reason), v_teacher_id);

  RETURN v_updated;
END;
$$;

-- Normalize Philippine mobile numbers before storing (FR-07, NFR-25)
CREATE OR REPLACE FUNCTION public.normalize_ph_mobile(p_raw TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean TEXT;
BEGIN
  v_clean := regexp_replace(COALESCE(p_raw, ''), '\s+|-', '', 'g');
  IF v_clean ~ '^09[0-9]{9}$' THEN
    RETURN '+63' || substring(v_clean FROM 2);
  ELSIF v_clean ~ '^\+639[0-9]{9}$' THEN
    RETURN v_clean;
  END IF;
  RAISE EXCEPTION 'Mobile number must use Philippine format 09XXXXXXXXX or +639XXXXXXXXX.';
END;
$$;
