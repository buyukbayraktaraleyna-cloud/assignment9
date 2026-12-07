// Test helper for the README evidence: signs a token for the given user id
// with the real JWT_SECRET and an expiry of 1 second, so the API can be shown
// rejecting an expired token without waiting an hour.
// Usage (from server/): node --env-file=.env scripts/make-expired-token.js <userId> [role]
import jwt from "jsonwebtoken";

const [userId, role = "user"] = process.argv.slice(2);
const secret = process.env.JWT_SECRET;

if (!userId || !secret) {
  console.error("Usage: node --env-file=.env scripts/make-expired-token.js <userId> [role]");
  process.exit(1);
}

process.stdout.write(
  jwt.sign({ role }, secret, { algorithm: "HS256", subject: userId, expiresIn: 1 })
);
