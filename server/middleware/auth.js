// Sends the generic 401 used for every authentication failure.
// WWW-Authenticate tells the client which scheme the API expects.
export function sendUnauthorized(res, message = "Authentication required") {
  res.set("WWW-Authenticate", "Bearer");
  return res.status(401).json({ error: message });
}