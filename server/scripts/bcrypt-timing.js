// Experiment for the README (reasoning question 2): how long does one hash take?
// Compares SHA-256 with bcrypt at cost 10, 12 (used by the app) and 14.
// Usage (from server/): node scripts/bcrypt-timing.js
import bcrypt from "bcrypt";
import { createHash } from "node:crypto";

const PASSWORD = "correct-horse-battery";
const RUNS = 3;

// SHA-256 is so fast that a single call cannot be measured well,
// so it is repeated many times and divided
const SHA_RUNS = 100000;
let start = performance.now();
for (let i = 0; i < SHA_RUNS; i++) {
  createHash("sha256").update(PASSWORD).digest("hex");
}
const shaMs = (performance.now() - start) / SHA_RUNS;
console.log(`sha256   : ${(shaMs * 1000).toFixed(2)} microseconds per hash`);

for (const cost of [10, 12, 14]) {
  const times = [];
  for (let i = 0; i < RUNS; i++) {
    start = performance.now();
    await bcrypt.hash(PASSWORD, cost);
    times.push(performance.now() - start);
  }
  const average = times.reduce((sum, t) => sum + t, 0) / RUNS;
  console.log(
    `bcrypt ${cost}: ${average.toFixed(0)} ms on average (runs: ${times
      .map((t) => t.toFixed(0))
      .join(", ")} ms)`
  );
}
