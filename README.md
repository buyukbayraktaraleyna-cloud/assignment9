# Reading List — Assignment 11 (Authentication, Authorization and Roles)

The Reading List application from Assignment 10, now **multi-user**. Users register and log in, the API recognises them through **JSON Web Tokens**, every user works only with **their own books**, and changing or deleting authors is reserved for **administrators**.

The work for this assignment starts after the git tag `assignment10-final`.

Passwords are hashed with the native **`bcrypt`** package (not `bcryptjs`).

---

## 1. Requirements

- Node.js (current LTS) and npm
- Docker Desktop (includes Docker Compose)
- Git

## 2. How to install and run

All commands start from the repository root.

### 2.1 Start the database

```bash
docker compose up -d
```

This starts one container (`readinglist-mongo`) from the image `mongo:8`. Its port is published to this computer only (`127.0.0.1:27017`) and the data is kept in the named volume `mongo-data`.

### 2.2 Configure and start the server

```bash
cd server
copy .env.example .env      # Windows (macOS/Linux: cp .env.example .env)
npm install
```

Open `server/.env` and replace the placeholders. A strong `JWT_SECRET` can be generated with Node's `crypto` module:

```bash
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(48).toString('hex'))"
```

Then fill the database and create the administrator:

```bash
npm run seed          # empties users, authors and books, then inserts sample data
npm run seed-admin    # creates (or replaces) the administrator from ADMIN_EMAIL / ADMIN_PASSWORD
npm start             # or: npm run dev (restarts on file changes)
```

When everything is fine the server prints:

```
Connected to MongoDB
Server running on http://localhost:3000
```

If `JWT_SECRET` is missing or shorter than 32 characters, the server prints a clear message and exits with code 1 **before** it starts listening. If MongoDB is not reachable it prints `Could not connect to MongoDB: ...` and exits with code 1.

All scripts load the environment file with Node's own `--env-file=.env` option (no `dotenv`).

### 2.3 Start the client

In a second terminal:

```bash
cd client
copy .env.example .env      # Windows (macOS/Linux: cp .env.example .env)
npm install
npm run dev
```

Open http://localhost:5173 in the browser.

### 2.4 Ports and environment variables

| File | Variable | Example / default | Meaning |
|---|---|---|---|
| `server/.env` | `PORT` | `3000` | Port of the Express API |
| `server/.env` | `CLIENT_ORIGIN` | `http://localhost:5173` | The single origin allowed by CORS |
| `server/.env` | `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |
| `server/.env` | `JWT_SECRET` | *(random, at least 32 characters)* | Secret used to sign and verify tokens (HS256); no default on purpose |
| `server/.env` | `JWT_EXPIRES_IN` | `1h` | Token lifetime: seconds (`3600`) or a string such as `1h`, `15m`, `10s` |
| `server/.env` | `SEED_PASSWORD` | *(at least 8 characters)* | Password of every user created by `npm run seed` |
| `server/.env` | `ADMIN_EMAIL` | `admin@example.com` | Administrator created by `npm run seed-admin` |
| `server/.env` | `ADMIN_PASSWORD` | *(at least 8 characters)* | Password of that administrator |
| `client/.env` | `VITE_API_URL` | `http://localhost:3000` | Base URL of the API used by the React client |

The `.env` files are listed in `.gitignore` and are never committed. Only the `.env.example` files (with placeholders) are in the repository.

### 2.5 Seeded accounts

`npm run seed` creates these accounts, all with the password from `SEED_PASSWORD`:

| Email | Role | Books |
|---|---|---|
| `alice@example.com` | user | 5 |
| `bob@example.com` | user | 4 |
| `admin@example.com` | admin | 0 |

It also creates 6 authors and 9 books (5 genres, 4 rated, 4 with tags). Alice and Bob both own a book called *Dune*, which shows that the unique rule for books is **per owner**. The script is safe to run repeatedly and always disconnects when it finishes.

`npm run seed-admin` creates the administrator `ADMIN_EMAIL` with `ADMIN_PASSWORD`, or replaces the password and role of an existing account with that email. It exits with a clear message if the email or the password is missing or the password breaks the rules. Administrator accounts are **never** created through the API: registration ignores any `role` field.

---

## 3. API overview

| Method and path | Access | Success | Errors |
|---|---|---|---|
| `POST /api/auth/register` | Public | `201` user (no hash) | `400`, `409` |
| `POST /api/auth/login` | Public | `200` `{ token, user }` | `400`, `401` |
| `GET /api/me` | Authenticated | `200` user | `401` |
| `GET /api/books`, `GET /api/books/:id` | Authenticated, own books only | `200` | `400`, `401`, `404` |
| `POST /api/books` | Authenticated (owner taken from the token) | `201` | `400`, `401`, `409` |
| `PUT`, `PATCH /api/books/:id` | Authenticated, own books only | `200` | `400`, `401`, `404`, `409` |
| `DELETE /api/books/:id` | Authenticated, own books only | `204` | `400`, `401`, `404` |
| `GET /api/stats` | Authenticated, computed from the caller's books | `200` | `401` |
| `GET /api/authors`, `GET /api/authors/:id`, `POST /api/authors` | Authenticated | `200` / `201` | `400`, `401`, `404`, `409` |
| `PATCH /api/authors/:id` | Admin only | `200` | `400`, `401`, `403`, `404`, `409` |
| `DELETE /api/authors/:id` | Admin only | `204` | `400`, `401`, `403`, `404`, `409` (author still has books of any user) |

Status code rules:

- **401** — no token, a malformed, tampered or expired token, or a token whose user no longer exists. Always the same generic message and a `WWW-Authenticate: Bearer` header.
- **403** — the user is authenticated, but their role does not allow the action (a `user` changing or deleting an author).
- **404** — a book that does not exist **or** belongs to another user; the two cases are indistinguishable.

---

## 4. File organization

```
/
├─ compose.yaml                 MongoDB container
├─ server/
│  ├─ models/
│  │  ├─ User.js                email, passwordHash (select: false), role
│  │  ├─ Book.js                book with required owner, unique per owner
│  │  ├─ Author.js              unchanged
│  │  └─ toJSON.js              shared transform: id instead of _id, no __v, no passwordHash
│  ├─ middleware/
│  │  ├─ requestLogger.js       logs method, URL, status and duration
│  │  ├─ validateId.js          400 for a malformed :id
│  │  └─ auth.js                requireAuth, requireRole, generic 401 helper
│  ├─ config.js                 environment variables and the JWT_SECRET start-up check
│  ├─ passwords.js              password rules, bcrypt hashing (cost 12), dummy hash
│  ├─ tokens.js                 sign and verify JWTs (HS256 pinned)
│  ├─ server.js                 app, middleware order and routes
│  ├─ seed.js                   npm run seed
│  ├─ seed-admin.js             npm run seed-admin
│  └─ .env.example
├─ client/
│  ├─ src/
│  │  ├─ api/
│  │  │  ├─ request.js          shared fetch helper: Bearer header, 401 handler
│  │  │  ├─ auth.js             login, register, getMe
│  │  │  ├─ books.js
│  │  │  └─ authors.js
│  │  ├─ components/            book list, form, filters, authors, stats, paging
│  │  ├─ pages/
│  │  │  ├─ LoginPage.jsx       login and registration (mode toggle)
│  │  │  ├─ BooksPage.jsx       the reading list, signed-in user, log out
│  │  │  └─ ProfilePage.jsx     GET /api/me
│  │  ├─ AuthContext.jsx        AuthProvider and useAuth (session in localStorage)
│  │  ├─ ProtectedRoute.jsx     redirects to /login and back
│  │  ├─ App.jsx                routes
│  │  └─ main.jsx               BrowserRouter + AuthProvider
│  └─ .env.example
├─ .gitignore
└─ README.md
```

---

## 5. Middleware order

Registered in `server/server.js` in this order:

| # | Middleware | Reason for its position |
|---|---|---|
| 1 | `requestLogger` | First, so every request is logged, including preflights, 401s and errors; it logs only method, URL, status and duration, never a body or an `Authorization` header. |
| 2 | `cors({ origin: CLIENT_ORIGIN })` | Before `requireAuth`, so the browser's `OPTIONS` preflight is answered without a token. |
| 3 | `express.json()` | Before every route that reads `req.body`; a malformed body becomes a `400` in the error handler. |
| 4 | `POST /api/auth/register`, `POST /api/auth/login` | Public routes are registered **before** the protection lines. |
| 5 | `app.use("/api/me" \| "/api/books" \| "/api/stats" \| "/api/authors", requireAuth)` | Applied to path **prefixes**, so any route added later under these paths is protected automatically. |
| 6 | Per route: `requireRole("admin")` then `validateId` | `requireRole` needs `req.user` from `requireAuth`; it runs before `validateId` so a non-admin gets `403` without the id even being looked at. `validateId` rejects a malformed `:id` with `400` before the database is touched. |
| 7 | Route handlers | Every book query includes `owner: req.user._id`. |
| 8 | `app.use("/api", ...)` 404 fallback | After all routes: any unknown `/api` path gets a JSON `404`. |
| 9 | Error handler `(err, req, res, next)` | Last: malformed JSON and other client errors keep their `4xx`; everything else, including a database error during authentication, becomes a JSON `500`. |