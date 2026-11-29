// Read the API base URL from Vite environment variables
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

// Shared helper used by every API function.
// Returns { data, headers } so callers can also read response headers.
export async function request(path, options = {}) {
  const { body, signal, method = "GET" } = options;

  const headers = {};
  // Set Content-Type only when a request body is present
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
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