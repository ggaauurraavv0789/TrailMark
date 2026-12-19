// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// Report rules shared by the app and the server: fixed choices, and when a report stops counting.
import { LIMITS } from './limits.js';

export const CHOICES = {
  closed: [['gate-locked', 'Gate locked'], ['construction', 'Construction work'], ['blocked', 'Blocked by vehicles'], ['no-entry', 'No entry for riders']],
  hazard: [['pit', 'Open pit'], ['dog', 'Dog'], ['dark', 'No light'], ['slippery', 'Slippery'], ['steps', 'Steps, no ramp']],
};
export const validChoice = (kind, what) => !!CHOICES[kind]?.some(([k]) => k === what);
const hours = (kind) => (kind === 'closed' ? LIMITS.closedHours : LIMITS.hazardHours) * 3600e3;

/** When it stops counting: hours after the newest report or confirmation. */
export const expiresAt = (r) => Math.max(r.createdAt, ...r.confirms.map((c) => c.at)) + hours(r.kind);

/** 'cleared', 'expired', 'confirmed' (a second person saw it) or 'reported' (only one person so far). */
export function status(r, now = Date.now()) {
  const lastConfirm = Math.max(r.createdAt, ...r.confirms.map((c) => c.at));
  if (r.clears.some((c) => c.at > lastConfirm)) return 'cleared';
  if (now > expiresAt(r)) return 'expired';
  return r.confirms.length ? 'confirmed' : 'reported';
}
export const isActive = (r, now) => ['reported', 'confirmed'].includes(status(r, now));
