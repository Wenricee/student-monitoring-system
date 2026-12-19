import { Link } from 'react-router-dom';

export default function AccessDeniedPage({ role }) {
  const homePath = role ? `/${role}` : '/login';

  return (
    <section className="app-surface p-4 p-md-5 mx-auto" style={{ maxWidth: '560px' }}>
      <h1 className="h4 text-danger mb-2">Access denied</h1>
      <p className="text-secondary mb-4">
        Your account role ({role || 'unassigned'}) does not have permission to view this page.
      </p>
      <Link to={homePath} className="btn btn-primary btn-touch">
        Return to my dashboard
      </Link>
    </section>
  );
}
