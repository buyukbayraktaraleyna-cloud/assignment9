import { Link } from "react-router";
import { useAuth } from "../AuthContext.jsx";
import { useCallback, useEffect, useState } from "react";
import {
  createBook,
  deleteBook,
  getBooks,
  getStats,
  patchBook,
  replaceBook,
} from "../api/books.js";
import {
  createAuthor,
  deleteAuthor,
  getAuthors,
  updateAuthor,
} from "../api/authors.js";

import AuthorManager from "../components/AuthorManager.jsx";
import BookForm from "../components/BookForm.jsx";
import BookList from "../components/BookList.jsx";
import Controls from "../components/Controls.jsx";
import Pagination from "../components/Pagination.jsx";
import Stats from "../components/Stats.jsx";

const DEFAULT_FILTERS = {
  q: "",
  genre: "all",
  read: "all",
  author: "all",
  tag: "",
  sort: "createdAt",
  order: "asc",
};
// Number of books shown on one page
const PAGE_SIZE = 5;

function BooksPage() {
  const { user, logout } = useAuth();
  // Only used to hide buttons; the server makes the real decision
  const isAdmin = user?.role === "admin";
  const [books, setBooks] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [editingBook, setEditingBook] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyBookId, setBusyBookId] = useState(null);
  const [authorSubmitting, setAuthorSubmitting] = useState(false);
  const [busyAuthorId, setBusyAuthorId] = useState(null);
  const [error, setError] = useState("");
    // Per-field messages of a 400 validation error ("details" from the server)
  const [errorDetails, setErrorDetails] = useState([]);

  // Show the server's message and, for a 400, its list of details
  const showError = (err, fallback) => {
    setError(err.message || fallback);
    setErrorDetails(err.details ?? []);
  };

  const clearError = () => {
    setError("");
    setErrorDetails([]);
  };

    const loadLibraryData = useCallback(
    async (signal) => {
      setLoading(true);
      clearError();

      try {
        const [booksResult, statsData] = await Promise.all([
          getBooks({ ...filters, page, limit: PAGE_SIZE }, signal),
          getStats(signal),
        ]);

        // If the current page became empty (for example after deleting
        // its last book), go back to the last page that still has books
        if (booksResult.books.length === 0 && page > 1) {
          setPage(Math.max(1, Math.ceil(booksResult.total / PAGE_SIZE)));
          return;
        }

        setBooks(booksResult.books);
        setTotal(booksResult.total);
        setStats(statsData);
      } catch (err) {
        if (err.name === "AbortError") {
          return;
        }
        showError(err, "Failed to load reading list data.");
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [filters, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadLibraryData(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadLibraryData]);

    // Load the authors for the select in the book form
  const loadAuthors = useCallback(async (signal) => {
    try {
      const data = await getAuthors(signal);
      setAuthors(data);
    } catch (err) {
      if (err.name === "AbortError") {
        return;
      }
      showError(err, "Failed to load authors.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAuthors(controller.signal);

    return () => {
      controller.abort();
    };
  }, [loadAuthors]);

    const handleFilterChange = (name, value) => {
    setFilters((prev) => ({
      ...prev,
      [name]: value,
    }));
    // A new filter starts again from the first page
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

 
  const handleFormSubmit = async (payload, bookId) => {
    setSubmitting(true);
    clearError();

    try {
      if (bookId !== null) {
        await replaceBook(bookId, payload);
        setEditingBook(null);
      } else {
        await createBook(payload);
      }
      await loadLibraryData();
      return true;
    } catch (err) {
      showError(err, "Failed to save book.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRead = async (book) => {
    const nextRead = !book.read;
    setBusyBookId(book.id);
    clearError();

    try {
      await patchBook(book.id, {
        read: nextRead,
        rating: nextRead ? book.rating : null,
      });
      await loadLibraryData();
    } catch (err) {
      showError(err, "Failed to update read status.");
    } finally {
      setBusyBookId(null);
    }
  };

  const handleChangeRating = async (bookId, nextRating) => {
    setBusyBookId(bookId);
    clearError();

    try {
      await patchBook(bookId, { rating: nextRating });
      await loadLibraryData();
    } catch (err) {
      showError(err, "Failed to update rating.");
    } finally {
      setBusyBookId(null);
    }
  };

    // Create an author, then reload the list from the server
  const handleAddAuthor = async (authorData) => {
    setAuthorSubmitting(true);
    clearError();

    try {
      await createAuthor(authorData);
      await loadAuthors();
      return true;
    } catch (err) {
      // A 409 (duplicate name) arrives here with the server's message
      showError(err, "Failed to add author.");
      return false;
    } finally {
      setAuthorSubmitting(false);
    }
  };
  // Update an author (admin only), then reload authors and books,
  // because the books show the author's name
  const handleUpdateAuthor = async (authorId, authorData) => {
    setBusyAuthorId(authorId);
    clearError();

    try {
      await updateAuthor(authorId, authorData);
      await Promise.all([loadAuthors(), loadLibraryData()]);
      return true;
    } catch (err) {
      // A 403 for a non-admin arrives here with the server's message
      showError(err, "Failed to update author.");
      return false;
    } finally {
      setBusyAuthorId(null);
    }
  };
  // Delete an author; the server answers 409 if the author still has books
  const handleDeleteAuthor = async (authorId) => {
    setBusyAuthorId(authorId);
    clearError();

    try {
      await deleteAuthor(authorId);
      // Clear the author filter if it pointed to the deleted author
      if (filters.author === authorId) {
        setFilters((prev) => ({ ...prev, author: "all" }));
      }
      await loadAuthors();
    } catch (err) {
      showError(err, "Failed to delete author.");
    } finally {
      setBusyAuthorId(null);
    }
  };

  const handleDeleteBook = async (bookId) => { 
    setBusyBookId(bookId);
    clearError();

    try {
      await deleteBook(bookId);
      if (editingBook?.id === bookId) {
        setEditingBook(null);
      }
      await loadLibraryData();
    } catch (err) {
      showError(err, "Failed to delete book.");
    } finally {
      setBusyBookId(null);
    }
  };

  return (
    <main style={{ maxWidth: "900px", margin: "0 auto", padding: "1.5rem" }}>
            <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1rem",
          flexWrap: "wrap",
        }}
      >
        <h1>Reading List</h1>
        {/* Who is signed in; user data is shown as text, never as HTML */}
        <div>
          Signed in as <strong>{user.email}</strong> ({user.role}){" "}
          <Link to="/profile">My account</Link>{" "}
          <button type="button" onClick={() => logout()}>
            Log out
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          style={{
            padding: "0.75rem 1rem",
            backgroundColor: "#fee2e2",
            color: "#991b1b",
            borderRadius: "6px",
          }}
        >
          <p style={{ margin: 0 }}>{error}</p>
          {errorDetails.length > 0 && (
            <ul style={{ margin: "0.5rem 0 0" }}>
              {errorDetails.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Stats stats={stats} loading={loading} />
      <hr />
      <BookForm
        authors={authors}
        editingBook={editingBook}
        onSubmit={handleFormSubmit}
        onCancelEdit={() => setEditingBook(null)} 
        submitting={submitting}
      />
      <hr />
            <AuthorManager
        authors={authors}
        isAdmin={isAdmin}
        onAddAuthor={handleAddAuthor}
        onUpdateAuthor={handleUpdateAuthor}
        onDeleteAuthor={handleDeleteAuthor}
        submitting={authorSubmitting}
        busyAuthorId={busyAuthorId}
      />
      <hr />
      <Controls
        authors={authors}
        filters={filters}
        onFilterChange={handleFilterChange}
        onReset={handleResetFilters}
      />
      <hr />
      <BookList
        books={books}
        total={total}
        loading={loading}
        busyBookId={busyBookId}
        onToggleRead={handleToggleRead}
        onChangeRating={handleChangeRating}
        onEdit={(book) => setEditingBook(book)}
        onDelete={handleDeleteBook}
      />
       <Pagination
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        onPageChange={setPage}
        disabled={loading}
      />
    </main>
  );
}

export default BooksPage;