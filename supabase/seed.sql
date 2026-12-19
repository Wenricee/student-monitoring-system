-- Sample seed data for development and pilot setup (SRS Section 1.2 & 7.3)
-- Replace emails with real school Google accounts before production launch.

INSERT INTO public.attendance_settings (school_name, correction_window_days, absent_alert_threshold, late_alert_threshold)
VALUES ('Polytechnic University of the Philippines - Biñan Campus', 7, 3, 5)
ON CONFLICT DO NOTHING;

-- Pre-registered profiles (auth_user_id is linked automatically on first Google Sign-In)
INSERT INTO public.profiles (profile_id, email, full_name, role, is_active) VALUES
  ('10000000-0000-0000-0000-000000000001', 'elena.reyes@school.example.edu.ph', 'Elena Reyes', 'teacher', TRUE),
  ('10000000-0000-0000-0000-000000000002', 'juan.delacruz@school.example.edu.ph', 'Juan Dela Cruz', 'student', TRUE),
  ('10000000-0000-0000-0000-000000000003', 'maria.santos@school.example.edu.ph', 'Maria Clara Santos', 'student', TRUE),
  ('10000000-0000-0000-0000-000000000004', 'rosa.delacruz@school.example.edu.ph', 'Rosa Dela Cruz', 'parent', TRUE)
ON CONFLICT (email) DO NOTHING;

INSERT INTO public.teachers (teacher_id, profile_id, employee_no) VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'TCH-2026-001')
ON CONFLICT (employee_no) DO NOTHING;

INSERT INTO public.students (student_id, profile_id, student_no, first_name, last_name, grade_level, section) VALUES
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '2026-0001', 'Juan', 'Dela Cruz', 'Grade 7', 'Rizal'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', '2026-0002', 'Maria Clara', 'Santos', 'Grade 7', 'Rizal')
ON CONFLICT (student_no) DO NOTHING;

INSERT INTO public.guardians (guardian_id, profile_id, mobile_no, mobile_updated_at) VALUES
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', '+639171234567', NOW())
ON CONFLICT (profile_id) DO NOTHING;

INSERT INTO public.classes (class_id, teacher_id, subject, section, school_year, schedule) VALUES
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Math 7', 'Rizal', '2026-2027', 'Mon-Fri 08:00 AM - 09:00 AM'),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Science 7', 'Rizal', '2026-2027', 'Mon-Fri 09:15 AM - 10:15 AM')
ON CONFLICT DO NOTHING;

INSERT INTO public.class_enrollments (class_id, student_id) VALUES
  ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002'),
  ('50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001'),
  ('50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002')
ON CONFLICT (class_id, student_id) DO NOTHING;

INSERT INTO public.parent_student_links (guardian_id, student_id, relationship, is_primary_contact) VALUES
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Mother', TRUE)
ON CONFLICT (guardian_id, student_id) DO NOTHING;
