import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";

// Cost factor 12: 2^12 rounds of the key setup, slow on purpose
export const BCRYPT_COST = 12;
export const MIN_PASSWORD_LENGTH = 8;
// bcrypt only uses the first 72 bytes of its input and ignores the rest,
// so a longer password is rejected instead of being silently cut
export const MAX_PASSWORD_BYTES = 72;

// Returns an error message, or null when the password is acceptable
export function checkPasswordRules(password) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  // Count bytes, not characters: "ş" or an emoji takes more than one byte in UTF-8
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return `Password must be at most ${MAX_PASSWORD_BYTES} bytes`;
  }
  return null;
}

export function hashPassword(password) {
  // Returns a promise: callers must await it
  return bcrypt.hash(password, BCRYPT_COST);
}

// Compares a plain password with a stored bcrypt hash (returns a promise)
export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

// A real bcrypt hash of a random value nobody knows, created once at start-up.
// When the email is unknown, login still runs one bcrypt comparison against
// this hash, so an unknown email takes about as long as a wrong password.
export const DUMMY_HASH = await bcrypt.hash(
  randomBytes(32).toString("hex"),
  BCRYPT_COST
);