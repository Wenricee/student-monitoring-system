-- Versioned SQL Migration 003: Row Level Security (RLS) Policies (SRS Section 7.3 & NFR-10)

ALTER TABLE public.attendance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parent_student_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_notification_logs ENABLE ROW LEVEL SECURITY;

-- Attendance settings: readable by any authenticated active user
CREATE POLICY settings_read_authenticated ON public.attendance_settings
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.auth_user_id = auth.uid() AND p.is_active = TRUE));

-- Profiles: own row only (FR-06, SRS 7.3)
CREATE POLICY profiles_read_own ON public.profiles
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid() AND is_active = TRUE);

CREATE POLICY profiles_update_consent_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid() AND is_active = TRUE)
  WITH CHECK (auth_user_id = auth.uid());

-- Teachers: own record
CREATE POLICY teachers_read_own ON public.teachers
  FOR SELECT TO authenticated
  USING (teacher_id = public.current_teacher_id());

-- Students: own row, teacher's enrolled students, or parent's linked students
CREATE POLICY students_read_scoped ON public.students
  FOR SELECT TO authenticated
  USING (
    student_id = public.current_student_id()
    OR EXISTS (
      SELECT 1 FROM public.class_enrollments ce
      JOIN public.classes c ON c.class_id = ce.class_id
      WHERE ce.student_id = students.student_id AND c.teacher_id = public.current_teacher_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.parent_student_links psl
      WHERE psl.student_id = students.student_id AND psl.guardian_id = public.current_guardian_id()
    )
  );

-- Guardians: parent reads/updates own row; teacher reads guardians of students in assigned classes
CREATE POLICY guardians_read_scoped ON public.guardians
  FOR SELECT TO authenticated
  USING (
    guardian_id = public.current_guardian_id()
    OR EXISTS (
      SELECT 1 FROM public.parent_student_links psl
      JOIN public.class_enrollments ce ON ce.student_id = psl.student_id
      JOIN public.classes c ON c.class_id = ce.class_id
      WHERE psl.guardian_id = guardians.guardian_id AND c.teacher_id = public.current_teacher_id()
    )
  );

CREATE POLICY guardians_update_own ON public.guardians
  FOR UPDATE TO authenticated
  USING (guardian_id = public.current_guardian_id())
  WITH CHECK (guardian_id = public.current_guardian_id());

-- Classes: assigned teacher, enrolled student, or parent of enrolled student
CREATE POLICY classes_read_scoped ON public.classes
  FOR SELECT TO authenticated
  USING (
    teacher_id = public.current_teacher_id()
    OR EXISTS (
      SELECT 1 FROM public.class_enrollments ce
      WHERE ce.class_id = classes.class_id AND ce.student_id = public.current_student_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.class_enrollments ce
      JOIN public.parent_student_links psl ON psl.student_id = ce.student_id
      WHERE ce.class_id = classes.class_id AND psl.guardian_id = public.current_guardian_id()
    )
  );

-- Class enrollments: teacher's classes, student's own, or parent's linked students
CREATE POLICY enrollments_read_scoped ON public.class_enrollments
  FOR SELECT TO authenticated
  USING (
    student_id = public.current_student_id()
    OR EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.class_id = class_enrollments.class_id AND c.teacher_id = public.current_teacher_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.parent_student_links psl
      WHERE psl.student_id = class_enrollments.student_id AND psl.guardian_id = public.current_guardian_id()
    )
  );

-- Parent-student links: parent's own links or teacher of enrolled student
CREATE POLICY parent_links_read_scoped ON public.parent_student_links
  FOR SELECT TO authenticated
  USING (
    guardian_id = public.current_guardian_id()
    OR EXISTS (
      SELECT 1 FROM public.class_enrollments ce
      JOIN public.classes c ON c.class_id = ce.class_id
      WHERE ce.student_id = parent_student_links.student_id AND c.teacher_id = public.current_teacher_id()
    )
  );

-- Attendance records: teacher read/insert/update for assigned classes; student & parent read-only
CREATE POLICY attendance_read_scoped ON public.attendance_records
  FOR SELECT TO authenticated
  USING (
    student_id = public.current_student_id()
    OR EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.class_id = attendance_records.class_id AND c.teacher_id = public.current_teacher_id()
    )
    OR EXISTS (
      SELECT 1 FROM public.parent_student_links psl
      WHERE psl.student_id = attendance_records.student_id AND psl.guardian_id = public.current_guardian_id()
    )
  );

CREATE POLICY attendance_insert_teacher ON public.attendance_records
  FOR INSERT TO authenticated
  WITH CHECK (
    recorded_by = public.current_teacher_id()
    AND EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.class_id = attendance_records.class_id AND c.teacher_id = public.current_teacher_id()
    )
  );

CREATE POLICY attendance_update_teacher ON public.attendance_records
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.class_id = attendance_records.class_id AND c.teacher_id = public.current_teacher_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.class_id = attendance_records.class_id AND c.teacher_id = public.current_teacher_id()
    )
  );

-- Attendance corrections: teacher read for assigned classes only (written via RPC)
CREATE POLICY corrections_read_teacher ON public.attendance_corrections
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.attendance_records r
      JOIN public.classes c ON c.class_id = r.class_id
      WHERE r.attendance_id = attendance_corrections.attendance_id
        AND c.teacher_id = public.current_teacher_id()
    )
  );

-- SMS notification logs: teacher read for assigned classes only (written via Edge Function)
CREATE POLICY sms_logs_read_teacher ON public.sms_notification_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.attendance_records r
      JOIN public.classes c ON c.class_id = r.class_id
      WHERE r.attendance_id = sms_notification_logs.attendance_id
        AND c.teacher_id = public.current_teacher_id()
    )
  );
