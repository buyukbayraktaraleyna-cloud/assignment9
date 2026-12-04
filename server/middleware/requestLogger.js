// Logs one line per request when the response has finished:
// method, URL, status code and duration.
// It never logs the request body or any header (so no password and
// no Authorization token can end up in the log).
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();

  // "finish" fires after the last byte of the response was handed to the OS,
  // so the final status code is known here
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(
      `${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs.toFixed(1)} ms`
    );
  });

  next();
}