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

---

## 6. Testing evidence

All requests below were run against a freshly seeded database (`npm run seed` and `npm run seed-admin`). Long tokens are written as `$ALICE_TOKEN`, `$BOB_TOKEN` and `$ADMIN_TOKEN` in the commands; they are the tokens returned by `POST /api/auth/login` for `alice@example.com`, `bob@example.com` and `admin@example.com`.

Ids used below: Alice `6b169400b0c2d4fb786b4a4b`, Bob `6b169400b0c2d4fb786b4a4c`, Frank Herbert `6b169400b0c2d4fb786b4a4e`, one of Bob's books `6b169400b0c2d4fb786b4a59`.

### 6.1 curl requests

#### 1. 201 — registration (no hash in the response)

```bash
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d '{"email":"carol@example.com","password":"carolpass1"}'
```

```http
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 153
ETag: W/"99-X1oR2Xvk4BMQdn4BkozQuUxzdrY"
Date: Mon, 07 Dec 2026 11:09:54 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b169402eb72208b6abf9f3b","email":"carol@example.com","role":"user","createdAt":"2026-12-07T11:09:54.630Z","updatedAt":"2026-12-07T11:09:54.630Z"}
```

The response contains `id`, `email`, `role`, `createdAt` and `updatedAt`, but **no `passwordHash`**: the shared `toJSON` transform removes it.

#### 2. 201 — registration with an extra `"role": "admin"` still creates a normal user

```bash
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d '{"email":"dave@example.com","password":"davepass12","role":"admin"}'
```

```http
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 152
ETag: W/"98-oBzaUn6DvCDdHbPqw5Z38nUz9U4"
Date: Mon, 07 Dec 2026 11:09:54 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b169402eb72208b6abf9f3c","email":"dave@example.com","role":"user","createdAt":"2026-12-07T11:09:54.984Z","updatedAt":"2026-12-07T11:09:54.984Z"}
```

The extra `"role":"admin"` field was ignored: the route only passes `email` and the hash to `User.create`, so the account is a normal `user`.

#### 3. 409 — duplicate email

```bash
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d '{"email":"carol@example.com","password":"carolpass1"}'
```

```http
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 53
ETag: W/"35-NOQPYJ3cv7c3StACFp1g1xDrMhw"
Date: Mon, 07 Dec 2026 11:09:55 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"An account with this email already exists"}
```

The `409` comes from MongoDB's **unique index** on `email` (error code `11000`), not from a search followed by an insert. `carol@example.com` was registered in request 1.

#### 4. 400 — invalid email

```bash
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d '{"email":"not-an-email","password":"password123"}'
```

```http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 79
ETag: W/"4f-EU9JrNz6B68K6IJU7+m7TtYIBuI"
Date: Mon, 07 Dec 2026 11:09:55 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["Email must be a valid email address"]}
```

The email format is checked by the schema's `match` rule; the Mongoose `ValidationError` becomes a `400`.

#### 5. 400 — password too short

```bash
curl --include -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d '{"email":"erin@example.com","password":"short"}'
```

```http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 50
ETag: W/"32-yKPTcGY2No8Bdpwo3cggLrytjXk"
Date: Mon, 07 Dec 2026 11:09:55 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Password must be at least 8 characters"}
```

The password rules (at least 8 characters, at most 72 bytes) are checked before hashing.

#### 6. 200 — login

```bash
curl --include -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"alice@example.com","password":"password123"}'
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 364
ETag: W/"16c-0kPxxTSlVjGRtZygBdUfsf0UuZs"
Date: Mon, 07 Dec 2026 11:09:56 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoidXNlciIsImlhdCI6MTc5NjY0MTc5NiwiZXhwIjoxNzk2NjQ1Mzk2LCJzdWIiOiI2YjE2OTQwMGIwYzJkNGZiNzg2YjRhNGIifQ.QYx6vAai_cA-rERgGqGmWH6EvLfMvsr0IS-n-bLwGwg","user":{"id":"6b169400b0c2d4fb786b4a4b","email":"alice@example.com","role":"user","createdAt":"2026-12-07T11:09:52.015Z","updatedAt":"2026-12-07T11:09:52.015Z"}}
```

The token payload holds only `sub` (the user id), `role`, `iat` and `exp`. The `user` object has no hash.

#### 7. 401 — wrong password

```bash
curl --include -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"alice@example.com","password":"wrongpass1"}'
```

```http
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 11:09:56 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

Same status, same body and same `WWW-Authenticate: Bearer` header as request 8 — even the `ETag` (a hash of the body) is identical.

#### 8. 401 — unknown email (same response as 7)

```bash
curl --include -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"nobody@example.com","password":"wrongpass1"}'
```

```http
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 37
ETag: W/"25-3YG4LRpklFolV4uVOnUIRm2hZA0"
Date: Mon, 07 Dec 2026 11:09:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid email or password"}
```

Identical to request 7: the client cannot tell whether the email exists.

#### 9. 200 — `GET /api/me`

```bash
curl --include http://localhost:3000/api/me -H "Authorization: Bearer $ALICE_TOKEN"
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 153
ETag: W/"99-3MzbIe6d/RhPnbziMfdUnKGkFj4"
Date: Mon, 07 Dec 2026 11:09:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b169400b0c2d4fb786b4a4b","email":"alice@example.com","role":"user","createdAt":"2026-12-07T11:09:52.015Z","updatedAt":"2026-12-07T11:09:52.015Z"}
```

`requireAuth` verified the token, loaded the user and put it in `req.user`.

#### 10. 401 — `GET /api/me` without a token

```bash
curl --include http://localhost:3000/api/me
```

```http
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 11:09:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

No `Authorization` header: generic message and `WWW-Authenticate: Bearer`.

#### 11. 401 — tampered token

```bash
curl --include http://localhost:3000/api/me -H "Authorization: Bearer $TAMPERED_TOKEN"
```

The tampered token that was sent:

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3OTY2NDE3OTMsImV4cCI6MTc5NjY0NTM5Mywic3ViIjoiNmIxNjk0MDBiMGMyZDRmYjc4NmI0YTRiIn0.ccushsf78H7I4NJK3nYx4kBTPJY6iwIiUonLl6i7Qxk
```

```http
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 11:09:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

**How it was produced:** `evidence/tamper.mjs` took Alice's valid token, decoded the payload (base64url), changed `"role":"user"` to `"role":"admin"`, encoded it again and kept the original header and signature. The signature no longer matches the payload, so `jwt.verify` throws a `JsonWebTokenError` (`invalid signature`) and the API answers `401`.

#### 12. 401 — expired token

```bash
curl --include http://localhost:3000/api/me -H "Authorization: Bearer $EXPIRED_TOKEN"
```

```http
HTTP/1.1 401 Unauthorized
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
Content-Length: 35
ETag: W/"23-5acMW0iwqotvKDNixkkFKwa08HY"
Date: Mon, 07 Dec 2026 11:10:01 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Authentication required"}
```

**How it was produced:** `server/scripts/make-expired-token.js` signed a token for Alice with the real `JWT_SECRET` and `expiresIn: 1` (one second); it was sent about three seconds later. `jwt.verify` throws a `TokenExpiredError`, which is a subclass of `JsonWebTokenError`, so the API answers `401`. (Setting `JWT_EXPIRES_IN=10s` in `.env`, restarting the server, logging in and waiting works the same way.)

#### 13. 404 — a book owned by another user

```bash
curl --include http://localhost:3000/api/books/6b169400b0c2d4fb786b4a59 -H "Authorization: Bearer $ALICE_TOKEN"
```

```http
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Mon, 07 Dec 2026 11:10:01 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
```

The id belongs to one of Bob's books. The query is `Book.findOne({ _id, owner: req.user._id })`, so for Alice the book simply does not exist: the answer is exactly the same as for an id that is not in the database.

#### 14. 201 — a book created with an `owner` in the body belongs to the authenticated user

```bash
curl --include -X POST http://localhost:3000/api/books -H "Authorization: Bearer $ALICE_TOKEN" -H "Content-Type: application/json" -d '{"title":"Evidence Book","author":"6b169400b0c2d4fb786b4a4e","year":2020,"owner":"6b169400b0c2d4fb786b4a4c"}'
```

```http
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b169409eb72208b6abf9f3f
Content-Type: application/json; charset=utf-8
Content-Length: 301
ETag: W/"12d-eHXZ7+Ri3KW9/RPMjmQLc3bZN5I"
Date: Mon, 07 Dec 2026 11:10:01 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b169409eb72208b6abf9f3f","owner":"6b169400b0c2d4fb786b4a4b","title":"Evidence Book","author":{"id":"6b169400b0c2d4fb786b4a4e","name":"Frank Herbert"},"year":2020,"genre":"other","read":false,"rating":null,"tags":[],"createdAt":"2026-12-07T11:10:01.576Z","updatedAt":"2026-12-07T11:10:01.576Z"}
```

The body says the owner is Bob (`...4a4c`), but the created book's `owner` is Alice (`...4a4b`): the server sets the owner from the token, and `owner` is not one of the fields copied from the body.

#### 15. 403 — a normal user deletes an author

```bash
curl --include -X DELETE http://localhost:3000/api/authors/6b169400b0c2d4fb786b4a4e -H "Authorization: Bearer $ALICE_TOKEN"
```

```http
HTTP/1.1 403 Forbidden
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 61
ETag: W/"3d-dDbf/B1Eo7LPZXyXNfiJvG4gFOA"
Date: Mon, 07 Dec 2026 11:10:01 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"You do not have permission to perform this action"}
```

Alice is authenticated (so not `401`) but her role is `user`; `requireRole("admin")` answers `403`.

#### 16. 409 — the administrator deletes an author who still has books

```bash
curl --include -X DELETE http://localhost:3000/api/authors/6b169400b0c2d4fb786b4a4e -H "Authorization: Bearer $ADMIN_TOKEN"
```

```http
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 55
ETag: W/"37-D353Pe7P6Ls2vHxJ8x42via4/yc"
Date: Mon, 07 Dec 2026 11:10:02 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete an author who still has books"}
```

The administrator is allowed, but Frank Herbert still has books (Alice's and Bob's *Dune*, and the book from request 14). The check `Book.exists({ author })` deliberately has **no owner filter**, so books of any user block the delete.

#### 17. 204 — the administrator deletes an author without books

```bash
curl --include -X DELETE http://localhost:3000/api/authors/6b16940aeb72208b6abf9f40 -H "Authorization: Bearer $ADMIN_TOKEN"
```

```http
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Mon, 07 Dec 2026 11:10:02 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

"Temporary Author" was created by the administrator just before (`POST /api/authors`) and has no books, so the delete succeeds with `204` and no body.

#### 18. `GET /api/stats` for Alice

```bash
curl --include http://localhost:3000/api/stats -H "Authorization: Bearer $ALICE_TOKEN"
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 110
ETag: W/"6e-SHUifQrmIPKAbkJc82Y5XKOSUA8"
Date: Mon, 07 Dec 2026 11:10:02 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":6,"read":3,"unread":3,"averageRating":4.67,"byGenre":{"fantasy":2,"fiction":2,"other":1,"science":1}}
```

Alice: her 5 seeded books plus the book from request 14.

#### 19. `GET /api/stats` for Bob

```bash
curl --include http://localhost:3000/api/stats -H "Authorization: Bearer $BOB_TOKEN"
```

```http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 109
ETag: W/"6d-pAsVdZmDnRIITs7lCQ5MdjBhacI"
Date: Mon, 07 Dec 2026 11:10:02 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":4,"read":1,"unread":3,"averageRating":3,"byGenre":{"fantasy":1,"fiction":1,"history":1,"science":1}}
```

Bob: his 4 seeded books. Different numbers from request 18, because both aggregation pipelines start with `{ $match: { owner: req.user._id } }`.

#### 20. Preflight (`OPTIONS`) for a request with an `Authorization` header

```bash
curl --include -X OPTIONS http://localhost:3000/api/books -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: authorization"
```

```http
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin, Access-Control-Request-Headers
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: authorization
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Length: 0
Date: Mon, 07 Dec 2026 11:10:03 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

The browser sends this `OPTIONS` request on its own before a cross-origin request with an `Authorization` header. It carries no token and still gets `204`, because `cors` is registered before `requireAuth`. See also Section 6.3.

### 6.2 MongoDB documents (`mongosh` inside the container)

```bash
docker exec -it readinglist-mongo mongosh readinglist
```

```js
readinglist> db.users.findOne()
{
  _id: ObjectId('6b169400b0c2d4fb786b4a4b'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$viIBP8UCaywcwHNa1md98eoXSod/c7JUnzIR8fCksO53P0.IhKVyi',
  role: 'user',
  __v: 0,
  createdAt: ISODate('2026-12-07T11:09:52.015Z'),
  updatedAt: ISODate('2026-12-07T11:09:52.015Z')
}
```

**What is stored and what is not:** the user has an `email` (stored in lower case), a `role` and a `passwordHash`. There is **no `password` field** anywhere: only the bcrypt hash is stored. The hash `$2b$12$...` tells the algorithm version (`2b`), the cost factor (`12`, i.e. 2^12 rounds) and then 22 characters of random **salt** followed by the actual hash, so the salt is kept inside the hash itself. This hash exists only in the database: it is excluded from queries by `select: false` and removed from every JSON response by the shared `toJSON` transform.

```js
readinglist> db.books.findOne()
{
  _id: ObjectId('6b169400b0c2d4fb786b4a54'),
  owner: ObjectId('6b169400b0c2d4fb786b4a4b'),
  title: 'Dune',
  author: ObjectId('6b169400b0c2d4fb786b4a4e'),
  year: 1965,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [ 'classic', 'space' ],
  __v: 0,
  createdAt: ISODate('2026-12-07T11:09:52.027Z'),
  updatedAt: ISODate('2026-12-07T11:09:52.027Z')
}
```

**How the owner and the author are stored:** both are stored as **`ObjectId` references**, not as copies of the user or the author. `owner` is the `_id` of Alice's user document and `author` is the `_id` of Frank Herbert's author document. The API replaces `author` with `{ id, name }` using `populate`, but never populates `owner`, so no user data (and never a hash) is sent with a book. The unique index `{ owner: 1, title: 1, author: 1 }` is why Alice and Bob can both own *Dune*.

### 6.3 Preflight in the browser (Network tab)

Written description of the browser's **Network** tab (Chrome DevTools, filter *All*) after logging in as Alice and loading the books page at `http://localhost:5173`:

- For every API call there are **two rows**: one with type **`preflight`** and method **`OPTIONS`**, and then the real request (`GET /api/books?...`, `GET /api/stats`, `GET /api/authors`) with type `fetch`.
- The preflight exists because the page (`http://localhost:5173`) and the API (`http://localhost:3000`) are different **origins**, and the real request carries an `Authorization` header, which is not a "simple" header. The browser therefore asks the server first.
- **Request headers of the `OPTIONS` request:** `Origin: http://localhost:5173`, `Access-Control-Request-Method: GET` and `Access-Control-Request-Headers: authorization`. There is **no** `Authorization` header: a preflight never carries the token.
- **Response:** status **`204 No Content`** with `Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE` and `Access-Control-Allow-Headers: authorization`. These three headers are what allowed the browser to send the real request.
- For `POST`/`PUT`/`PATCH` the preflight additionally lists `content-type` in `Access-Control-Request-Headers`, and the response allows `authorization,content-type`.
- The server log shows each preflight as its own line, e.g. `OPTIONS /api/stats 204 0.4 ms`, followed by `GET /api/stats 200 ...`.

The same preflight sent with curl is request 20 above.
