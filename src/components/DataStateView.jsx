export default function DataStateView({
  loading = false,
  loadingText = 'Loading records...',
  error = '',
  onRetry = null,
  empty = false,
  emptyTitle = 'No records found',
  emptyDetail = 'There are no matching entries yet.',
  emptyAction = null,
  children,
}) {
  if (loading) {
    return (
      <div className="app-surface p-4 text-center" role="status" aria-live="polite">
        <div className="spinner-border text-primary mb-2" aria-hidden="true" />
        <p className="mb-0 text-secondary">{loadingText}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3" role="alert">
        <div>
          <strong>Could not load data:</strong> {error}
        </div>
        {onRetry && (
          <button type="button" className="btn btn-outline-danger btn-touch" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="app-surface p-4">
        <h2 className="h5 mb-1">{emptyTitle}</h2>
        <p className="text-secondary mb-3">{emptyDetail}</p>
        {emptyAction}
      </div>
    );
  }

  return children;
}
