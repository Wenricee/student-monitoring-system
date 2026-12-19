import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './components/AppShell';
import PrivacyConsentModal from './components/PrivacyConsentModal';
import { acceptPrivacyNotice, getCurrentSessionContext, signOutUser } from './data/authData';
import { APP_CONFIG } from './data/supabaseClient';
import AccessDeniedPage from './pages/AccessDeniedPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import ClassDetailsPage from './pages/ClassDetailsPage';
import LoginPage from './pages/LoginPage';
import ParentContactPage from './pages/ParentContactPage';
import ParentDashboardPage from './pages/ParentDashboardPage';
import ParentMonitoringPage from './pages/ParentMonitoringPage';
import ParentStudentsPage from './pages/ParentStudentsPage';
import ProfilePage from './pages/ProfilePage';
import StudentDashboardPage from './pages/StudentDashboardPage';
import StudentRecordsPage from './pages/StudentRecordsPage';
import StudentSummariesPage from './pages/StudentSummariesPage';
import TeacherAttendancePage from './pages/TeacherAttendancePage';
import TeacherClassesPage from './pages/TeacherClassesPage';
import TeacherDashboardPage from './pages/TeacherDashboardPage';
import TeacherHistoryPage from './pages/TeacherHistoryPage';
import TeacherReportsPage from './pages/TeacherReportsPage';
import TeacherSmsLogsPage from './pages/TeacherSmsLogsPage';

function RoleGuard({ allowedRole, currentRole, children }) {
  if (currentRole !== allowedRole) {
    return <AccessDeniedPage role={currentRole} />;
  }
  return children;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authError, setAuthError] = useState('');

  const refreshSession = useCallback(async () => {
    try {
      const ctx = await getCurrentSessionContext();
      setSession(ctx);
      setAuthError('');
    } catch (err) {
      setSession(null);
      setAuthError(err.message || 'Account not authorized');
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const handleSignOut = useCallback(async (reasonMessage = '') => {
    await signOutUser();
    setSession(null);
    setAuthError(typeof reasonMessage === 'string' ? reasonMessage : '');
  }, []);

  // FR-05 & NFR-12: automatically close session after 30 minutes of inactivity
  useEffect(() => {
    if (!session) return undefined;
    let timerId;

    function resetTimer() {
      clearTimeout(timerId);
      timerId = setTimeout(() => {
        handleSignOut('Your session ended after 30 minutes of inactivity. Please sign in again.');
      }, APP_CONFIG.inactivityLimitMs);
    }

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [session, handleSignOut]);

  async function handleAcceptPrivacy() {
    if (!session?.profile?.profile_id) return;
    await acceptPrivacyNotice(session.profile.profile_id);
    await refreshSession();
  }

  if (checkingSession) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center p-4" role="status">
        <div className="text-center">
          <div className="spinner-border text-primary mb-2" aria-hidden="true" />
          <p className="mb-0 text-secondary">Checking session...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <LoginPage
        authError={authError}
        onLoginSuccess={(nextSession) => {
          setAuthError('');
          setSession(nextSession);
        }}
      />
    );
  }

  const role = session.profile.role;
  const needsPrivacyConsent = !session.profile.privacy_consented_at;

  return (
    <BrowserRouter>
      {needsPrivacyConsent && (
        <PrivacyConsentModal
          userEmail={session.profile.email}
          onAccept={handleAcceptPrivacy}
          onDecline={() => handleSignOut('')}
        />
      )}

      <AppShell session={session} onSignOut={() => handleSignOut('')}>
        <Routes>
          <Route path="/" element={<Navigate to={`/${role}`} replace />} />
          <Route path="/login" element={<Navigate to={`/${role}`} replace />} />
          <Route path="/profile" element={<ProfilePage session={session} />} />

          <Route
            path="/teacher"
            element={
              <RoleGuard allowedRole="teacher" currentRole={role}>
                <TeacherDashboardPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/teacher/classes"
            element={
              <RoleGuard allowedRole="teacher" currentRole={role}>
                <TeacherClassesPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/teacher/classes/:classId"
            element={
              <RoleGuard allowedRole="teacher" currentRole={role}>
                <ClassDetailsPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/teacher/attendance"
            element={
              <RoleGuard allowedRole="teacher" currentRole={role}>
                <TeacherAttendancePage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/teacher/history"
            element={
              <RoleGuard allowedRole="teacher" currentRole={role}>
                <TeacherHistoryPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/teacher/reports"
            element={
              <RoleGuard allowedRole="teacher" currentRole={role}>
                <TeacherReportsPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/teacher/sms-logs"
            element={
              <RoleGuard allowedRole="teacher" currentRole={role}>
                <TeacherSmsLogsPage session={session} />
              </RoleGuard>
            }
          />

          <Route
            path="/student"
            element={
              <RoleGuard allowedRole="student" currentRole={role}>
                <StudentDashboardPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/student/classes/:classId"
            element={
              <RoleGuard allowedRole="student" currentRole={role}>
                <ClassDetailsPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/student/records"
            element={
              <RoleGuard allowedRole="student" currentRole={role}>
                <StudentRecordsPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/student/summaries"
            element={
              <RoleGuard allowedRole="student" currentRole={role}>
                <StudentSummariesPage session={session} />
              </RoleGuard>
            }
          />

          <Route
            path="/parent"
            element={
              <RoleGuard allowedRole="parent" currentRole={role}>
                <ParentDashboardPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/parent/students"
            element={
              <RoleGuard allowedRole="parent" currentRole={role}>
                <ParentStudentsPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/parent/monitoring"
            element={
              <RoleGuard allowedRole="parent" currentRole={role}>
                <ParentMonitoringPage session={session} />
              </RoleGuard>
            }
          />
          <Route
            path="/parent/contact"
            element={
              <RoleGuard allowedRole="parent" currentRole={role}>
                <ParentContactPage session={session} onSessionRefresh={refreshSession} />
              </RoleGuard>
            }
          />
          <Route
            path="/admin"
            element={
              <RoleGuard allowedRole="admin" currentRole={role}>
                <AdminDashboardPage session={session} />
              </RoleGuard>
            }
          />

          <Route path="*" element={<Navigate to={`/${role}`} replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
