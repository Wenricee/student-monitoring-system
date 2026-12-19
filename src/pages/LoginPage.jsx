import { useState } from 'react';
import PasswordInput from '../components/PasswordInput';
import RoleCheckboxGroup from '../components/RoleCheckboxGroup';
import SignUpForm from '../components/SignUpForm';
import { signInWithEmailPassword } from '../data/authData';
import { APP_CONFIG, isSupabaseConfigured } from '../data/supabaseClient';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage({ authError, onLoginSuccess }) {
  const [mode, setMode] = useState('signin');
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [signInRole, setSignInRole] = useState('teacher');
  const [signInErrors, setSignInErrors] = useState({});
  const [signInServerError, setSignInServerError] = useState(authError || '');
  const [signingIn, setSigningIn] = useState(false);

  async function handleSignInSubmit(event) {
    event.preventDefault();
    const errs = {};
    if (!EMAIL_REGEX.test(signInEmail.trim())) errs.email = 'Enter a valid email address.';
    if (!signInPassword) errs.password = 'Enter your password.';
    if (!signInRole) errs.role = 'Select a role.';
    setSignInErrors(errs);
    setSignInServerError('');
    if (Object.keys(errs).length > 0) return;

    setSigningIn(true);
    try {
      const session = await signInWithEmailPassword({
        email: signInEmail,
        password: signInPassword,
        role: signInRole,
      });
      onLoginSuccess(session);
    } catch (err) {
      setSignInServerError(err.message || 'Sign-in failed.');
    } finally {
      setSigningIn(false);
    }
  }

  const isSignUp = mode === 'signup';

  return (
    <div className="min-vh-100 d-flex flex-column align-items-center justify-content-center p-3 p-md-4">
      <main className="app-surface w-100" style={{ maxWidth: '520px' }}>
        <div className="p-4 pb-3 border-bottom d-flex align-items-center gap-2">
          <img src="/pup-logo.png" alt="" width="44" height="44" className="rounded-circle flex-shrink-0" />
          <div>
            <p className="text-uppercase small fw-semibold text-secondary mb-0">{APP_CONFIG.schoolName}</p>
            <h1 className="h5 mb-0">Student Attendance Monitoring System</h1>
          </div>
        </div>

        <div className="auth-slide-viewport">
          <div className={`auth-slide-track ${isSignUp ? 'is-signup' : ''}`}>
            <section className="auth-slide-pane p-4 p-md-5" aria-hidden={isSignUp} inert={isSignUp ? '' : undefined}>
              <h2 className="h3 mb-1">Welcome Back!</h2>
              <p className="text-secondary mb-4">Sign in to your account</p>

              {signInServerError && (
                <div className="alert alert-danger" role="alert">
                  {signInServerError}
                </div>
              )}

              <form onSubmit={handleSignInSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="signin-email" className="form-label fw-semibold">
                    Email Address
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    className={`form-control ${signInErrors.email ? 'is-invalid' : ''}`}
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder="Enter email"
                    autoComplete="email"
                    required
                  />
                  {signInErrors.email && <div className="invalid-feedback">{signInErrors.email}</div>}
                </div>

                <PasswordInput
                  id="signin-password"
                  label="Password"
                  value={signInPassword}
                  onChange={setSignInPassword}
                  placeholder="Enter password"
                  error={signInErrors.password}
                  autoComplete="current-password"
                />

                <RoleCheckboxGroup
                  idPrefix="signin"
                  selectedRole={signInRole}
                  onChange={setSignInRole}
                  error={signInErrors.role}
                />

                <button type="submit" className="btn btn-primary btn-touch w-100 fw-semibold" disabled={signingIn}>
                  {signingIn ? 'SIGNING IN...' : 'SIGN IN'}
                </button>
              </form>

              {!isSupabaseConfigured && (
                <p className="small text-secondary mt-3 mb-0">
                  Sandbox demo password: <code>Password123!</code> (e.g., <code>elena.reyes@school.example.edu.ph</code>)
                </p>
              )}

              <div className="text-center mt-4 pt-3 border-top">
                <span className="text-secondary small">Don&apos;t have an account? </span>
                <button
                  type="button"
                  className="btn btn-link p-0 fw-semibold align-baseline"
                  onClick={() => {
                    setSignInServerError('');
                    setMode('signup');
                  }}
                >
                  Sign Up
                </button>
              </div>
            </section>

            <section className="auth-slide-pane p-4 p-md-5" aria-hidden={!isSignUp} inert={!isSignUp ? '' : undefined}>
              <SignUpForm onSwitchToSignIn={() => setMode('signin')} />
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
