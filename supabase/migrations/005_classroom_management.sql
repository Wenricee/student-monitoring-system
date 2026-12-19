-- Versioned SQL Migration 005: Google Classroom-Inspired Class Management
-- Extends existing classes and class_enrollments tables without rebuilding.

ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS class_name TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS room_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS class_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE public.classes
SET class_name = COALESCE(class_name, subject || ' - ' || section),
    class_code = COALESCE(class_code, upper(substring(replace(class_id::TEXT, '-', ''), 1, 8)))
WHERE class_name IS NULL OR class_code IS NULL;

ALTER TABLE public.class_enrollments
  ADD COLUMN IF NOT EXISTS enrollment_status TEXT NOT NULL DEFAULT 'active'
  CHECK (enrollment_status IN ('active', 'removed', 'left'));

CREATE TABLE IF NOT EXISTS public.class_announcements (
  announcement_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(class_id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.teachers(teacher_id) ON DELETE RESTRICT,
  content TEXT NOT NULL CHECK (char_length(trim(content)) >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.class_work_items (
  work_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(class_id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.teachers(teacher_id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
  instructions TEXT NOT NULL DEFAULT '',
  item_type TEXT NOT NULL DEFAULT 'Activity' CHECK (item_type IN ('Activity', 'Assignment', 'Material')),
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.class_announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_work_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY announcements_read_scoped ON public.class_announcements
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.classes c WHERE c.class_id = class_announcements.class_id AND c.teacher_id = public.current_teacher_id())
    OR EXISTS (SELECT 1 FROM public.class_enrollments ce WHERE ce.class_id = class_announcements.class_id AND ce.student_id = public.current_student_id() AND ce.enrollment_status = 'active')
  );

CREATE POLICY announcements_insert_teacher ON public.class_announcements
  FOR INSERT TO authenticated
  WITH CHECK (
    teacher_id = public.current_teacher_id()
    AND EXISTS (SELECT 1 FROM public.classes c WHERE c.class_id = class_announcements.class_id AND c.teacher_id = public.current_teacher_id())
  );

CREATE POLICY classwork_read_scoped ON public.class_work_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.classes c WHERE c.class_id = class_work_items.class_id AND c.teacher_id = public.current_teacher_id())
    OR EXISTS (SELECT 1 FROM public.class_enrollments ce WHERE ce.class_id = class_work_items.class_id AND ce.student_id = public.current_student_id() AND ce.enrollment_status = 'active')
  );

CREATE POLICY classwork_insert_teacher ON public.class_work_items
  FOR INSERT TO authenticated
  WITH CHECK (
    teacher_id = public.current_teacher_id()
    AND EXISTS (SELECT 1 FROM public.classes c WHERE c.class_id = class_work_items.class_id AND c.teacher_id = public.current_teacher_id())
  );

CREATE OR REPLACE FUNCTION public.generate_unique_class_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  v_i INTEGER;
BEGIN
  LOOP
    v_code := '';
    FOR v_i IN 1..8 LOOP
      v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::INTEGER, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.classes WHERE class_code = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_teacher_class(
  p_class_name TEXT,
  p_subject TEXT,
  p_section TEXT,
  p_description TEXT DEFAULT '',
  p_school_year TEXT DEFAULT '2026-2027',
  p_room_number TEXT DEFAULT ''
)
RETURNS public.classes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_teacher_id UUID;
  v_created public.classes;
BEGIN
  v_teacher_id := public.current_teacher_id();
  IF v_teacher_id IS NULL THEN
    RAISE EXCEPTION 'Access denied: only teachers can create classes.';
  END IF;

  INSERT INTO public.classes (
    teacher_id, class_name, subject, section, description, school_year, room_number, schedule, class_code, is_active
  )
  VALUES (
    v_teacher_id,
    trim(p_class_name),
    trim(p_subject),
    trim(p_section),
    trim(COALESCE(p_description, '')),
    COALESCE(NULLIF(trim(p_school_year), ''), '2026-2027'),
    trim(COALESCE(p_room_number, '')),
    'TBA',
    public.generate_unique_class_code(),
    TRUE
  )
  RETURNING * INTO v_created;

  RETURN v_created;
END;
$$;

CREATE OR REPLACE FUNCTION public.regenerate_class_code(p_class_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_teacher_id UUID;
  v_new_code TEXT;
BEGIN
  v_teacher_id := public.current_teacher_id();
  IF v_teacher_id IS NULL THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  v_new_code := public.generate_unique_class_code();
  UPDATE public.classes
  SET class_code = v_new_code
  WHERE class_id = p_class_id AND teacher_id = v_teacher_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Class not found or access denied.';
  END IF;

  RETURN v_new_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_class_by_code(p_class_code TEXT)
RETURNS public.classes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student_id UUID;
  v_class public.classes;
BEGIN
  v_student_id := public.current_student_id();
  IF v_student_id IS NULL THEN
    RAISE EXCEPTION 'Only student accounts can join classes.';
  END IF;

  SELECT * INTO v_class
  FROM public.classes
  WHERE upper(class_code) = upper(trim(COALESCE(p_class_code, '')))
    AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid class code. Please check the code and try again.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.class_enrollments
    WHERE class_id = v_class.class_id AND student_id = v_student_id AND enrollment_status = 'active'
  ) THEN
    RAISE EXCEPTION 'You are already enrolled in this class.';
  END IF;

  INSERT INTO public.class_enrollments (class_id, student_id, enrollment_status)
  VALUES (v_class.class_id, v_student_id, 'active')
  ON CONFLICT (class_id, student_id)
  DO UPDATE SET enrollment_status = 'active', enrolled_at = NOW();

  RETURN v_class;
END;
$$;
