// The big instruction while following: what to say now and one line of detail. Voice has its own short phrases (voice.js).
import { T } from './i18n.js';
import { metresText } from './format.js';

const WAY = { around: 'Turn around', ahead: 'Path is straight ahead', left: 'Path is on your left', right: 'Path is on your right' };
const TURN = { left: ['Turn left now', 'In {m}, turn left'], right: ['Turn right now', 'In {m}, turn right'], back: ['Turn back now', 'In {m}, turn back'] };

/**
 * g: Guide result or null. Returns { say, detail, tone } where tone is '', 'warn' or 'done'.
 * gate: { name, far, side } when they have not reached the path yet. way: { word, far } when lost. startBehind: a detour that starts behind them.
 */
export function instruction({ g, tower, gate, way, startBehind }) {
  if (!g) return { say: T('Waiting for GPS…'), detail: '', tone: '' };
  const left = metresText(g.left);
  if (g.arrived) return { say: T('You have arrived at {tower}', { tower }), detail: T('Look for the entrance and the lift.'), tone: 'done' };
  if (gate) return { say: T('Go to {gate} first', { gate: gate.name }), detail: T('It is {m} away, {side}.', { m: metresText(gate.far), side: T(gate.side) }), tone: '' };
  if (way) return { say: T(WAY[way.word]), detail: T('You have left the path. It is {m} away: follow the dashed line.', { m: metresText(way.far) }), tone: 'warn' };
  if (startBehind) return { say: T('Turn around'), detail: T('The detour starts behind you. {m} to {tower}.', { m: left, tower }), tone: 'warn' };
  if (g.missed) return { say: T('Turn back'), detail: T('You missed the turn.'), tone: 'warn' };
  if (g.wrong) return { say: T('Turn around'), detail: T("You're going the wrong way."), tone: 'warn' };
  if (g.turn && g.turn.in < 60) return { say: T(TURN[g.turn.side][g.turn.in < 8 ? 0 : 1], { m: metresText(g.turn.in) }), detail: T('{m} to {tower}', { m: left, tower }), tone: '' };
  return { say: T('Go straight to {tower}', { tower }), detail: T('{m} left', { m: left }), tone: '' };
}
