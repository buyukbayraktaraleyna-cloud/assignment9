import express from "express";
import cors from "cors";
import mongoose from "mongoose";
// Imported first among local modules: it checks JWT_SECRET before anything else runs
import { PORT, CLIENT_ORIGIN, MONGODB_URI } from "./config.js";
import Author from "./models/Author.js";
import Book, { GENRES } from "./models/Book.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { validateId, isValidId } from "./middleware/validateId.js";
import User from "./models/User.js";
import {
  checkPasswordRules,
  hashPassword,
  verifyPassword,
  DUMMY_HASH,
  MAX_PASSWORD_BYTES,
} from "./passwords.js";
import { signToken } from "./tokens.js";
import {
  sendUnauthorized,
  requireAuth,
  requireRole,
} from "./middleware/auth.js";

const app = express();
// 1) Logger first, so every request is logged, including preflights and errors
app.use(requestLogger);
  
// Restrict CORS strictly to the configured single client origin
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    // Let the browser read these response headers (needed for paging)
    exposedHeaders: ["X-Total-Count", "Location"],
  })
);

// Parse incoming JSON bodies before route handlers
app.use(express.json());

// Translate database errors into HTTP responses in one place.
// Anything unknown is passed on to the error middleware as a real 500.
function handleDbError(err, res, next) {
  if (err instanceof mongoose.Error.ValidationError) {
    // One message per failing field
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: "Validation failed", details });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: `Invalid value for ${err.path}` });
  }

    // Duplicate key error raised by a unique index
  if (err.code === 11000) {
    let message = "A book with the same title and author already exists";
    if (err.keyPattern?.email) {
      message = "An account with this email already exists";
    } else if (err.keyPattern?.name) {
      message = "An author with this name already exists";
    }
    return res.status(409).json({ error: message });
  }
  return next(err);
}

// The fields a client may send for a book; everything else is ignored
const BOOK_FIELDS = ["title", "author", "year", "genre", "read", "rating", "tags"];

// Copy only the known book fields that were actually sent
function pickBookFields(body) {
  const source = body ?? {};
  const picked = {};
  for (const field of BOOK_FIELDS) {
    if (source[field] !== undefined) {
      picked[field] = source[field];
    }
  }
  return picked;
}

// Return an error message when "author" is not the id of an existing author
async function checkAuthor(authorId) {
  // A missing author is reported by the schema's "required" rule
  if (authorId === undefined) return null;
  if (!isValidId(authorId)) return "Author must be a valid author id";
  const exists = await Author.exists({ _id: authorId });
  return exists ? null : "Author does not exist";
}
const SORT_FIELDS = ["title", "year", "rating", "createdAt"];

// Escape characters that have a special meaning in regular expressions,
// so that a search like "c++" or "." is treated as plain text
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Parse a positive integer query value; returns null when it is invalid
function parsePositiveInt(value, fallback) {
  if (value === undefined) return fallback;
  if (!/^[1-9]\d*$/.test(value)) return null;
  return Number(value);
}

// Turn the query string of GET /api/books into a MongoDB filter and options.
// Returns { error } when a parameter is invalid or repeated.
function parseBooksQuery(query) {
  // Express turns a repeated parameter (?genre=a&genre=b) into an array
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      return { error: `Query parameter '${key}' must not be repeated` };
    }
  }

  const filter = {};

  if (query.genre !== undefined) {
    if (!GENRES.includes(query.genre)) {
      return { error: `Genre must be one of: ${GENRES.join(", ")}` };
    }
    filter.genre = query.genre;
  }

  if (query.read !== undefined) {
    if (query.read !== "true" && query.read !== "false") {
      return { error: "Read must be 'true' or 'false'" };
    }
    filter.read = query.read === "true";
  }

  if (query.author !== undefined) {
    if (!isValidId(query.author)) {
      return { error: "Author must be a valid author id" };
    }
    filter.author = query.author;
  }

  if (query.tag !== undefined) {
    // Tags are stored trimmed and lower case, so normalise the search too
    const tag = query.tag.trim().toLowerCase();
    if (tag.length === 0) {
      return { error: "Tag must not be empty" };
    }
    // Matching a single value against an array finds books that contain it
    filter.tags = tag;
  }

  if (query.q !== undefined && query.q.trim() !== "") {
    filter.title = { $regex: escapeRegex(query.q.trim()), $options: "i" };
  }

  const sortField = query.sort ?? "createdAt";
  if (!SORT_FIELDS.includes(sortField)) {
    return { error: `Sort must be one of: ${SORT_FIELDS.join(", ")}` };
  }

  const order = query.order ?? "asc";
  if (order !== "asc" && order !== "desc") {
    return { error: "Order must be 'asc' or 'desc'" };
  }

  const limit = parsePositiveInt(query.limit, 10);
  if (limit === null || limit > 50) {
    return { error: "Limit must be an integer between 1 and 50" };
  }

  const page = parsePositiveInt(query.page, 1);
  if (page === null) {
    return { error: "Page must be a positive integer" };
  }

  const direction = order === "asc" ? 1 : -1;

  return {
    filter,
    // _id as a second key keeps the order stable between pages
    sort: { [sortField]: direction, _id: direction },
    skip: (page - 1) * limit,
    limit,
  };
}

// POST /api/auth/register — public: create a normal user account
app.post("/api/auth/register", async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ error: "Email and password must be strings" });
    }

    const passwordError = checkPasswordRules(password);
    if (passwordError) {
      return res.status(400).json({ error: passwordError });
    }

    // Only email and the hash are passed on: a "role" (or any other field)
    // in the body is ignored, so registration always creates a "user".
    // A duplicate email is rejected by the unique index (11000 -> 409).
    const passwordHash = await hashPassword(password);
    const user = await User.create({ email, passwordHash });

    // toJSON removes passwordHash from the response
    return res.status(201).json(user);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});
// POST /api/auth/login — public: check the credentials and issue a token
app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ error: "Email and password must be strings" });
    }

    // Emails are stored in lower case, so the lookup is case-insensitive
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+passwordHash");

    // bcrypt runs exactly once in every case: against the real hash when the
    // user exists, otherwise against the dummy hash, so the response time
    // does not reveal whether the email is registered.
    // A password longer than 72 bytes can never be correct (registration
    // refuses it), and it is not cut down to 72 bytes here either.
    const tooLong = Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES;
    const hashToCheck = user && !tooLong ? user.passwordHash : DUMMY_HASH;
    const passwordMatches = await verifyPassword(password, hashToCheck);

    if (!user || tooLong || !passwordMatches) {
      // Same status, same message and same header for both cases
      return sendUnauthorized(res, "Invalid email or password");
    }

    const token = signToken(user);
    // toJSON removes passwordHash from the user object
    return res.status(200).json({ token, user });
  } catch (err) {
    return handleDbError(err, res, next);
  }
});
// ---------------------------------------------------------------------------
// Everything below needs a valid token.
// requireAuth is applied to path prefixes, so any route added later under
// these paths is protected automatically. The public routes are above.
// ---------------------------------------------------------------------------
app.use("/api/me", requireAuth);
app.use("/api/books", requireAuth);
app.use("/api/stats", requireAuth);
app.use("/api/authors", requireAuth);

// GET /api/me — the user the token belongs to (no hash, thanks to toJSON)
app.get("/api/me", (req, res) => {
  return res.status(200).json(req.user);
});

// GET /api/authors — all authors sorted by name
app.get("/api/authors", async (req, res, next) => {
  try {
    const authors = await Author.find().sort({ name: 1 });
    return res.status(200).json(authors);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// GET /api/authors/:id — one author
app.get("/api/authors/:id", validateId, async (req, res, next) => {
  try {
    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }

    return res.status(200).json(author);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// POST /api/authors — create an author (the unique index gives the 409)
app.post("/api/authors", async (req, res, next) => {
  try {
    // Pick only the known fields; an id in the body is ignored
    const { name, born } = req.body ?? {};
    const author = await Author.create({ name, born });

    return res
      .status(201)
      .location(`/api/authors/${author.id}`)
      .json(author);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// PATCH /api/authors/:id — admin only: change only the fields that were sent
app.patch("/api/authors/:id", requireRole("admin"), validateId, async (req, res, next) => {
  try {

    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }

    const body = req.body ?? {};
    if (body.name !== undefined) author.name = body.name;
    if (body.born !== undefined) author.born = body.born;

    // save() runs all schema validators on the whole document
    await author.save();
    return res.status(200).json(author);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// DELETE /api/authors/:id - only an author who has no books
app.delete("/api/authors/:id", requireRole("admin"), validateId, async (req, res, next) => {
  try {

    const author = await Author.findById(req.params.id);
    if (!author) {
      return res.status(404).json({ error: "Author not found" });
    }

    // MongoDB does not protect references, so we check it ourselves
    const hasBooks = await Book.exists({ author: author._id });
    if (hasBooks) {
      return res
        .status(409)
        .json({ error: "Cannot delete an author who still has books" });
    }

    await author.deleteOne();
    return res.status(204).end();
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// GET /api/books — filtered, sorted and paged list; total in X-Total-Count
app.get("/api/books", async (req, res, next) => {
  try {
    const parsed = parseBooksQuery(req.query);
        const { sort, skip, limit } = parsed;
    // Every book query includes the owner: a user only ever sees their own books
    const filter = { ...parsed.filter, owner: req.user._id };

    // Run the page query and the count (same filter, before paging) at the same time
    const [books, total] = await Promise.all([
      Book.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate("author", "name"),
      Book.countDocuments(filter),
    ]);

    res.set("X-Total-Count", String(total));
    return res.status(200).json(books);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// GET /api/stats — statistics computed by MongoDB on every request
app.get("/api/stats", async (req, res, next) => {
  try {
    // Two aggregation pipelines run at the same time:
    // one for the totals and one for the number of books per genre
    const [totals, genres] = await Promise.all([
      Book.aggregate([
        // Only the caller's books are counted
         { $match: { owner: req.user._id } },
         {
          $group: {
            _id: null,
            total: { $sum: 1 },
            read: { $sum: { $cond: ["$read", 1, 0] } },
            // $avg ignores null ratings and returns null when none is rated
            averageRating: { $avg: "$rating" },
          },
        },
      ]),
      Book.aggregate([
        { $match: { owner: req.user._id } },
        { $group: { _id: "$genre", count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    // With no books at all, $group returns an empty array
    const summary = totals[0] ?? { total: 0, read: 0, averageRating: null };

    // Only genres that have at least one book appear in the result
    const byGenre = {};
    for (const genre of genres) {
      byGenre[genre._id] = genre.count;
    }

    return res.status(200).json({
      total: summary.total,
      read: summary.read,
      unread: summary.total - summary.read,
      averageRating:
        summary.averageRating === null
          ? null
          : Number(summary.averageRating.toFixed(2)),
      byGenre,
    });
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// GET /api/crash — deliberate async error route to verify 500 error middleware
app.get("/api/crash", async (req, res, next) => {
  try {
    throw new Error("Intentional crash to test async error handling");
  } catch (err) {
    return next(err);
  }
});

// GET /api/books/:id — one book with its author populated
app.get("/api/books/:id", validateId, async (req, res, next) => {
  try {

    // populate replaces the author ObjectId with { id, name }
        // A book of another user is "not found", exactly like a missing one
    const book = await Book.findOne({
      _id: req.params.id,
      owner: req.user._id,
    }).populate("author", "name");
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }

    return res.status(200).json(book);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// POST /api/books — create a book; a duplicate is rejected by the unique index
app.post("/api/books", async (req, res, next) => {
  try {
    const data = pickBookFields(req.body);

    const authorError = await checkAuthor(data.author);
    if (authorError) {
      return res.status(400).json({ error: authorError });
    }

        // The owner comes from the token; pickBookFields already dropped any
    // "owner" sent in the body
    const book = await Book.create({ ...data, owner: req.user._id });
    await book.populate("author", "name");

    return res
      .status(201)
      .location(`/api/books/${book.id}`)
      .json(book);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// PUT /api/books/:id — replace a book with a complete body (find -> change -> save)
app.put("/api/books/:id", validateId, async (req, res, next) => {
  try {

        const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }

    const data = pickBookFields(req.body);

    const authorError = await checkAuthor(data.author);
    if (authorError) {
      return res.status(400).json({ error: authorError });
    }

    // Required fields come only from the body (missing ones fail validation);
    // optional fields that were omitted go back to their defaults
    book.title = data.title;
    book.author = data.author;
    book.year = data.year;
    book.genre = data.genre ?? "other";
    book.read = data.read ?? false;
    book.rating = data.rating ?? null;
    book.tags = data.tags ?? [];

    // save() validates the whole document and the unique index gives the 409
    await book.save();
    await book.populate("author", "name");

    return res.status(200).json(book);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});


// PATCH /api/books/:id — change only the fields sent (find -> change -> save)
app.patch("/api/books/:id", validateId, async (req, res, next) => {
  try {

        const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
    if (!book) {
      return res.status(404).json({ error: "Book not found" });
    }

    const data = pickBookFields(req.body);

    const authorError = await checkAuthor(data.author);
    if (authorError) {
      return res.status(400).json({ error: authorError });
    }

    // Apply only the fields that were sent
    book.set(data);

    // The whole document is validated, so the rating rule also works
    // when only "read" or only "rating" is sent
    await book.save();
    await book.populate("author", "name");

    return res.status(200).json(book);
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// DELETE /api/books/:id — delete a book and return 204 with no body
app.delete("/api/books/:id", validateId, async (req, res, next) => {
  try {

        const deleted = await Book.findOneAndDelete({
      _id: req.params.id,
      owner: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({ error: "Book not found" });
    }

    return res.status(204).end();
  } catch (err) {
    return handleDbError(err, res, next);
  }
});

// 404 fallback for any unmatched route under /api (avoids Express 4 wildcard)
app.use("/api", (req, res) => {
  return res.status(404).json({ error: "Not found" });
});

// Global error-handling middleware: malformed JSON and other client errors (4xx),
// everything else is a 500
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Malformed JSON in request body" });
  }

  // Errors raised by Express itself that already carry a 4xx status,
  // e.g. a URL that cannot be decoded (400) or a body that is too large (413)
  if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
    return res
      .status(err.status)
      .json({ error: err.expose ? err.message : "Bad request" });
  }

  console.error(err);
  return res.status(500).json({ error: "Something went wrong" });
});

// Connect to MongoDB first; only start listening once the connection works
async function start() {
  try {
    await mongoose.connect(MONGODB_URI, {
      // Fail fast instead of waiting 30 seconds when the database is down
      serverSelectionTimeoutMS: 5000,
    });
    console.log("Connected to MongoDB");
    // Make sure all indexes (e.g. unique ones) exist before accepting requests
    await Promise.all([Author.init(), Book.init(), User.init()]);
  } catch (err) {
    // Do not print the connection string: it may contain a password
    console.error(`Could not connect to MongoDB: ${err.message}`);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start();