-- Versioned SQL Migration 004: Email/Password Sign-Up & Role Registration
-- Preserves existing profiles, teachers, students, and guardians tables without rebuilding.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS mobile_no TEXT;

-- Register an authenticated user's profile and role entity on Sign Up
CREATE OR REPLACE FUNCTION public.register_user_profile(
  p_email TEXT,
  p_mobile_no TEXT,
  p_role TEXT,
  p_first_name TEXT DEFAULT '',
  p_last_name TEXT DEFAULT '',
  p_suffix TEXT DEFAULT ''
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email TEXT;
  v_mobile TEXT;
  v_profile public.profiles;
  v_first TEXT;
  v_last TEXT;
  v_suffix TEXT;
  v_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  v_email := lower(trim(COALESCE(p_email, '')));
  IF v_email = '' THEN
    RAISE EXCEPTION 'Email address is required.';
  END IF;

  IF p_role NOT IN ('teacher', 'student', 'parent') THEN
    RAISE EXCEPTION 'Invalid role selected.';
  END IF;

  v_mobile := public.normalize_ph_mobile(p_mobile_no);

  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'Email address is already registered.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.guardians WHERE mobile_no = v_mobile)
     OR EXISTS (SELECT 1 FROM public.profiles WHERE mobile_no = v_mobile) THEN
    RAISE EXCEPTION 'Mobile number is already registered.';
  END IF;

  v_first := trim(COALESCE(p_first_name, ''));
  v_last := trim(COALESCE(p_last_name, ''));
  v_suffix := trim(COALESCE(p_suffix, ''));
  v_name := trim(concat_ws(' ', NULLIF(v_first, ''), NULLIF(v_last, ''), NULLIF(v_suffix, '')));
  IF v_name = '' THEN
    v_name := initcap(replace(split_part(v_email, '@', 1), '.', ' '));
  END IF;

  INSERT INTO public.profiles (auth_user_id, email, full_name, role, mobile_no, is_active)
  VALUES (auth.uid(), v_email, v_name, p_role, v_mobile, TRUE)
  RETURNING * INTO v_profile;

  IF p_role = 'teacher' THEN
    INSERT INTO public.teachers (profile_id, employee_no)
    VALUES (v_profile.profile_id, 'TCH-' || substring(v_profile.profile_id::TEXT, 1, 8));
  ELSIF p_role = 'student' THEN
    INSERT INTO public.students (profile_id, student_no, first_name, last_name, grade_level, section)
    VALUES (
      v_profile.profile_id,
      'STU-' || substring(v_profile.profile_id::TEXT, 1, 8),
      COALESCE(NULLIF(v_first, ''), v_name),
      trim(concat_ws(' ', NULLIF(v_last, ''), NULLIF(v_suffix, ''))),
      'Unassigned',
      'Unassigned'
    );
  ELSIF p_role = 'parent' THEN
    INSERT INTO public.guardians (profile_id, mobile_no, mobile_updated_at)
    VALUES (v_profile.profile_id, v_mobile, NOW());
  END IF;

  RETURN v_profile;
END;
$$;
