import mongoose from "mongoose";

// True only for an ObjectId or a 24-character hex string
export function isValidId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

// Replaces every inline id check: a malformed :id is a 400
// before the route handler (or the database) is ever reached
export function validateId(req, res, next) {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: "Invalid id" });
  }
  return next();
}