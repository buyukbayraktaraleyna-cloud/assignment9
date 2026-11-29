// Previous / next controls built from the total number of matching books
function Pagination({ page, totalPages, total, onPageChange, disabled }) {
  return (
    <nav aria-label="Pagination" className="pagination">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={disabled || page <= 1}
      >
        Previous
      </button>

      <span>
        {" "}
        Page {page} of {totalPages} ({total} books){" "}
      </span>

      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={disabled || page >= totalPages}
      >
        Next
      </button>
    </nav>
  );
}

export default Pagination;