// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// Trails must never hold phone numbers or flat numbers. Shared with the server.
/** Text that looks like a phone number or a flat number. Trails must not hold either. */
export function privacyProblem(text = '') {
  if (/(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(text)) return 'Remove the phone number';
  if (/\b(flat|apt|apartment|room|house|door)\s*(no\.?|number|#)?\s*[a-z]?-?\d+/i.test(text)) return 'Remove the flat or house number. Trails end at the tower';
  return null;
}
