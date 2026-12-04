// Central configuration read from environment variables.
// Importing this module checks the JWT secret, so the server
// exits before it starts listening when the secret is unusable.

export const PORT = Number(process.env.PORT) || 3000;
export const CLIENT_ORIGIN =
  process.env.CLIENT_ORIGIN || "http://localhost:5173";
export const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

// The secret has no fallback on purpose: a hard-coded secret would be committed
export const JWT_SECRET = process.env.JWT_SECRET;

if (typeof JWT_SECRET !== "string" || JWT_SECRET.length < 32) {
  console.error(
    "JWT_SECRET is missing or shorter than 32 characters. " +
      "Set it in server/.env (see server/.env.example)."
  );
  process.exit(1);
}

// jsonwebtoken reads a plain numeric string as milliseconds,
// so a value made only of digits is converted to a number of seconds
const rawExpiresIn = process.env.JWT_EXPIRES_IN || "1h";
export const JWT_EXPIRES_IN = /^\d+$/.test(rawExpiresIn)
  ? Number(rawExpiresIn)
  : rawExpiresIn;