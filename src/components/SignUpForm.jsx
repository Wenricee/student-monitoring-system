import { useState } from 'react';
import PasswordInput from './PasswordInput';
import RoleCheckboxGroup from './RoleCheckboxGroup';
import { signUpWithEmailPassword } from '../data/authData';
import { validateAndNormalizePhMobile } from '../data/smsData';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpForm({ onSwitchToSignIn }) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [suffix, setSuffix] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState('student');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const errs = {};
    if (!firstName.trim()) errs.firstName = 'Enter your first name.';
    if (!lastName.trim()) errs.lastName = 'Enter your last name.';
    if (!EMAIL_REGEX.test(email.trim())) errs.email = 'Enter a valid email address.';
    const mobileCheck = validateAndNormalizePhMobile(mobile);
    if (!mobileCheck.valid) errs.mobile = mobileCheck.error;
    if (!password || password.length < 8) errs.password = 'Password must be at least 8 characters.';
    if (password !== confirm) errs.confirm = 'Passwords do not match.';
    if (!role) errs.role = 'Select a role.';

    setErrors(errs);
    setServerError('');
    setSuccess('');
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    try {
      const created = await signUpWithEmailPassword({
        firstName,
        lastName,
        suffix,
        email,
        mobile,
        password,
        confirmPassword: confirm,
        role,
      });
      setSuccess(`Account registered for ${created.email} (${created.role}). You can now sign in.`);
      setPassword('');
      setConfirm('');
    } catch (err) {
      setServerError(err.message || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="h3 mb-1">Create Your Account</h2>
      <p className="text-secondary mb-4">Register to get started</p>

      {serverError && (
        <div className="alert alert-danger" role="alert">
          {serverError}
        </div>
      )}
      {success && (
        <div className="alert alert-success" role="alert">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="row g-2 mb-3">
          <div className="col-12 col-sm-5">
            <label htmlFor="signup-first-name" className="form-label fw-semibold">
              First Name
            </label>
            <input
              id="signup-first-name"
              type="text"
              className={`form-control ${errors.firstName ? 'is-invalid' : ''}`}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First name"
              autoComplete="given-name"
              required
            />
            {errors.firstName && <div className="invalid-feedback">{errors.firstName}</div>}
          </div>
          <div className="col-12 col-sm-4">
            <label htmlFor="signup-last-name" className="form-label fw-semibold">
              Last Name
            </label>
            <input
              id="signup-last-name"
              type="text"
              className={`form-control ${errors.lastName ? 'is-invalid' : ''}`}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Last name"
              autoComplete="family-name"
              required
            />
            {errors.lastName && <div className="invalid-feedback">{errors.lastName}</div>}
          </div>
          <div className="col-12 col-sm-3">
            <label htmlFor="signup-suffix" className="form-label fw-semibold">
              Suffix
            </label>
            <input
              id="signup-suffix"
              type="text"
              className="form-control"
              value={suffix}
              onChange={(e) => setSuffix(e.target.value)}
              placeholder="Jr., III"
              autoComplete="honorific-suffix"
            />
          </div>
        </div>

        <div className="mb-3">
          <label htmlFor="signup-email" className="form-label fw-semibold">
            Email Address
          </label>
          <input
            id="signup-email"
            type="email"
            className={`form-control ${errors.email ? 'is-invalid' : ''}`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter email address"
            autoComplete="email"
            required
          />
          {errors.email && <div className="invalid-feedback">{errors.email}</div>}
        </div>

        <div className="mb-3">
          <label htmlFor="signup-mobile" className="form-label fw-semibold">
            Mobile Number
          </label>
          <input
            id="signup-mobile"
            type="tel"
            className={`form-control tabular-nums ${errors.mobile ? 'is-invalid' : ''}`}
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="Enter mobile number (09XXXXXXXXX or +639XXXXXXXXX)"
            autoComplete="tel"
            required
          />
          {errors.mobile && <div className="invalid-feedback">{errors.mobile}</div>}
        </div>

        <PasswordInput
          id="signup-password"
          label="Password"
          value={password}
          onChange={setPassword}
          placeholder="Enter password (min. 8 characters)"
          error={errors.password}
          autoComplete="new-password"
        />

        <PasswordInput
          id="signup-confirm"
          label="Re-enter Password"
          value={confirm}
          onChange={setConfirm}
          placeholder="Enter re-enter password"
          error={errors.confirm}
          autoComplete="new-password"
        />

        <RoleCheckboxGroup idPrefix="signup" selectedRole={role} onChange={setRole} error={errors.role} />

        <button type="submit" className="btn btn-primary btn-touch w-100 fw-semibold" disabled={busy}>
          {busy ? 'SIGNING UP...' : 'SIGN UP'}
        </button>
      </form>

      <div className="text-center mt-4 pt-3 border-top">
        <span className="text-secondary small">Already have an account? </span>
        <button
          type="button"
          className="btn btn-link p-0 fw-semibold align-baseline"
          onClick={onSwitchToSignIn}
        >
          Sign In
        </button>
      </div>
    </>
  );
}
