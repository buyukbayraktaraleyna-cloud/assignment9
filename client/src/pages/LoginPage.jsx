import { useState } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "../AuthContext.jsx";

function LoginPage() {
  const { user, login, register, notice, clearNotice } = useAuth();
  const location = useLocation();

  // "login" or "register": one form, two modes
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState([]);

  // The page the visitor originally asked for (set by ProtectedRoute)
  const from = location.state?.from;
  const target = from ? `${from.pathname}${from.search ?? ""}` : "/";

  // Once a session exists (right after a successful login or register),
  // send the user back to the page they asked for
  if (user) {
    return <Navigate to={target} replace />;
  }

  const isLogin = mode === "login";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setErrorDetails([]);
    clearNotice();

    try {
      // The password only travels in the request body: it is never
      // stored, put in a URL or logged
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password);
      }
    } catch (err) {
      // Always show the server's own message
      setError(err.message || "Request failed.");
      setErrorDetails(err.details ?? []);
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = () => {
    setMode(isLogin ? "register" : "login");
    setError("");
    setErrorDetails([]);
  };

  return (
    <main style={{ maxWidth: "420px", margin: "3rem auto", padding: "1.5rem" }}>
      <h1>Reading List</h1>
      <h2>{isLogin ? "Log in" : "Create an account"}</h2>

      {notice && (
        <p role="status" style={{ padding: "0.75rem 1rem", backgroundColor: "#fef3c7", borderRadius: "6px" }}>
          {notice}
        </p>
      )}

      {error && (
        <div role="alert" style={{ padding: "0.75rem 1rem", backgroundColor: "#fee2e2", color: "#991b1b", borderRadius: "6px" }}>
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

      <form onSubmit={handleSubmit} style={{ display: "grid", gap: "0.75rem", marginTop: "1rem" }}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
            style={{ display: "block", width: "100%" }}
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={isLogin ? "current-password" : "new-password"}
            required
            style={{ display: "block", width: "100%" }}
          />
        </label>

        {/* Disabled while the request is in progress */}
        <button type="submit" disabled={submitting}>
          {submitting ? "Please wait..." : isLogin ? "Log in" : "Register"}
        </button>
      </form>

      <p>
        {isLogin ? "No account yet?" : "Already have an account?"}{" "}
        <button type="button" onClick={switchMode} disabled={submitting}>
          {isLogin ? "Register" : "Log in"}
        </button>
      </p>
    </main>
  );
}

export default LoginPage;