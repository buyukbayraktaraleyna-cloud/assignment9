import mongoose from "mongoose";
import User from "./models/User.js";
import { checkPasswordRules, hashPassword } from "./passwords.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

// Administrator accounts are created only by this script, never through the API.
// Creates the administrator, or replaces the password and role of an existing
// account with the same email.
async function seedAdmin() {
  if (typeof ADMIN_EMAIL !== "string" || ADMIN_EMAIL.trim() === "") {
    console.error("ADMIN_EMAIL is missing. Set it in server/.env (see .env.example).");
    process.exitCode = 1;
    return;
  }
  if (typeof ADMIN_PASSWORD !== "string" || ADMIN_PASSWORD === "") {
    console.error("ADMIN_PASSWORD is missing. Set it in server/.env (see .env.example).");
    process.exitCode = 1;
    return;
  }
  const passwordError = checkPasswordRules(ADMIN_PASSWORD);
  if (passwordError) {
    console.error(`ADMIN_PASSWORD is not valid: ${passwordError}`);
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await User.init();

    const email = ADMIN_EMAIL.trim().toLowerCase();
    const passwordHash = await hashPassword(ADMIN_PASSWORD);

    // Find -> change -> save, so the schema validators run in both cases
    let admin = await User.findOne({ email });
    const existed = admin !== null;
    if (!admin) {
      admin = new User({ email });
    }
    admin.passwordHash = passwordHash;
    admin.role = "admin";
    await admin.save();

    // Never print the password
    console.log(`Administrator ${existed ? "replaced" : "created"}: ${admin.email}`);
  } catch (err) {
    console.error(`Creating the administrator failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin();