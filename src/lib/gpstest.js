// GPS test: numbers for each walk, the overall result, and a text that is safe to share.
import { Track, spread } from './geo.js';
import { LIMITS } from './limits.js';

export const WALKS = 5;
export const READY_M = LIMITS.readyAcc;   // start a walk only when the phone says it is this accurate
export const MIN_LEN = LIMITS.minWalk;    // a walk shorter than this is not counted

/** How ready the GPS is from its latest accuracy in metres. */
export function accState(acc) {
  if (acc == null) return 'none';
  return acc <= READY_M ? 'ready' : acc <= LIMITS.maxAcc ? 'wait' : 'weak';
}

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** Cleans one saved walk and measures it. A walk is { raw: [fix], steps, startedAt, endedAt, interrupted }. */
export function walkStats(w) {
  const t = new Track(); (w.raw || []).forEach((f) => t.add(f));
  const accs = (w.raw || []).map((f) => f.acc).filter((a) => a != null && a < 999);
  const raw = w.raw || [], secs = raw.length > 1 ? Math.round((raw.at(-1).t - raw[0].t) / 1000) : 0;
  const out = { points: t.points, length: t.length, secs, steps: w.steps ?? null, fixes: raw.length,
    acc: median(accs), accBest: accs.length ? Math.min(...accs) : null, accWorst: accs.length ? Math.max(...accs) : null,
    mock: raw.some((f) => f.mock), interrupted: !!w.interrupted };
  out.problem = out.mock ? 'A fake GPS app was on' : t.points.length < LIMITS.minWalkPoints ? 'Too few good GPS readings' : t.length < MIN_LEN ? `Shorter than ${MIN_LEN} m` : null;
  return out;
}

/** The result over all usable walks, or null until there are two. */
export function testResult(walks) {
  const stats = walks.map((w) => (w ? walkStats(w) : null));
  const used = stats.map((s, i) => (s && !s.problem ? i : -1)).filter((i) => i >= 0);
  if (used.length < 2) return { stats, used, result: null };
  const r = spread(used.map((i) => stats[i].points));
  return { stats, used, result: { ...r, ref: used[r.ref] } };
}

const m = (x) => (x == null ? '?' : x < 10 ? x.toFixed(1) : String(Math.round(x)));
const time = (s) => `${Math.floor(s / 60)} min ${s % 60} s`;
const words = { good: 'GOOD', usable: 'USABLE', poor: 'POOR' };

/** Text for the Copy result button. Numbers only: no coordinates, no names, no time of day. */
export function reportText({ walks, device = {}, source = 'phone', date = new Date() }) {
  const { stats, used, result } = testResult(walks);
  const done = stats.filter(Boolean).length;
  const lines = ['TRAILMARK GPS test'];
  if (source === 'demo') lines.push('DEMO ONLY: pretend GPS, not a real measurement');
  lines.push(result
    ? `Result: ${words[result.verdict]} (${used.length} walks counted, ${done} of ${WALKS} done)`
    : `Result: not ready (${used.length} walks counted, need at least 2)`);
  if (result) {
    lines.push(`Half of the points were within ${m(result.typical)} m of the best walk, 90% within ${m(result.worst)} m`);
    lines.push(`Limits: good up to ${LIMITS.spreadGood} m, usable up to ${LIMITS.spreadUsable} m (90% of points)`);
  }
  lines.push(`Phone: ${device.label || 'unknown'}${device.os ? ` (${device.os})` : ''}`);
  const providers = [...new Set(walks.filter(Boolean).map((w) => w.provider).filter(Boolean))];
  const via = providers.length ? `${providers.join(' and ')} provider` : 'provider not recorded';
  lines.push(`Source: ${source === 'phone' ? `phone GPS, ${via}` : source === 'browser' ? 'browser GPS' : 'demo'}`);
  lines.push(`Date: ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`);
  lines.push('');
  stats.forEach((s, i) => {
    if (!s) { lines.push(`Walk ${i + 1}: not walked`); return; }
    const parts = [`${Math.round(s.length)} m`, time(s.secs), `GPS ±${m(s.acc)} m typical (best ${m(s.accBest)}, worst ${m(s.accWorst)})`];
    if (s.steps != null) parts.push(`${s.steps} steps`);
    if (s.interrupted) parts.push('app closed during the walk');
    if (s.problem) parts.push(`not counted: ${s.problem[0].toLowerCase() + s.problem.slice(1)}`);
    if (result && result.ref === i) parts.push('best walk');
    lines.push(`Walk ${i + 1}: ${parts.join(', ')}`);
  });
  lines.push('');
  lines.push(stats.some((s) => s?.mock) ? 'Fake GPS app: SEEN on at least one walk' : 'Fake GPS app: not seen');
  lines.push('No coordinates are included.');
  return lines.join('\n');
}
