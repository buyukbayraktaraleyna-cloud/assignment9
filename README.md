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

All requests were made on Windows (Command Prompt) against a freshly seeded database (npm run seed). The ids come from the seed data of that run. curl --include prints the status line, the headers and the body.

#	Request	Expected
1	GET /api/stats before a change	200
2	List with a combination of query parameters	200
3	One book with the populated author	200
4	Create a book	201
5	Duplicate book, title in different case	409
6	Invalid body	400
7	A rating sent for a book that is not read	400
8	Malformed id	400
9	Well-formed id that does not exist	404
10	A book with an author id that does not exist	400
11	Delete an author who still has books	409
12	Delete a book	204
13	The same delete repeated	404
14	GET /api/stats after the changes	200
5.1 GET /api/stats before a change (200)
bat
curl --include http://localhost:3000/api/stats
http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 111
ETag: W/"6f-Wl5WSRDIam1kVKGUmA0wdwWmiIs"
Date: Sun, 29 Nov 2026 16:15:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":4,"unread":5,"averageRating":4.5,"byGenre":{"fantasy":3,"fiction":3,"history":1,"science":2}}
5.2 List with a combination of query parameters (200, X-Total-Count)
bat
curl --include "http://localhost:3000/api/books?genre=fiction&read=true&sort=year"
http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 2
Content-Type: application/json; charset=utf-8
Content-Length: 540
ETag: W/"21c-/wKmeEFSudoCmzhHa5/4xxjmKuE"
Date: Sun, 29 Nov 2026 16:15:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"id":"6b0c4f49b493e3a6446fb5d1","title":"Animal Farm","author":{"id":"6b0c4f49b493e3a6446fb5c9","name":"George Orwell"},"year":1945,"genre":"fiction","read":true,"rating":4,"tags":[],"createdAt":"2026-11-29T16:14:01.227Z","updatedAt":"2026-11-29T16:14:01.227Z"},{"id":"6b0c4f49b493e3a6446fb5d0","title":"1984","author":{"id":"6b0c4f49b493e3a6446fb5c9","name":"George Orwell"},"year":1949,"genre":"fiction","read":true,"rating":5,"tags":["dystopia","classic"],"createdAt":"2026-11-29T16:14:01.227Z","updatedAt":"2026-11-29T16:14:01.227Z"}]
5.3 One book with the populated author (200)
bat
curl --include http://localhost:3000/api/books/6b0c4f49b493e3a6446fb5ce
http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 272
ETag: W/"110-dl8rHPqoeKMqmkeWbs6DnUbbz4I"
Date: Sun, 29 Nov 2026 16:15:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b0c4f49b493e3a6446fb5ce","title":"Dune","author":{"id":"6b0c4f49b493e3a6446fb5c8","name":"Frank Herbert"},"year":1965,"genre":"fantasy","read":true,"rating":5,"tags":["classic","space"],"createdAt":"2026-11-29T16:14:01.227Z","updatedAt":"2026-11-29T16:14:01.227Z"}
5.4 Create a book (201 with Location header)
bat
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" -d "{\"title\":\"Homage to Catalonia\",\"author\":\"6b0c4f49b493e3a6446fb5c9\",\"year\":1938,\"genre\":\"history\",\"tags\":[\"Spain\",\"  War \"]}"
http
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Location: /api/books/6b0c4fbd1655a8e7d4f7c518
Content-Type: application/json; charset=utf-8
Content-Length: 287
ETag: W/"11f-Hmdt39NJY/LTuBv7RMheRdEChVo"
Date: Sun, 29 Nov 2026 16:15:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"id":"6b0c4fbd1655a8e7d4f7c518","title":"Homage to Catalonia","author":{"id":"6b0c4f49b493e3a6446fb5c9","name":"George Orwell"},"year":1938,"genre":"history","read":false,"rating":null,"tags":["spain","war"],"createdAt":"2026-11-29T16:15:57.440Z","updatedAt":"2026-11-29T16:15:57.440Z"}
5.5 Duplicate book, title in different case (409 from the unique index)
bat
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" -d "{\"title\":\"homage to catalonia\",\"author\":\"6b0c4f49b493e3a6446fb5c9\",\"year\":1938}"
http
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 64
ETag: W/"40-Y8ZVtnRDFrTFCmvse+K/kdGoMVg"
Date: Sun, 29 Nov 2026 16:15:57 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"A book with the same title and author already exists"}
5.6 Invalid body (400 with details)
bat
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" -d "{\"title\":\"   \",\"author\":\"6b0c4f49b493e3a6446fb5c9\",\"year\":3000,\"genre\":\"poetry\",\"tags\":[\"a\",\"b\",\"c\",\"d\",\"e\",\"f\"]}"
http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 204
ETag: W/"cc-pkMjI1Vy3ir7rt3kkbxgsMhXrgc"
Date: Sun, 29 Nov 2026 16:17:31 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["Title is required","Year cannot be in the future","Genre must be one of: fiction, non-fiction, science, history, fantasy, other","A book can have at most 5 tags"]}
5.7 A rating sent for a book that is not read (400)
bat
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" -d "{\"title\":\"Burmese Days\",\"author\":\"6b0c4f49b493e3a6446fb5c9\",\"year\":1934,\"read\":false,\"rating\":4}"
http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 90
ETag: W/"5a-xkH4zhGf9xWGFS6LSCD165u0nuc"
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed","details":["A rating is allowed only when the book is read"]}
5.8 Malformed id (400)
bat
curl --include http://localhost:3000/api/books/abc
http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 27
ETag: W/"1b-goxCJhkaRe4RNY94h7BDI5WMAnE"
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Invalid book id"}
5.9 Well-formed id that does not exist (404)
bat
curl --include http://localhost:3000/api/books/000000000000000000000000
http
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
5.10 A book with an author id that does not exist (400)
bat
curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" -d "{\"title\":\"Ghost Book\",\"author\":\"000000000000000000000000\",\"year\":2000}"
http
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 33
ETag: W/"21-jqjIm7gflH5qz/cWGbdYXRXiACw"
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Author does not exist"}
5.11 Delete an author who still has books (409)
bat
curl --include -X DELETE http://localhost:3000/api/authors/6b0c4f49b493e3a6446fb5c9
http
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 55
ETag: W/"37-D353Pe7P6Ls2vHxJ8x42via4/yc"
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete an author who still has books"}
5.12 Delete a book (204, no body)
bat
curl --include -X DELETE http://localhost:3000/api/books/6b0c4f49b493e3a6446fb5d6
http
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5
5.13 The same delete repeated (404)
bat
curl --include -X DELETE http://localhost:3000/api/books/6b0c4f49b493e3a6446fb5d6
http
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 26
ETag: W/"1a-9K7Ys+5Z9m3qczPTmMk82VGBL7g"
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book not found"}
5.14 GET /api/stats after the changes (200)
bat
curl --include http://localhost:3000/api/stats
http
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
Content-Type: application/json; charset=utf-8
Content-Length: 111
ETag: W/"6f-/vCXfmATGVi5b96qME5F5+0gnBQ"
Date: Sun, 29 Nov 2026 16:17:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":4,"unread":5,"averageRating":4.5,"byGenre":{"fantasy":3,"fiction":2,"history":2,"science":2}}

Between 5.1 and 5.14 one book was added (Homage to Catalonia, history) and one was deleted (To Kill a Mockingbird, fiction): the total stays 9, but byGenre changes from fiction: 3, history: 1 to fiction: 2, history: 2. The statistics are computed from the database on every request.

6. Testing evidence (mongosh)

The commands were run inside the container with docker compose exec, on the same seeded database as section 5.

6.1 db.books.findOne() — how the author is stored in the book document
bat
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.findOne({ title: 'Dune' })"
js
{
  _id: ObjectId('6b0c4f49b493e3a6446fb5ce'),
  title: 'Dune',
  author: ObjectId('6b0c4f49b493e3a6446fb5c8'),
  year: 1965,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [ 'classic', 'space' ],
  __v: 0,
  createdAt: ISODate('2026-11-29T16:14:01.227Z'),
  updatedAt: ISODate('2026-11-29T16:14:01.227Z')
}

What I see: in the database the book does not contain the author's name. The author field only holds an ObjectId (...fb5c8), which is a reference to a document in the authors collection. The { "id", "name" } object that the API returns is created later by populate. The tags array, on the other hand, is embedded: the strings are stored directly inside the book, already trimmed and in lower case. The document also shows what the API hides: the raw _id, the version key __v, and the createdAt / updatedAt dates added by timestamps. In the API response _id is renamed to id and __v is removed by the shared toJSON transform.

6.2 db.authors.findOne()
bat
docker compose exec mongo mongosh readinglist --quiet --eval "db.authors.findOne({ name: 'Frank Herbert' })"
js
{
  _id: ObjectId('6b0c4f49b493e3a6446fb5c8'),
  name: 'Frank Herbert',
  born: 1920,
  __v: 0,
  createdAt: ISODate('2026-11-29T16:14:01.221Z'),
  updatedAt: ISODate('2026-11-29T16:14:01.221Z')
}

What I see: the _id of Frank Herbert (...fb5c8) is exactly the value stored in the author field of Dune above. This is how the two collections are connected. The author document does not know anything about its books — that is why the server has to check Book.exists({ author }) itself before deleting an author.

6.3 db.books.getIndexes() — the unique index
bat
docker compose exec mongo mongosh readinglist --quiet --eval "db.books.getIndexes()"
js
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { title: 1, author: 1 },
    name: 'title_1_author_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]

What I see: besides the default _id_ index there is my index title_1_author_1. It covers the two fields title and author, has unique: true, and uses a collation with locale: 'en' and strength: 2. Strength 2 compares letters and accents but ignores upper/lower case, so Dune and dune by the same author count as the same book. This index is what produces the 11000 duplicate key error that the API turns into a 409 (section 5.5). (The authors collection has a similar unique index name_1 on the author name.)

7. Reasoning questions
7.1 Persistence

Experiment (books counted with db.books.countDocuments() after each step): server restart → 9, docker compose down + up -d → 9, docker compose down -v + up -d → 0.

Restarting the server changed nothing because the books now live in MongoDB, not in server memory. down removed the container and the network but not the volume, so the new container found the old data; down -v also printed Volume assignment9_mongo-data Removed, so the data was gone. The named volume in compose.yaml (mongo-data:/data/db, declared under the top-level volumes:) explains it: the data is stored in the volume, not in the container.

7.2 unique

Experiment: creating Dune a second time gave MongoServerError, code 11000 (E11000 duplicate key error ... index: title_1_author_1). unique is not a validator: Mongoose only uses it to build a unique index, and the database itself rejects the duplicate when it is inserted — that is why the error comes from the MongoDB server and not as a ValidationError. My helper handleDbError turns err.code === 11000 into a 409, without any search before the insert.

7.3 Update validators

Experiment (scratch script, Dune's year set to 2036): findByIdAndUpdate with no options → accepted, 2036 was stored; with runValidators: true → ValidationError: Year cannot be in the future; extra test, { rating: 4 } on Dune (which is read) with runValidators: true → wrongly rejected by the rating rule.

Without options, findByIdAndUpdate skips validation completely. Even with runValidators, this in an update validator is not the document, so a rule that needs another field (read) cannot work. find → change → save() validates the whole document, so the rating rule works when only read or only rating is sent.

7.4 Not found vs invalid

A malformed id (abc) is not an ObjectId at all, while a well-formed id (000000000000000000000000) is a correct ObjectId that matches no document. With a malformed id Mongoose cannot cast the value and throws a CastError; with a well-formed id the query runs and findById returns null. My API answers 400 for a malformed id (checked first with isObjectIdOrHexString, and a CastError would also become 400) and 404 for null (sections 5.8 and 5.9).

7.5 Embedding vs referencing

Tags are embedded because they are small strings that belong only to one book and are always read with it, so one query gives everything. The author is referenced because one author is shared by many books and has its own data and API resource; embedding would copy the author into every book and a name change would have to update all of them. If tags got their own data (e.g. a description) and a page to manage them, I would move them into a referenced tags collection.

7.6 Integrity and populate

Experiment: with the Book.exists check commented out, deleting Stephen Hawking (who has books) returned 204, and then GET /api/books/<The Universe in a Nutshell> returned the book with "author": null. MongoDB has no foreign keys, so the book still stores the deleted author's ObjectId (a dangling reference) and populate finds nothing for it — that is why my own check is needed. With mongoose.set("debug", true), a list of ten books with .populate("author", "name") sent two queries: one books.find and one authors.find({ _id: { $in: [...] } }) with only the name field. So populate collects the distinct author ids of the page, fetches them in a single query and puts each author into its books in JavaScript.

7.7 Secrets and configuration

The real connection string is only in server/.env, which is in .gitignore and never committed. server/.env.example (committed) has only the local default mongodb://127.0.0.1:27017/readinglist, and server.js / seed.js use the same local default as a fallback, without any password. Because the code reads process.env.MONGODB_URI and the scripts load --env-file=.env, a classmate copies .env.example to .env and changes that one line (for example to an Atlas string); a hosted server just sets the MONGODB_URI environment variable — no code changes.

8. Self-study notes

Case-insensitive title uniqueness. I used a compound unique index on { title: 1, author: 1 } with a collation { locale: "en", strength: 2 } (bookSchema.index(...) in Book.js). Strength 1 compares only base letters, strength 2 also compares accents, strength 3 (the default) also compares upper/lower case — so strength 2 ignores case. I tested it: creating homage to catalonia after Homage to Catalonia (section 5.5), and a PATCH that renamed Dune to children of dune (same author as Children of Dune), both gave 409. The index is visible in getIndexes() (section 6.3). Because indexes are only created when the model is initialised, the server calls Author.init() and Book.init() before it listens.

Statistics with the aggregation pipeline. GET /api/stats runs two pipelines with Promise.all: one $group with _id: null that computes total, read ($sum of $cond) and averageRating ($avg), and one $group by $genre for byGenre. I chose this instead of loading every book into JavaScript because MongoDB does the counting and only sends back a few numbers, which still works when there are many books. $avg skips null ratings and returns null when no book is rated, which is exactly the rule for averageRating. When there are no books at all, $group returns an empty array, so the code falls back to zeros.

mongoose.isValidObjectId vs mongoose.isObjectIdOrHexString. According to the documentation, isObjectIdOrHexString returns true only for an ObjectId instance or a 24-character hex string. isValidObjectId is looser: it asks whether Mongoose could cast the value to an ObjectId, and older versions accepted any 12-character string because an ObjectId is just 12 bytes. In my test with the installed version both returned true for a real id and false for "abc", "aaaaaaaaaaaa" and "123456789012" (newer versions of the bson library no longer turn 12-character strings into ObjectIds). I still use isObjectIdOrHexString because it states exactly the rule I want for a URL id: 24 hex characters.

Mongoose debug option. mongoose.set("debug", true) prints every command Mongoose sends. It showed that populate adds just one extra authors.find with $in for the whole page (section 7.6), and it also showed the createIndex calls made by Model.init().

lean(). A normal query returns Mongoose documents; .lean() returns plain JavaScript objects straight from MongoDB. It is faster, but the plain object has no toJSON method, so my shared transform does not run. In my test, JSON.stringify of the normal document gave "id": "..." without __v, while the lean result had "_id": "..." and "__v": 0. If I sent a lean result with res.json(), _id would leak to the client — that is why the routes do not use lean().

Reading MongoDB logs. docker compose logs mongo prints the container's output; docker compose logs -f mongo keeps following it and --tail 20 shows only the last lines. MongoDB 8 writes structured JSON log lines (for example when connections are accepted or indexes are built), which helps to see whether the server really reached the database.

Other things I had to look up. Escaping the search text before building a RegExp (otherwise ?q=. matches every title — section 4 and my test returned 0 results); CORS exposedHeaders so that the browser lets the client read X-Total-Count; Promise.all to run the page query and countDocuments at the same time; and MongoDB's sort order, where null is smaller than any number.

9. Challenges
Docker was not running. After a break the server printed Could not connect to MongoDB: connect ECONNREFUSED 127.0.0.1:27017 and exited, and the client showed "Failed to fetch". Starting Docker Desktop and docker compose up -d, then the server again, fixed it. It also showed that connect-before-listen works.
Two npm run dev commands. The client and the server both use npm run dev, so at first I restarted the client (Vite, port 5173) instead of the server (port 3000). Keeping one terminal per process helped.
OneDrive and node --watch. My project is in a OneDrive folder. OneDrive sometimes touched files in node_modules, node --watch treated that as a change and restarted the server. While I collected the curl evidence, half of the requests hit the server during such a restart and got no answer. I ran them again with npm start (without --watch).
curl on Windows. In PowerShell curl is an alias and JSON quotes are handled differently, so I ran the curl requests in Command Prompt with escaped quotes (\").
Update validators. My first idea for PATCH was findByIdAndUpdate, but the experiment in 7.3 showed that without options it skips validation, and with runValidators my rating rule breaks because this is not the document. find → change → save() solved both.
VS Code and git restore. During the integrity experiment I edited server.js right after a git restore; VS Code did not save the file until I accepted Overwrite, so the server still ran the old code and answered 409.
Reading X-Total-Count in the browser. The header was visible in curl but not in the client until I added it to exposedHeaders in the CORS options.