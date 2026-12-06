import { useState } from "react";

const INITIAL_AUTHOR = { name: "", born: "" };

// Turn the form values into the body the API expects
function toAuthorPayload(formData) {
  const payload = { name: formData.name.trim() };
  // "born" is optional: an empty field sends nothing on create
  if (formData.born !== "") {
    payload.born = Number(formData.born);
  }
  return payload;
}

function AuthorManager({
  authors,
  isAdmin,
  onAddAuthor,
  onUpdateAuthor,
  onDeleteAuthor,
  submitting,
  busyAuthorId,
}) {
  const [formData, setFormData] = useState(INITIAL_AUTHOR);
  // The author being edited inline (only possible for administrators)
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState(INITIAL_AUTHOR);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const success = await onAddAuthor(toAuthorPayload(formData));
    if (success) {
      setFormData(INITIAL_AUTHOR);
    }
  };

  const startEdit = (author) => {
    setEditingId(author.id);
    setEditData({ name: author.name, born: author.born ?? "" });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditData(INITIAL_AUTHOR);
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    const payload = toAuthorPayload(editData);
    // On update, an emptied "born" field removes the year
    if (editData.born === "") {
      payload.born = null;
    }
    // The row leaves edit mode only after the server confirmed the change
    const success = await onUpdateAuthor(editingId, payload);
    if (success) {
      cancelEdit();
    }
  };

  return (
    <section aria-label="Authors" className="authors-panel">
      <h2>Authors ({authors.length})</h2>

      {/* Any logged-in user may add authors */}
      <form onSubmit={handleSubmit} className="author-form">
        <label>
          Name
          <input
            type="text"
            name="name"
            value={formData.name}
            onChange={handleChange}
            maxLength={100}
            required
            placeholder="e.g. Ursula K. Le Guin"
          />
        </label>

        <label>
          Born
          <input
            type="number"
            name="born"
            value={formData.born}
            onChange={handleChange}
            placeholder="optional"
          />
        </label>

        <button type="submit" disabled={submitting}>
          {submitting ? "Adding..." : "Add Author"}
        </button>
      </form>

      {authors.length === 0 ? (
        <p className="empty-state">No authors yet.</p>
      ) : (
        <ul className="author-list">
          {authors.map((author) =>
            editingId === author.id ? (
              <li key={author.id}>
                <form onSubmit={handleEditSubmit} className="author-form">
                  <input
                    type="text"
                    name="name"
                    value={editData.name}
                    onChange={handleEditChange}
                    maxLength={100}
                    required
                    aria-label="Author name"
                  />
                  <input
                    type="number"
                    name="born"
                    value={editData.born}
                    onChange={handleEditChange}
                    placeholder="born (optional)"
                    aria-label="Born"
                  />
                  <button type="submit" disabled={busyAuthorId === author.id}>
                    Save
                  </button>
                  <button type="button" onClick={cancelEdit}>
                    Cancel
                  </button>
                </form>
              </li>
            ) : (
              <li key={author.id}>
                {author.name}
                {author.born ? ` (born ${author.born})` : ""}{" "}
                {/* Only administrators see these buttons; this only mirrors
                    the server's rule, which answers 403 for everyone else */}
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={busyAuthorId === author.id}
                      onClick={() => startEdit(author)}
                    >
                      Edit
                    </button>{" "}
                    <button
                      type="button"
                      disabled={busyAuthorId === author.id}
                      onClick={() => onDeleteAuthor(author.id)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </li>
            )
          )}
        </ul>
      )}
    </section>
  );
}

export default AuthorManager;