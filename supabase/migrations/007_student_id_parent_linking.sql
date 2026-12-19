-- Versioned SQL Migration 007: Use Existing Student ID (student_no) for Parent Linking
-- Removes separate parent_link_codes table and replaces with student_no lookup.

DROP FUNCTION IF EXISTS public.generate_student_link_code();
DROP FUNCTION IF EXISTS public.request_parent_student_link(TEXT, TEXT);
DROP TABLE IF EXISTS public.parent_link_codes;

CREATE OR REPLACE FUNCTION public.request_parent_link_by_student_no(
  p_student_no TEXT,
  p_relationship TEXT DEFAULT 'Guardian'
)
RETURNS public.parent_student_links
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guardian_id UUID;
  v_student public.students;
  v_link public.parent_student_links;
BEGIN
  v_guardian_id := public.current_guardian_id();
  IF v_guardian_id IS NULL THEN
    RAISE EXCEPTION 'Only parent/guardian accounts can link to a student.';
  END IF;

  SELECT * INTO v_student
  FROM public.students
  WHERE upper(student_no) = upper(trim(COALESCE(p_student_no, '')))
    AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student ID not found. Please check the ID and try again.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.parent_student_links
    WHERE guardian_id = v_guardian_id
      AND student_id = v_student.student_id
      AND approval_status IN ('pending', 'approved')
  ) THEN
    RAISE EXCEPTION 'This student is already linked to your account.';
  END IF;

  INSERT INTO public.parent_student_links (guardian_id, student_id, relationship, is_primary_contact, approval_status)
  VALUES (v_guardian_id, v_student.student_id, COALESCE(NULLIF(trim(p_relationship), ''), 'Guardian'), TRUE, 'pending')
  ON CONFLICT (guardian_id, student_id)
  DO UPDATE SET approval_status = 'pending', relationship = EXCLUDED.relationship, created_at = NOW()
  RETURNING * INTO v_link;

  RETURN v_link;
END;
$$;
