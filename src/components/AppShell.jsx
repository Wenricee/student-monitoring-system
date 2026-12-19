import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { APP_CONFIG, isSupabaseConfigured } from '../data/supabaseClient';

const NAV_ITEMS_BY_ROLE = {
  teacher: [
    { to: '/teacher', label: 'Dashboard', end: true },
    { to: '/teacher/classes', label: 'Classes' },
    { to: '/teacher/attendance', label: 'Record Attendance' },
    { to: '/teacher/history', label: 'History' },
    { to: '/teacher/reports', label: 'Reports' },
    { to: '/teacher/sms-logs', label: 'SMS Logs' },
    { to: '/profile', label: 'Profile' },
  ],
  student: [
    { to: '/student', label: 'Dashboard', end: true },
    { to: '/student/records', label: 'Attendance Records' },
    { to: '/student/summaries', label: 'Summaries' },
    { to: '/profile', label: 'Profile' },
  ],
  parent: [
    { to: '/parent', label: 'Dashboard', end: true },
    { to: '/parent/students', label: 'Linked Students' },
    { to: '/parent/monitoring', label: 'Monitoring' },
    { to: '/parent/contact', label: 'Mobile Contact' },
    { to: '/profile', label: 'Profile' },
  ],
  admin: [
    { to: '/admin', label: 'Admin Dashboard', end: true },
    { to: '/profile', label: 'Profile' },
  ],
};

export default function AppShell({ session, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const role = session?.profile?.role || '';
  const navItems = NAV_ITEMS_BY_ROLE[role] || [];

  return (
    <div className="min-vh-100 d-flex flex-column">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="app-navbar text-white">
        <nav className="navbar navbar-expand-lg navbar-dark container-fluid px-3 px-lg-4 py-2" aria-label="Primary navigation">
          <NavLink
            className="navbar-brand fw-semibold ms-0 ps-0 me-3 d-flex align-items-center gap-2 app-brand-text"
            to={`/${role}`}
          >
            <img
              src="/pup-logo.png"
              alt=""
              width="38"
              height="38"
              className="rounded-circle bg-white flex-shrink-0"
            />
            <span>{APP_CONFIG.schoolName}</span>
          </NavLink>

          <button
            type="button"
            className="navbar-toggler btn-touch px-3 text-white border-light"
            aria-expanded={menuOpen}
            aria-controls="primary-navbar-menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            Menu
          </button>

          <div className={`collapse navbar-collapse ${menuOpen ? 'show' : ''}`} id="primary-navbar-menu">
            <ul className="navbar-nav me-auto gap-1 mt-2 mt-lg-0">
              {navItems.map((item) => (
                <li className="nav-item" key={item.to}>
                  <NavLink
                    to={item.to}
                    end={Boolean(item.end)}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) =>
                      `nav-link px-3 py-2 text-white ${isActive ? 'nav-active-pill' : 'opacity-90'}`
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>

            <div className="d-flex flex-wrap align-items-center gap-2 mt-2 mt-lg-0">
              <span className="small text-white-50 me-1">
                {session?.profile?.full_name} ({role})
              </span>
              <button type="button" className="btn btn-outline-light btn-touch" onClick={onSignOut}>
                Sign Out
              </button>
            </div>
          </div>
        </nav>
      </header>

      {!isSupabaseConfigured && (
        <div className="bg-warning-subtle border-bottom border-warning-subtle py-2">
          <div className="container small text-dark">
            <strong>Local Sandbox Mode:</strong> Running with local sample data because Supabase environment variables are not configured.
          </div>
        </div>
      )}

      <main id="main-content" className="container py-4 flex-grow-1">
        {children}
      </main>

      <footer className="border-top bg-white py-3 mt-auto">
        <div className="container d-flex flex-column flex-md-row justify-content-between gap-2 small text-secondary">
          <span>Student Attendance Monitoring System</span>
          <span>
            Privacy concerns (RA 10173): {APP_CONFIG.dpoName}, {APP_CONFIG.dpoEmail}
          </span>
        </div>
      </footer>
    </div>
  );
}
