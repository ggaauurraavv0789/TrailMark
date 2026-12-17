// One-tap feedback after arriving: Easy, Wrong gate or Path closed.
import { uid } from './db.js';

export const FEEDBACK = [['easy', 'Easy'], ['wrong-gate', 'Wrong gate'], ['closed', 'Path closed']];

export function addFeedback(trail, { by, value, at = Date.now(), pretend = false }) {
  if (!FEEDBACK.some(([k]) => k === value)) throw new Error('Unknown feedback');
  return { ...trail, feedback: [...(trail.feedback || []), { id: uid(), by, value, at, pretend }] };
}

/** Counts real feedback (demo GPS walks left out), at most one per person per day. */
export function summary(trail) {
  const seen = new Set(), n = { easy: 0, 'wrong-gate': 0, closed: 0 };
  for (const f of [...(trail.feedback || [])].sort((a, b) => b.at - a.at)) {
    const k = `${f.by}:${Math.floor(f.at / 86400e3)}`;
    if (f.pretend || seen.has(k)) continue; seen.add(k); n[f.value]++;
  }
  return n;
}

export const mergeFeedback = (a = [], b = []) => [...new Map([...a, ...b].map((f) => [f.id, f])).values()];
