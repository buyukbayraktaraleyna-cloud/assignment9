import { useEffect, useState } from "react";
import { Link } from "react-router";
import { getMe } from "../api/auth.js";

// Shows the account as the server sees it (GET /api/me)
function ProfilePage() {
  const [me, setMe] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    getMe(controller.signal)
      .then((data) => setMe(data))
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError(err.message || "Failed to load your account.");
        }
      });

    return () => controller.abort();
  }, []);

  return (
    <main style={{ maxWidth: "600px", margin: "0 auto", padding: "1.5rem" }}>
      <h1>My account</h1>
      {error && <p role="alert">{error}</p>}
      {me ? (
        <dl>
          <dt>Email</dt>
          <dd>{me.email}</dd>
          <dt>Role</dt>
          <dd>{me.role}</dd>
          <dt>Member since</dt>
          <dd>{new Date(me.createdAt).toLocaleDateString()}</dd>
        </dl>
      ) : (
        !error && <p>Loading...</p>
      )}
      <Link to="/">Back to my books</Link>
    </main>
  );
}

export default ProfilePage;