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

---

## 7. Reasoning questions

### 7.1 Order — `cors` registered after `requireAuth`

**Experiment:** I moved the `app.use(cors(...))` block below the four `app.use("/api/...", requireAuth)` lines, restarted the server and tried to log in as Alice in the browser.

**Observed:** the login page showed *Failed to fetch*. The browser console showed:

```
Access to fetch at 'http://localhost:3000/api/auth/login' from origin 'http://localhost:5173'
has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
Failed to load resource: net::ERR_FAILED    :3000/api/auth/login
```

The server log showed:

```
OPTIONS /api/auth/login 204 5.7 ms
POST /api/auth/login 200 335.2 ms
```

**Which request failed first and why:** the preflight `OPTIONS /api/auth/login` still succeeded, because the login route only handles `POST`, so the `OPTIONS` request fell through to the (now later) `cors` middleware. The **real `POST /api/auth/login` failed first**: its route is registered before `cors`, so its response had no `Access-Control-Allow-Origin` header and the browser refused to hand it to the page. Interesting detail: the server log shows `200` — the server *did* check the password and create a token; CORS did not stop the server, it only stopped the page from reading the answer. For the protected routes it would be worse: a preflight such as `OPTIONS /api/books` would reach `requireAuth` before `cors`, get a `401` without any CORS headers (a preflight never carries a token), and the browser would block the real request before it is even sent. That is why `cors` must be registered before `requireAuth`. After the experiment I restored the file with `git checkout server/server.js`.

### 7.2 Hashing — why bcrypt and not SHA-256

SHA-256 is a fast general-purpose hash, designed to hash large amounts of data quickly; bcrypt is designed to be **slow on purpose**, has a **cost factor** that can be raised as computers get faster, and includes a **random salt** in every hash, so equal passwords get different hashes and precomputed (rainbow) tables are useless.

**Experiment** (`node scripts/bcrypt-timing.js` in `server/`, average of three runs on my computer):

| Algorithm | Time for one hash | Guesses per second for an attacker (one core) |
|---|---|---|
| SHA-256 | 0.64 µs | about 1,500,000 |
| bcrypt, cost 10 | 44 ms | about 23 |
| bcrypt, cost 12 (used by the app) | 177 ms | about 6 |
| bcrypt, cost 14 | 703 ms | about 1.4 |

Every `+1` in the cost doubles the work, so cost 14 is 16 times slower than cost 10. For an attacker who has stolen the database this is the whole point: trying a password list against one bcrypt-14 hash is about a million times slower than against SHA-256. For my login route the same cost is paid on **every** login: at cost 12 a login takes about 0.2 s, which a user does not notice; at cost 14 every login would take about 0.7 s of CPU time, which makes the server noticeably slower under many logins and easier to overload. Cost 12 is a balance between the two.

### 7.3 Tampering — changing the role without re-signing

**Experiment:** I took Alice's valid token, decoded its payload, changed `"role":"user"` to `"role":"admin"`, encoded it again and kept the original signature (`evidence/tamper.mjs`, request 11 in Section 6).

**Observed:** `GET /api/me` answered `401` with `{"error":"Authentication required"}` and `WWW-Authenticate: Bearer`.

**Why:** the signature is an HMAC-SHA256 of the header and the payload, computed with `JWT_SECRET`. When the payload changes, the signature no longer matches, and `jwt.verify` throws a `JsonWebTokenError` (`invalid signature`); without the secret nobody can produce a matching signature. `jwt.decode` would have done no checking at all: it only base64-decodes the payload and would happily return `{ role: "admin", ... }` for the forged token. Using it for decisions would let **anyone** make themselves an administrator by editing a string, so `decode` is only good for looking inside a token (for example for debugging), never for deciding who may do what. My server only uses `jwt.verify`, and it even takes the role for decisions from the database, not from the token.

### 7.4 Status codes — one example each

- **401:** `GET /api/books` **without a token** (request 10 shows the same for `/api/me`). The server does not know who is asking. `403` would be wrong because "you are not allowed" makes no sense for an unknown person — the right answer is "authenticate first" (with `WWW-Authenticate: Bearer`). `404` would be wrong because the list does exist.
- **403:** **Alice** (`user`) sends `DELETE /api/authors/:id` (request 15). The server knows exactly who she is; she is just not allowed. `401` would be wrong: it tells the client to log in again, which would not help (and my client would even log her out). `404` would be wrong because the author exists and Alice can see it in `GET /api/authors`.
- **404:** Alice asks for **one of Bob's books** (request 13). For Alice this book does not exist. `403` would be wrong because it would confirm that the id is a real book belonging to someone else (an information leak). `401` would be wrong because Alice is authenticated.

### 7.5 Login messages — wrong password vs unknown email

**Experiment:** requests 7 and 8 in Section 6, and five timed requests of each kind (`curl -w "%{time_total}"`, `evidence/timing.cmd`).

**Observed:** both answers are identical: `401 Unauthorized`, `WWW-Authenticate: Bearer`, the same body `{"error":"Invalid email or password"}`, the same `Content-Length` and even the same `ETag` (which is a hash of the body). The times were also indistinguishable:

| | 5 measurements (seconds) |
|---|---|
| wrong password | 0.187, 0.190, 0.176, 0.205, 0.207 |
| unknown email | 0.215, 0.190, 0.190, 0.204, 0.188 |

Both ranges overlap (about 0.18–0.21 s) because the login always runs **one** bcrypt comparison: against the real hash, or against a dummy hash when the email is unknown. Without the dummy hash an unknown email would answer in a few milliseconds and the timing alone would reveal which emails are registered. **What could still leak:** the **registration** route answers `409 An account with this email already exists`, so anyone can test whether an email is registered there; tiny timing differences (one database lookup) might still be measurable with very many requests; and nothing limits how many attempts someone can make (no rate limiting).

### 7.6 Logout — does the old token still work?

**Experiment:** with the Network tab recording, I clicked **Log out** in the client. **No request** was sent to the API — the client only deletes the session from `localStorage` and returns to the login page. Then I sent a token that had been issued to Alice earlier (by the login in my evidence script, about 27 minutes before) with curl:

```http
HTTP/1.1 200 OK
...
{"id":"6b169400b0c2d4fb786b4a4b","email":"alice@example.com","role":"user", ...}
```

**Why it still works:** a JWT is **stateless**. The server checks only the signature and the `exp` claim; it keeps no list of sessions, so it never learns that the client "logged out". Anyone who copied the token can use it until it expires (up to one hour here). **To really invalidate it**, the server would need state: for example a **denylist** of revoked token ids (`jti`) kept until they expire, or a `tokenVersion` number stored on the user, put into the token, checked by `requireAuth` and increased on logout; or very short-lived access tokens combined with refresh tokens that the server can revoke.

### 7.7 Token storage

My client keeps the token and the user object in **`localStorage`** (key `readinglist.session`), and the token in memory for the request helper. The risk is **XSS (cross-site scripting)**: any JavaScript that runs on the page — injected through user text shown as HTML, or a compromised npm package — can read `localStorage` and send the token to an attacker, who can then use it from anywhere until it expires. (That is why the client never inserts user text as HTML; React escapes it.) If the token were stored in an **`httpOnly` cookie**, JavaScript could not read it at all, so XSS could no longer steal it. **New problem:** the browser then sends the cookie **automatically** with every request to the API, which opens the door to **CSRF** (cross-site request forgery): another site can make the user's browser send requests that carry the cookie. This needs `SameSite` cookies and/or CSRF tokens, and because client and API are on different origins it also needs `credentials: "include"` in `fetch` and `credentials: true` in CORS.

---

## 8. Self-study notes

**Why bcrypt only uses the first 72 bytes.** bcrypt uses the password as the key for the Blowfish key schedule, which takes at most 72 bytes; everything after that is silently ignored. So two long passwords with the same first 72 bytes would be treated as equal. I enforce the limit in `passwords.js` with `Buffer.byteLength(password, "utf8") > 72` → `400`. I count **bytes**, not characters, because in UTF-8 a character such as `ş` takes 2 bytes and an emoji 4. The login route also refuses a password over 72 bytes instead of letting bcrypt cut it.

**Removing the timing difference.** At start-up `passwords.js` creates `DUMMY_HASH`, a real bcrypt hash (cost 12) of 32 random bytes that nobody knows. The login route always calls `bcrypt.compare` exactly once — with the user's hash, or with `DUMMY_HASH` when the email is unknown — and only then decides. Both paths cost the same, as the measurements in 7.5 show.

**Generating a strong secret with `crypto`.** `randomBytes(48)` from `node:crypto` returns 48 cryptographically secure random bytes (384 bits); `.toString("hex")` turns them into 96 characters for the `.env` file. `config.js` refuses to start with a secret shorter than 32 characters, and there is deliberately no default value in the code.

**Options and error classes of `jwt.verify`.** I call `jwt.verify(token, secret, { algorithms: ["HS256"] })`. Pinning `algorithms` makes the library reject a token whose header names another algorithm (including `none`), so an attacker cannot choose how the token is checked. `jwt.sign` gets `algorithm`, `subject` (becomes `sub`) and `expiresIn` (adds `exp`). The errors: `TokenExpiredError` (valid signature but `exp` in the past, has `expiredAt`), `NotBeforeError` (an `nbf` claim in the future) and `JsonWebTokenError` (malformed token, invalid signature, wrong algorithm, missing token). The first two are subclasses of `JsonWebTokenError`, so `requireAuth` catches that one class for every client mistake and answers `401`; any other error goes to `next(err)` → `500`. One trap: `expiresIn` given as a **string of digits** is read as milliseconds (`"60"` = 60 ms), so `config.js` turns a value like `3600` into a number (seconds).

**The `WWW-Authenticate` header.** HTTP (RFC 9110) says a `401` response must include `WWW-Authenticate`, which tells the client which authentication scheme to use; for tokens it is `Bearer` (RFC 6750). It is what separates "you must authenticate" (`401`) from "you are not allowed" (`403`), which has no such header. My `sendUnauthorized` helper sets `WWW-Authenticate: Bearer` on every `401`, including the login failures.

**Producing an expired token.** `server/scripts/make-expired-token.js` signs a normal token for a user with the real secret and `expiresIn: 1` (second); after waiting a few seconds `jwt.verify` throws `TokenExpiredError`. Another way is to set `JWT_EXPIRES_IN=10s` in `.env`, restart the server, log in and wait 10 seconds.

**Refresh tokens (explained, not implemented).** The idea is to use two tokens: a short-lived **access token** (for example 5–15 minutes) that is sent with every request, and a long-lived **refresh token** that is only sent to one endpoint (e.g. `POST /api/auth/refresh`) to get a new access token. The refresh token is stored on the server side (or its id is), usually kept in an `httpOnly` cookie, and **rotated** on every use. Logout or a suspicious reuse deletes it on the server, so the user is really logged out at the latest when the current access token expires a few minutes later — solving the problem from 7.6 without checking the database on every request.

**Other things I looked up.** `select: false` in a Mongoose schema excludes a field from every query unless it is requested with `.select("+passwordHash")` (needed only in the login route). `Model.syncIndexes()` makes the indexes in MongoDB match the schema and drops outdated ones — I needed it because the old unique index `title_1_author_1` from Assignment 10 was still in the database.

---

## 9. Challenges

- **An old index survived the schema change.** After making the book index unique per owner, two users still could not own the same title, because MongoDB still had the old `title_1_author_1` unique index — Mongoose creates new indexes but never deletes old ones. I dropped it with `mongosh` and the seed script now calls `syncIndexes()`.
- **Forgetting `validateId` on the routes.** After deleting the inline id checks I first forgot to add `validateId` to the route definitions; a malformed id then reached the database and the answer was `Invalid value for _id` (a `CastError`). That message showed me exactly which layer had answered.
- **A `500` for a client error.** While testing I sent `/api/books/%BOOK%` (an unset cmd variable). Express could not decode the URL and the error handler turned it into a `500`. I extended the error handler so errors that already carry a `4xx` status keep it, and now the answer is `400`.
- **curl on Windows.** In PowerShell `curl` is an alias of another command and JSON quoting is different, so I used `curl.exe` in **cmd**, and later JSON body files to avoid quoting problems entirely.
- **Tokens expiring during manual tests.** One-hour tokens expired in the middle of my tests and suddenly everything was `401`. I wrote small helpers to log in and keep the token in a variable, and a script that produces an expired token on purpose.
- **Running commands in the wrong folder.** Several "Could not read package.json" errors came from running `npm` in the repository root instead of `server/` or `client/`. I settled on one terminal per job.
- **bcrypt and npm install scripts.** npm warned that `bcrypt`'s install script was not approved; I checked that the native module loaded correctly with a one-line test before continuing.
- **Confusing canceled requests.** In the Network tab some requests appeared as *canceled*; this is React `StrictMode` running effects twice in development, and my `AbortController` canceling the first run — not an error.
