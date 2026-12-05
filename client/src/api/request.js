// Read the API base URL from Vite environment variables
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

// The current token, kept in memory and set by the AuthContext.
// It is filled in before the first request of a reloaded page.
let authToken = null;

// Function registered by the AuthContext; called when the API answers 401
// to a request that carried a token (expired, tampered or deleted user)
let unauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// Shared helper used by every API function.
// Returns { data, headers } so callers can also read response headers.
export async function request(path, options = {}) {
  const { body, signal, method = "GET" } = options;

  // Remember which token this request used: the token may change
  // (log out / log in) while the request is still on its way
  const sentToken = authToken;

  const headers = {};
  // Set Content-Type only when a request body is present
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (sentToken) {
    headers.Authorization = `Bearer ${sentToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });

  // 204 No Content has no body to parse
  let data = null;
  if (response.status !== 204) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  // A 401 for a request that carried a token means the session is no
  // longer valid. A 401 without a token (e.g. a wrong password on the
  // login page) is just shown as an error and does not log anybody out.
  if (response.status === 401 && sentToken && unauthorizedHandler) {
    unauthorizedHandler();
  }

  // Turn an error response ({ error, details }) into a thrown Error
  if (!response.ok) {
    const error = new Error(
      data?.error || `Request failed with status ${response.status}`
    );
    error.status = response.status;
    error.details = Array.isArray(data?.details) ? data.details : [];
    throw error;
  }

  return { data, headers: response.headers };
}