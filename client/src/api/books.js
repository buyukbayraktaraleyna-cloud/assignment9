import { request } from "./request.js";

// Fetch one page of books; returns { books, total } where total comes
// from the X-Total-Count header (all matching books, before paging)
export async function getBooks(filters = {}, signal) {
  const params = new URLSearchParams();

  if (filters.q && filters.q.trim() !== "") {
    params.set("q", filters.q.trim());
  }
  if (filters.genre && filters.genre !== "all") {
    params.set("genre", filters.genre);
  }
  if (filters.read && filters.read !== "all") {
    params.set("read", filters.read);
  }
  if (filters.author && filters.author !== "all") {
    params.set("author", filters.author);
  }
  if (filters.tag && filters.tag.trim() !== "") {
    params.set("tag", filters.tag.trim());
  }
  if (filters.sort) {
    params.set("sort", filters.sort);
  }
  if (filters.order) {
    params.set("order", filters.order);
  }
  if (filters.limit) {
    params.set("limit", String(filters.limit));
  }
  if (filters.page) {
    params.set("page", String(filters.page));
  }

  const queryString = params.toString();
  const path = queryString ? `/api/books?${queryString}` : "/api/books";

  const { data, headers } = await request(path, { signal });
  return {
    books: data,
    total: Number(headers.get("X-Total-Count")) || 0,
  };
}

// Fetch current library statistics
export async function getStats(signal) {
  const { data } = await request("/api/stats", { signal });
  return data;
}

// Create a new book (POST)
export async function createBook(bookData) {
  const { data } = await request("/api/books", {
    method: "POST",
    body: bookData,
  });
  return data;
}

// Replace an existing book completely (PUT)
export async function replaceBook(id, bookData) {
  const { data } = await request(`/api/books/${id}`, {
    method: "PUT",
    body: bookData,
  });
  return data;
}

// Partially update an existing book (PATCH)
export async function patchBook(id, partialData) {
  const { data } = await request(`/api/books/${id}`, {
    method: "PATCH",
    body: partialData,
  });
  return data;
}

// Delete a book by id (DELETE)
export async function deleteBook(id) {
  await request(`/api/books/${id}`, { method: "DELETE" });
}