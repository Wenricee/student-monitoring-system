export default function PaginationControls({ totalItems, pageSize = 25, currentPage, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const startItem = (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, currentPage * pageSize);

  return (
    <nav className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3" aria-label="Table pagination">
      <span className="text-secondary small tabular-nums">
        Showing {startItem} to {endItem} of {totalItems} records
      </span>
      <div className="d-flex gap-2">
        <button
          type="button"
          className="btn btn-outline-secondary btn-touch"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          Previous
        </button>
        <span className="d-inline-flex align-items-center px-2 small fw-semibold tabular-nums">
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          className="btn btn-outline-secondary btn-touch"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
