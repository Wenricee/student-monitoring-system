-- Versioned SQL Migration 006: Parent-Student Linking Codes, Approval Workflow, and Admin Management

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('teacher', 'student', 'parent', 'admin'));

ALTER TABLE public.parent_student_links
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.profiles(profile_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.parent_link_codes (
  code_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(student_id) ON DELETE CASCADE,
  code_value TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.attendance_settings
  ADD COLUMN IF NOT EXISTS notify_present BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS notify_absent BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_late BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS notify_excused BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS template_present TEXT NOT NULL DEFAULT 'Good day! [SCHOOL] informs you that your child, [STUDENT NAME], has been marked PRESENT today, [DATE], in [SUBJECT] - [SECTION]. Thank you.',
  ADD COLUMN IF NOT EXISTS template_absent TEXT NOT NULL DEFAULT 'Good day! [SCHOOL] informs you that your child, [STUDENT NAME], has been marked ABSENT today, [DATE], in [SUBJECT] - [SECTION]. Please contact the school if you have concerns.',
  ADD COLUMN IF NOT EXISTS template_late TEXT NOT NULL DEFAULT 'Good day! [SCHOOL] informs you that your child, [STUDENT NAME], has been marked LATE today, [DATE], in [SUBJECT] - [SECTION].',
  ADD COLUMN IF NOT EXISTS template_excused TEXT NOT NULL DEFAULT 'Good day! [SCHOOL] informs you that your child, [STUDENT NAME], has been marked EXCUSED today, [DATE], in [SUBJECT] - [SECTION].';

ALTER TABLE public.parent_link_codes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.auth_user_id = auth.uid() AND p.is_active = TRUE AND p.role = 'admin'
  );
$$;

CREATE POLICY link_codes_student_own ON public.parent_link_codes
  FOR SELECT TO authenticated
  USING (student_id = public.current_student_id() OR public.is_admin_user());

CREATE POLICY admin_all_links ON public.parent_student_links
  FOR ALL TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

CREATE POLICY admin_read_all_sms ON public.sms_notification_logs
  FOR SELECT TO authenticated
  USING (public.is_admin_user());

CREATE POLICY admin_update_settings ON public.attendance_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

CREATE OR REPLACE FUNCTION public.generate_student_link_code()
RETURNS public.parent_link_codes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id UUID;
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  v_i INTEGER;
  v_row public.parent_link_codes;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Only students can generate a parent linking code.';
  END IF;

  UPDATE public.parent_link_codes
  SET used_at = NOW()
  WHERE student_id = v_student_id AND used_at IS NULL;

  LOOP
    v_code := 'STU-';
    FOR v_i IN 1..6 LOOP
      v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::INTEGER, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.parent_link_codes WHERE code_value = v_code);
  END LOOP;

  INSERT INTO public.parent_link_codes (student_id, code_value, expires_at)
  VALUES (v_student_id, v_code, NOW() + INTERVAL '7 days')
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_parent_student_link(p_code TEXT, p_relationship TEXT DEFAULT 'Guardian')
RETURNS public.parent_student_links
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guardian_id UUID;
  v_code_row public.parent_link_codes;
  v_link public.parent_student_links;
BEGIN
  v_guardian_id := public.current_guardian_id();
  IF v_guardian_id IS NULL THEN
    RAISE EXCEPTION 'Only parent/guardian accounts can link to a student.';
  END IF;

  SELECT * INTO v_code_row
  FROM public.parent_link_codes
  WHERE upper(code_value) = upper(trim(COALESCE(p_code, '')))
    AND used_at IS NULL
    AND expires_at > NOW();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid or expired linking code. Ask your child to generate a new code.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.parent_student_links
    WHERE guardian_id = v_guardian_id AND student_id = v_code_row.student_id
  ) THEN
    RAISE EXCEPTION 'A link request or active connection already exists for this student.';
  END IF;

  INSERT INTO public.parent_student_links (guardian_id, student_id, relationship, is_primary_contact, approval_status)
  VALUES (v_guardian_id, v_code_row.student_id, COALESCE(NULLIF(trim(p_relationship), ''), 'Guardian'), TRUE, 'pending')
  RETURNING * INTO v_link;

  UPDATE public.parent_link_codes SET used_at = NOW() WHERE code_id = v_code_row.code_id;
  RETURN v_link;
END;
$$;
