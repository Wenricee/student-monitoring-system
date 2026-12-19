export default function ToastBanner({ notice, onDismiss }) {
  if (!notice?.message) return null;

  const alertTypeMap = {
    success: 'alert-success',
    warning: 'alert-warning',
    error: 'alert-danger',
    info: 'alert-info',
  };
  const cls = alertTypeMap[notice.type] || 'alert-info';

  return (
    <div className={`alert ${cls} d-flex align-items-start justify-content-between gap-3 mb-3`} role="status" aria-live="polite">
      <div>
        {notice.title && <strong className="d-block">{notice.title}</strong>}
        <span>{notice.message}</span>
        {Array.isArray(notice.details) && notice.details.length > 0 && (
          <ul className="mb-0 mt-2 ps-3">
            {notice.details.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      {onDismiss && (
        <button type="button" className="btn btn-sm btn-outline-dark btn-touch" onClick={onDismiss} aria-label="Dismiss notification">
          Dismiss
        </button>
      )}
    </div>
  );
}
