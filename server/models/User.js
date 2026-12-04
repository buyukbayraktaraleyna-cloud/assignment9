import mongoose from "mongoose";
import { toJSONTransform } from "./toJSON.js";

export const ROLES = ["user", "admin"];

// A plausible email: no spaces, one "@", and a dot in the domain part
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "Email is required"],
      trim: true,
      // Stored in lower case, so the unique index is case-insensitive in practice
      lowercase: true,
      maxLength: [254, "Email must be at most 254 characters"],
      match: [EMAIL_PATTERN, "Email must be a valid email address"],
      // Creates a unique index; a duplicate gives error code 11000
      unique: true,
    },
    passwordHash: {
      type: String,
      required: [true, "Password hash is required"],
      // Excluded from every query by default; must be asked for with "+passwordHash"
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ROLES,
        message: `Role must be one of: ${ROLES.join(", ")}`,
      },
      default: "user",
    },
  },
  {
    // Adds createdAt and updatedAt automatically
    timestamps: true,
    // Unknown fields are ignored
    strict: true,
    toJSON: { transform: toJSONTransform },
  }
);

const User = mongoose.model("User", userSchema);

export default User;