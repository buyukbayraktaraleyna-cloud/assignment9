import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import * as authApi from "./api/auth.js";
import { setAuthToken, setUnauthorizedHandler } from "./api/request.js";

// Only the token and the user object are stored, never the password
const STORAGE_KEY = "readinglist.session";

// Read the saved session; anything unexpected is treated as "no session"
function readStoredSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.token === "string" && parsed.user && typeof parsed.user === "object") {
      return { token: parsed.token, user: parsed.user };
    }
  } catch {
    // Corrupt JSON or storage not available
  }
  return null;
}

function writeStoredSession(session) {
  try {
    if (session) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage not available: the session simply lives until the page is closed
  }
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    const stored = readStoredSession();
    // Runs during the very first render, before any child effect sends a
    // request, so a reloaded page sends its first request with the token
    setAuthToken(stored?.token ?? null);
    return stored;
  });

  // Short message shown on the login page, e.g. after the session expired
  const [notice, setNotice] = useState("");

  // One place that keeps the request helper, localStorage and state in step
  const saveSession = useCallback((nextSession) => {
    setAuthToken(nextSession?.token ?? null);
    writeStoredSession(nextSession);
    setSession(nextSession);
  }, []);

  const logout = useCallback(
    (message = "") => {
      saveSession(null);
      setNotice(message);
    },
    [saveSession]
  );

  const login = useCallback(
    async (email, password) => {
      // The state changes only after the server confirmed the credentials
      const { token, user } = await authApi.login(email, password);
      saveSession({ token, user });
      setNotice("");
      return user;
    },
    [saveSession]
  );

  const register = useCallback(
    async (email, password) => {
      await authApi.register(email, password);
      // Log the new user in right away with the same credentials
      return login(email, password);
    },
    [login]
  );

  const clearNotice = useCallback(() => setNotice(""), []);

  // When the API answers 401 to a request that carried a token,
  // the session is over: log out and explain why on the login page
  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout("Your session has expired. Please log in again.");
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      login,
      register,
      logout,
      notice,
      clearNotice,
    }),
    [session, login, register, logout, notice, clearNotice]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Hook used by components to read the session
export function useAuth() {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return context;
}