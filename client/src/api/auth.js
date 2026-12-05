import { request } from "./request.js";

// POST /api/auth/login — returns { token, user }
export async function login(email, password) {
  const { data } = await request("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return data;
}

// POST /api/auth/register — returns the new user (never a hash)
export async function register(email, password) {
  const { data } = await request("/api/auth/register", {
    method: "POST",
    body: { email, password },
  });
  return data;
}

// GET /api/me — the user the current token belongs to
export async function getMe(signal) {
  const { data } = await request("/api/me", { signal });
  return data;
}