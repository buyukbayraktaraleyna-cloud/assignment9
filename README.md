Reading List — Assignment 10 (MongoDB, Mongoose and Docker)

The Reading List application from Assignment 9, now backed by a real database. Books and authors are stored in MongoDB (running locally with Docker Compose) and accessed through Mongoose. Every book references an author, tags are embedded in the book, and the React client works with the same API style plus authors, tags and paging.

The work for this assignment starts after the git tag assignment9-final.

1. Requirements
Node.js (current LTS) and npm
Docker Desktop (includes Docker Compose)
Git
2. How to install and run

All commands start from the repository root.

2.1 Start the database
bash
docker compose up -d

This starts one container (readinglist-mongo) from the image mongo:8. Its port is published to this computer only (127.0.0.1:27017) and the data is kept in the named volume mongo-data, so it survives restarts.

Useful commands:

bash
docker compose ps        # is the container running?
docker compose logs mongo   # read the MongoDB logs
docker compose stop      # stop the container (data is kept)
docker compose down      # remove the container (data is kept in the volume)
docker compose down -v   # remove the container AND the volume (all data is deleted)
2.2 Start the server
bash
cd server
copy .env.example .env      # Windows (macOS/Linux: cp .env.example .env)
npm install
npm run seed                # empty both collections and insert sample data
npm run dev                 # start with node --watch

The server connects to MongoDB before it starts listening. If the database is not reachable it prints Could not connect to MongoDB: ... and exits with code 1. When everything is fine you see:

Connected to MongoDB
Server running on http://localhost:3000
2.3 Start the client

In a second terminal:

bash
cd client
copy .env.example .env      # Windows (macOS/Linux: cp .env.example .env)
npm install
npm run dev

Open http://localhost:5173 in the browser.

2.4 Ports and environment variables
Where	Variable	Default	Meaning
server/.env	PORT	3000	Port of the Express API
server/.env	CLIENT_ORIGIN	http://localhost:5173	The single origin allowed by CORS
server/.env	MONGODB_URI	mongodb://127.0.0.1:27017/readinglist	MongoDB connection string
client/.env	VITE_API_URL	http://localhost:3000	Base URL of the API used by the React client

The .env files are listed in .gitignore and are never committed. Only the .env.example files (with placeholder values) are in the repository.

2.5 npm scripts
Folder	Script	What it does
server	npm start	node --env-file=.env server.js
server	npm run dev	node --watch --env-file=.env server.js
server	npm run seed	node --env-file=.env seed.js — empties both collections, inserts 6 authors and 9 books, then disconnects. Safe to run repeatedly.
client	npm run dev	Vite development server
client	npm run build	Production build
3. File organization
/ (repository root)
├── compose.yaml              # one MongoDB service: mongo:8, 127.0.0.1:27017, named volume
├── server/
│   ├── models/
│   │   ├── toJSON.js         # shared toJSON transform (_id -> id, hide _id and __v)
│   │   ├── Author.js         # Author schema: name (unique), born
│   │   └── Book.js           # Book schema: validators, tags, unique index (title + author)
│   ├── server.js             # Express app: routes, error helper, connect-before-listen
│   ├── seed.js               # npm run seed
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── client/
│   ├── src/
│   │   ├── api/
│   │   │   ├── request.js    # shared fetch helper (errors, details, headers)
│   │   │   ├── books.js      # book and statistics requests
│   │   │   └── authors.js    # author requests
│   │   ├── components/
│   │   │   ├── AuthorManager.jsx  # add / delete authors
│   │   │   ├── BookForm.jsx       # add / edit a book (author select, tags)
│   │   │   ├── BookList.jsx       # list, toggle read, rating, edit, delete
│   │   │   ├── Controls.jsx       # search, genre, read, author, tag, sort, order
│   │   │   ├── Pagination.jsx     # previous / next / current page
│   │   │   └── Stats.jsx          # statistics panel
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   └── package.json
├── .gitignore
└── README.md

booksStore.js and validate.js from Assignment 9 were removed: their work now belongs to the Mongoose models and the routes.

4. API overview

All error responses have the shape { "error": "message" }. A validation failure also contains "details": [ ... ] with one message per failing field.

Authors
Method and path	Success	Errors
GET /api/authors (sorted by name)	200	—
GET /api/authors/:id	200	400, 404
POST /api/authors	201 + Location	400, 409
PATCH /api/authors/:id	200	400, 404, 409
DELETE /api/authors/:id (only without books)	204	400, 404, 409
Books
Method and path	Success	Errors
GET /api/books (query options below)	200 + X-Total-Count	400
GET /api/books/:id (author populated)	200	400, 404
POST /api/books	201 + Location	400, 409
PUT /api/books/:id	200	400, 404, 409
PATCH /api/books/:id	200	400, 404, 409
DELETE /api/books/:id	204	400, 404
GET /api/stats	200	—
Query options for GET /api/books
Parameter	Meaning
genre	one of fiction, non-fiction, science, history, fantasy, other
read	true or false
author	an author id
tag	books that have this tag (compared in lower case)
q	case-insensitive text in the title (the text is escaped before building the regular expression)
sort	title, year, rating or createdAt (default createdAt)
order	asc (default) or desc
limit, page	page size 1–50 (default 10) and page number (default 1)

Parameters can be combined. An invalid or repeated parameter (?genre=fiction&genre=history) answers 400. The body is an array of books; the number of all matching books (same filter, before paging) is sent in the X-Total-Count header. The page query and the count run at the same time with Promise.all.

Books without a rating when sorting by rating: MongoDB treats null as smaller than any number when sorting. So with sort=rating&order=asc the unrated books come first, and with sort=rating&order=desc they come last. A second sort key (_id) keeps the order of books with the same rating stable between pages.

5. Testing evidence (curl)

To be added.

6. Testing evidence (mongosh)

To be added.

7. Reasoning questions

To be added.

8. Self-study notes

To be added.

9. Challenges

To be added.