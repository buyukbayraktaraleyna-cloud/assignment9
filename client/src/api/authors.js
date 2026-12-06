import { request } from "./request.js";

// Fetch all authors, sorted by name on the server
export async function getAuthors(signal) {
  const { data } = await request("/api/authors", { signal });
  return data;
}

// Create a new author (POST)
export async function createAuthor(authorData) {
  const { data } = await request("/api/authors", {
    method: "POST",
    body: authorData,
  });
  return data;
}

// Delete an author; the server answers 409 if the author still has books
export async function deleteAuthor(id) {
  await request(`/api/authors/${id}`, { method: "DELETE" });
}
// Change an author (PATCH); the server allows this only for administrators
export async function updateAuthor(id, authorData) {
  const { data } = await request(`/api/authors/${id}`, {
    method: "PATCH",
    body: authorData,
  });
  return data;
}