// The big instruction while following or riding: what to say now and one line of detail. Voice has its own short phrases (voice.js).
import { T } from './i18n.js';
import { metresText } from './format.js';
import { LIMITS as L } from './limits.js';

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

const TURN_RIDE = { left: ['Turn left now', 'In {m}, turn left', 'In {m}, turn left onto {road}'], right: ['Turn right now', 'In {m}, turn right', 'In {m}, turn right onto {road}'], keepLeft: ['Keep left now', 'In {m}, keep left', 'In {m}, keep left onto {road}'], keepRight: ['Keep right now', 'In {m}, keep right', 'In {m}, keep right onto {road}'], back: ['Make a U-turn now', 'In {m}, make a U-turn', 'In {m}, make a U-turn'], round: ['Take exit {n} at the roundabout now', 'In {m}, take exit {n} at the roundabout', 'In {m}, take exit {n} at the roundabout onto {road}'] };
const WAY_GATE = { around: 'The gate is behind you', ahead: 'The gate is straight ahead', left: 'The gate is on your left', right: 'The gate is on your right' };
const WAY_PLACE = { around: 'The place is behind you', ahead: 'The place is straight ahead', left: 'The place is on your left', right: 'The place is on your right' };
/** Distances on the road, without the last digit jumping. */
const roadText = (m) => metresText(m < 1000 ? Math.max(10, Math.round(m / 10) * 10) : m);

/** The same for Ride mode. r: result of Ride.update(), or null. way: wayWord to the gate. arrow: true when the card shows an arrow to the gate. place: they ride to a place from the search, not to a gate. */
export function rideInstruction({ r, gate, way = 'ahead', place = false }) {
  if (!r) return { say: T('Waiting for GPS…'), detail: '', tone: '' };
  const far = roadText(r.gateFar), mins = r.secs == null ? null : Math.max(1, Math.round(r.secs / 60)), left = mins == null ? '' : mins < 60 ? T('{m} left, about {n} min', { m: roadText(r.left), n: mins }) : T('{m} left, about {h} h {n} min', { m: roadText(r.left), h: Math.floor(mins / 60), n: mins % 60 });
  if (r.state !== 'route') {
    const say = T((place ? WAY_PLACE : WAY_GATE)[way]), d = { m: far };
    if (r.state === 'end') return { say, detail: place ? T('{m} away. The road ends here, so look for the place.', d) : T('{m} away. The road ends here, so look for the gate.', d), tone: '', arrow: true };
    if (r.state === 'asking') return { say, detail: r.off ? T('You have left the route. Finding a new one. {m} away.', d) : T('Finding the route. {m} away.', d), tone: r.off ? 'warn' : '', arrow: true };
    return { say, detail: r.state === 'offline' ? T('{m} away in a straight line. No internet, so no route. Google Maps may still work.', d) : T('{m} away in a straight line. No route right now. You can use Google Maps.', d), tone: 'warn', arrow: true };
  }
  if (r.behind) return { say: T('Turn around'), detail: T('The route starts behind you. {m}', { m: left }), tone: 'warn' };
  if (!r.turn) return { say: T('Go straight to {tower}', { tower: gate }), detail: left, tone: '' };
  const t = r.turn, [now, soon, onto] = TURN_RIDE[t.side];
  return { say: T(t.in <= L.rideNow / 2 ? now : t.road ? onto : soon, { m: roadText(t.in), road: t.road, n: t.exit }), detail: left, tone: '' };
}
