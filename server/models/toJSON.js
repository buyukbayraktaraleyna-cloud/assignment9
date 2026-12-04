// Shared toJSON transform used by every schema:
// exposes _id as a string "id", hides _id and __v,
// and always removes passwordHash so it can never leak into a response
export function toJSONTransform(doc, ret) {
  // eslint-disable-next-line no-unused-vars
  const { _id, __v, passwordHash, ...rest } = ret;
  return { id: _id.toString(), ...rest };
}