import mongoose from "mongoose";
import Author from "./models/Author.js";
import Book from "./models/Book.js";
import User from "./models/User.js";
import { checkPasswordRules, hashPassword } from "./passwords.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

// The password for every seeded user comes from the environment,
// never from the source code
const SEED_PASSWORD = process.env.SEED_PASSWORD;

const usersData = [
  { email: "alice@example.com", role: "user" },
  { email: "bob@example.com", role: "user" },
  { email: "admin@example.com", role: "admin" },
];

const authorsData = [
  { name: "Frank Herbert", born: 1920 },
  { name: "George Orwell", born: 1903 },
  { name: "Stephen Hawking", born: 1942 },
  { name: "Yuval Noah Harari", born: 1976 },
  { name: "J.R.R. Tolkien", born: 1892 },
  { name: "Harper Lee", born: 1926 },
];

// Books refer to their author and owner by name/email here; these are
// replaced by the real ObjectIds after the users and authors were inserted.
// Alice and Bob both own "Dune": the unique rule is per owner.
const booksData = [
  // Alice's books
  { owner: "alice@example.com", title: "Dune", author: "Frank Herbert", year: 1965, genre: "fantasy", read: true, rating: 5, tags: ["classic", "space"] },
  { owner: "alice@example.com", title: "1984", author: "George Orwell", year: 1949, genre: "fiction", read: true, rating: 5, tags: ["dystopia", "classic"] },
  { owner: "alice@example.com", title: "A Brief History of Time", author: "Stephen Hawking", year: 1988, genre: "science", read: true, rating: 4, tags: ["physics", "cosmology"] },
  { owner: "alice@example.com", title: "The Hobbit", author: "J.R.R. Tolkien", year: 1937, genre: "fantasy" },
  { owner: "alice@example.com", title: "To Kill a Mockingbird", author: "Harper Lee", year: 1960, genre: "fiction" },
  // Bob's books
  { owner: "bob@example.com", title: "Dune", author: "Frank Herbert", year: 1965, genre: "fantasy" },
  { owner: "bob@example.com", title: "Animal Farm", author: "George Orwell", year: 1945, genre: "fiction", read: true, rating: 3 },
  { owner: "bob@example.com", title: "Sapiens: A Brief History of Humankind", author: "Yuval Noah Harari", year: 2011, genre: "history", tags: ["humanity", "evolution"] },
  { owner: "bob@example.com", title: "The Universe in a Nutshell", author: "Stephen Hawking", year: 2001, genre: "science" },
];

async function seed() {
  // Check the password before touching the database
  if (typeof SEED_PASSWORD !== "string" || SEED_PASSWORD === "") {
    console.error("SEED_PASSWORD is missing. Set it in server/.env (see .env.example).");
    process.exitCode = 1;
    return;
  }
  const passwordError = checkPasswordRules(SEED_PASSWORD);
  if (passwordError) {
    console.error(`SEED_PASSWORD is not valid: ${passwordError}`);
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

    // Make the indexes match the schemas exactly: missing ones are created,
    // outdated ones (like the old title+author index on books) are dropped
    await Promise.all([User.syncIndexes(), Author.syncIndexes(), Book.syncIndexes()]);

    // Empty all three collections so the script is safe to run repeatedly
    await Book.deleteMany({});
    await Author.deleteMany({});
    await User.deleteMany({});

    // Each user gets its own hash (bcrypt adds a random salt every time)
    const usersWithHashes = await Promise.all(
      usersData.map(async (user) => ({
        ...user,
        passwordHash: await hashPassword(SEED_PASSWORD),
      }))
    );
    const users = await User.insertMany(usersWithHashes);
    const authors = await Author.insertMany(authorsData);

    // Map names and emails to their generated ObjectIds
    const authorIdByName = new Map(authors.map((a) => [a.name, a._id]));
    const userIdByEmail = new Map(users.map((u) => [u.email, u._id]));

    const books = await Book.insertMany(
      booksData.map((book) => ({
        ...book,
        author: authorIdByName.get(book.author),
        owner: userIdByEmail.get(book.owner),
      }))
    );

    console.log(
      `Seeded ${users.length} users, ${authors.length} authors and ${books.length} books`
    );
  } catch (err) {
    console.error(`Seeding failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    // Always close the connection so the script can finish
    await mongoose.disconnect();
  }
}

seed();