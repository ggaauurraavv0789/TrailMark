// "Path closed" and hazard reports. Fixed choices only: a report is about the path, never a home or a person.
import { metres } from './geo.js';
import { LIMITS } from './limits.js';
import { uid } from './db.js';

export const CHOICES = {
  closed: [['gate-locked', 'Gate locked'], ['construction', 'Construction work'], ['blocked', 'Blocked by vehicles'], ['no-entry', 'No entry for riders']],
  hazard: [['pit', 'Open pit'], ['dog', 'Dog'], ['dark', 'No light'], ['slippery', 'Slippery'], ['steps', 'Steps, no ramp']],
};
export const label = (r) => (CHOICES[r.kind] || []).find(([k]) => k === r.what)?.[1] || 'Problem';
const hours = (kind) => (kind === 'closed' ? LIMITS.closedHours : LIMITS.hazardHours) * 3600e3;

export function makeReport({ kind, what, at, pos, by, now = Date.now(), pretend = false }) {
  if (!CHOICES[kind]?.some(([k]) => k === what)) throw new Error('Pick one of the choices');
  if (!pos || !by) throw new Error('A report needs your position');
  return { id: uid(), kind, what, at: Math.round(at), pos: { lat: pos.lat, lng: pos.lng }, by, createdAt: now, confirms: [], clears: [], pretend };
}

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

/**
 * A second person says it is still there (yes) or gone (no). Returns the new report, or { error }.
 * They must be someone else, using real GPS, and near the place.
 */
export function answer(r, { by, pos, yes, now = Date.now(), pretend = false }) {
  if (!by || by === r.by) return { error: 'You reported this, so someone else must confirm it' };
  if (pretend || r.pretend) return { error: 'Demo GPS cannot confirm a report' };
  if (!pos || metres(pos, r.pos) > LIMITS.reportNear) return { error: `Go within ${LIMITS.reportNear} m of the place to answer` };
  if (!isActive(r, now)) return { error: 'This report has ended' };
  const add = (list) => [...list.filter((c) => c.by !== by), { by, at: now }];
  return yes ? { ...r, confirms: add(r.confirms) } : { ...r, clears: add(r.clears) };
}

/** Joins reports from two copies of a trail, keeping every person's answers. */
export function mergeReports(a = [], b = []) {
  const m = new Map(a.map((r) => [r.id, r]));
  const join = (x, y) => { const k = new Map(); for (const c of [...x, ...y]) if (!k.has(c.by) || c.at > k.get(c.by).at) k.set(c.by, c); return [...k.values()]; };
  for (const r of b) { const o = m.get(r.id); m.set(r.id, o ? { ...o, confirms: join(o.confirms, r.confirms), clears: join(o.clears, r.clears) } : r); }
  return [...m.values()];
}

/** Active reports ahead on the path, nearest first. */
export const ahead = (reports = [], at, now = Date.now(), within = 80) => reports.filter((r) => isActive(r, now) && r.at >= at - 10 && r.at <= at + within).sort((x, y) => x.at - y.at);
