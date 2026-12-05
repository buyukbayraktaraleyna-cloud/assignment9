import jwt from "jsonwebtoken";
import { verifyToken } from "../tokens.js";
import { isValidId } from "./validateId.js";
import User from "../models/User.js";

// jsonwebtoken is a CommonJS package: its error classes live on the default export.
// TokenExpiredError is a subclass of JsonWebTokenError.
const { JsonWebTokenError } = jwt;

// Sends the generic 401 used for every authentication failure.
// WWW-Authenticate tells the client which scheme the API expects.
export function sendUnauthorized(res, message = "Authentication required") {
  res.set("WWW-Authenticate", "Bearer");
  return res.status(401).json({ error: message });
}

// Reads "Authorization: Bearer <token>", verifies the token, loads the user
// and stores it in req.user. Every failure caused by the client is a 401 with
// the same generic message; any other error (e.g. the database is down)
// is passed on with next(err) and ends as a 500.
export async function requireAuth(req, res, next) {
  const header = req.get("Authorization");
  if (!header) {
    return sendUnauthorized(res);
  }

  const [scheme, token, extra] = header.split(" ");
  if (scheme !== "Bearer" || !token || extra !== undefined) {
    return sendUnauthorized(res);
  }

  let payload;
  try {
    // Checks signature, algorithm (HS256 only) and expiry
    payload = verifyToken(token);
  } catch (err) {
    // Malformed, tampered or expired token: the client's fault
    if (err instanceof JsonWebTokenError) {
      return sendUnauthorized(res);
    }
    return next(err);
  }

  if (!isValidId(payload.sub)) {
    return sendUnauthorized(res);
  }

  try {
    const user = await User.findById(payload.sub);
    // A valid token whose user was deleted in the meantime
    if (!user) {
      return sendUnauthorized(res);
    }
    // The role used for decisions comes from the database, not from the token
    req.user = user;
    return next();
  } catch (err) {
    // A database error is not a 401: let the error handler answer 500
    return next(err);
  }
}

// Returns a middleware that allows only the given roles.
// Must run after requireAuth, which sets req.user.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "You do not have permission to perform this action" });
    }
    return next();
  };
}