import { useState } from "react";

const INITIAL_AUTHOR = { name: "", born: "" };

function AuthorManager({
  authors,
  onAddAuthor,
  onDeleteAuthor,
  submitting,
  busyAuthorId,
}) {
  const [formData, setFormData] = useState(INITIAL_AUTHOR);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    // "born" is optional, so send it only when the user typed a year
    const payload = { name: formData.name.trim() };
    if (formData.born !== "") {
      payload.born = Number(formData.born);
    }

    const success = await onAddAuthor(payload);
    if (success) {
      setFormData(INITIAL_AUTHOR);
    }
  };

  return (
    <section aria-label="Authors" className="authors-panel">
      <h2>Authors ({authors.length})</h2>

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
          {authors.map((author) => (
            <li key={author.id}>
              {author.name}
              {author.born ? ` (born ${author.born})` : ""}{" "}
              <button
                type="button"
                disabled={busyAuthorId === author.id}
                onClick={() => onDeleteAuthor(author.id)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default AuthorManager;