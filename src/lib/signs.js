// Decides what a camera reading means. Plain rules, no guessing.
const TYPES = { TOWER: 'TOWER', TWR: 'TOWER', BLOCK: 'BLOCK', BLK: 'BLOCK', WING: 'WING', LIFT: 'LIFT', ELEVATOR: 'LIFT', GATE: 'GATE', FLOOR: 'FLOOR', LEVEL: 'FLOOR', PARKING: 'PARKING', BUILDING: 'BUILDING', BLDG: 'BUILDING', PHASE: 'PHASE' };
const NOT_IDS = new Set(['NO', 'TO', 'THE', 'AND', 'FOR', 'ON', 'IN', 'OF', 'IS', 'ONLY', 'AREA', 'LOT', 'PASS', 'OUT', 'UP']);
// Letters and digits a camera often mixes up.
const LOOKALIKE = { '0': 'O', O: 'O', Q: 'O', D: 'O', '1': 'I', I: 'I', L: 'I', '8': 'B', B: 'B', '5': 'S', S: 'S', '2': 'Z', Z: 'Z', '6': 'G', G: 'G' };
export const clean = (s = '') => s.toUpperCase().replace(/[^A-Z0-9\n ]+/g, ' ').replace(/[ \t]+/g, ' ').trim();
const look = (s) => [...s].map((c) => LOOKALIKE[c] || c).join('');

export function places(text) {
  const w = clean(text).split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const type = TYPES[w[i]] || TYPES[w[i].replace(/0/g, 'O').replace(/1/g, 'I')];
    const id = w[i + 1];
    if (type && id && /^[A-Z0-9]{1,3}$/.test(id) && !TYPES[id] && !NOT_IDS.has(id)) out.push({ type, id });
  }
  return out;
}
export const signKey = (s) => { const p = places(s)[0]; return p ? `${p.type} ${p.id}` : clean(s).replace(/\s+/g, ' '); };
const same = (a, b) => a.type === b.type && a.id === b.id;
export const name = (p) => `${p.type[0]}${p.type.slice(1).toLowerCase()} ${p.id}`;

/** @returns {{verdict:'right'|'wrong'|'unsure', reason:string, seen?:string}} */
export function checkSign(expected, text, routeSigns = []) {
  if (!clean(expected)) return { verdict: 'unsure', reason: 'nosign' };
  const seen = places(text);
  const want = places(expected)[0];
  if (want) {
    if (seen.some((p) => same(p, want))) return { verdict: 'right', reason: 'match', seen: name(want) };
    const close = seen.find((p) => p.type === want.type && look(p.id) === look(want.id));
    if (close) return { verdict: 'unsure', reason: 'lookalike', seen: name(close) };
  } else {
    const t = ` ${clean(text).replace(/\s+/g, ' ')} `;
    if (t.includes(` ${clean(expected).replace(/\s+/g, ' ')} `)) return { verdict: 'right', reason: 'match', seen: expected };
  }
  const route = routeSigns.flatMap(places);
  if (want) route.push(want);
  if (seen.some((p) => route.some((r) => same(p, r)))) return { verdict: 'unsure', reason: 'otherstep', seen: name(seen.find((p) => route.some((r) => same(p, r)))) };
  // "Wrong way" needs proof: a sign of a kind on our route that names somewhere else.
  const bad = seen.find((p) => { const k = route.filter((r) => r.type === p.type); return k.length && !k.some((r) => look(r.id) === look(p.id)); });
  if (bad) return { verdict: 'wrong', reason: 'otherplace', seen: name(bad) };
  return { verdict: 'unsure', reason: seen.length || clean(text) ? 'nomatch' : 'notext' };
}

/** Two readings must agree before the app answers. */
export function vote(results, need = 2) {
  for (const v of ['wrong', 'right']) {
    const hit = results.filter((r) => r.verdict === v);
    if (hit.length >= need && !results.some((r) => r.verdict === (v === 'right' ? 'wrong' : 'right'))) return hit.at(-1);
  }
  return null;
}
