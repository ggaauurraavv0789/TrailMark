// What to say while following or riding, in English or Hindi, and when. Each cue is spoken once.
import { LIMITS as L } from './limits.js';
import { speak } from './device.js';
import { hasRules, nightRule } from './rules.js';

const SIDE = { en: { left: 'left', right: 'right', back: 'back' }, hi: { left: 'बाएँ', right: 'दाएँ', back: 'पीछे' } };
const EXIT_HI = ['', 'पहला', 'दूसरा', 'तीसरा', 'चौथा', 'पाँचवाँ', 'छठा'];
const round = (m) => (m < 20 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10);
const RIDE_EN = { left: 'turn left', right: 'turn right', keepLeft: 'keep left', keepRight: 'keep right', back: 'make a U-turn' };
const RIDE_HI = { left: 'बाएँ मुड़ें', right: 'दाएँ मुड़ें', keepLeft: 'बाएँ रहें', keepRight: 'दाएँ रहें', back: 'यू-टर्न लें' };
const far = (m, lang) => (m < 1000 ? `${round(m)} ${lang === 'hi' ? 'मीटर दूर' : 'metres away'}` : `${(m / 1000).toFixed(1)} ${lang === 'hi' ? 'किलोमीटर दूर' : 'kilometres away'}`);

/** 22 is "10 PM" or "रात 10 बजे". */
export const hourText = (h, lang) => (lang === 'hi' ? `${h >= 5 && h < 12 ? 'सुबह' : h >= 12 && h < 16 ? 'दोपहर' : h >= 16 && h < 20 ? 'शाम' : 'रात'} ${h % 12 || 12} बजे` : `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`);
/** 'Gate 2 (Service)' in parts: { kind: 'service', n: 2 }. */
export function gateParts(v = '') {
  const n = Number(v?.match(/\d+/)?.[0]) || null;
  return { kind: /^Main/.test(v) ? 'main' : /^Park/.test(v) ? 'outside' : /^Base/.test(v) ? 'basement' : /Service/.test(v) ? 'service' : 'gate', n };
}

export const PHRASES = {
  en: {
    soon: (side, m) => (side === 'back' ? `In ${round(m)} metres, turn back` : `In ${round(m)} metres, turn ${SIDE.en[side]}`),
    now: (side) => (side === 'back' ? 'Turn back now' : `Turn ${SIDE.en[side]} now`),
    lost: (way) => `You have left the path. ${{ around: 'Turn around', ahead: 'The path is straight ahead', left: 'The path is on your left', right: 'The path is on your right' }[way]}.`,
    missed: () => 'You missed the turn. Turn back.',
    wrong: () => "You're going the wrong way. Turn around.",
    arrived: (tower) => `You have arrived at ${tower}.`,
    gate: () => 'Go to the gate first.',
    start: (tower) => `Follow the yellow path to ${tower}.`,
    rideSoon: (t) => `In ${round(t.in)} metres, ${t.side === 'round' ? `take exit ${t.exit} at the roundabout` : RIDE_EN[t.side]}${t.road && t.side !== 'back' ? ` onto ${t.road}` : ''}`,
    rideNow: (t) => (t.side === 'round' ? `Take exit ${t.exit} now` : `${RIDE_EN[t.side][0].toUpperCase()}${RIDE_EN[t.side].slice(1)} now`),
    rideStart: () => 'Follow the yellow route to the gate.',
    rideBehind: () => 'Turn around. The route starts behind you.',
    rideNew: () => 'You have left the route. Finding a new one.',
    rideArrow: (way, m) => `There is no route right now. ${{ around: 'The gate is behind you', ahead: 'The gate is straight ahead', left: 'The gate is on your left', right: 'The gate is on your right' }[way]}, ${far(m, 'en')}.`,
    rideEnd: (way, m) => `The road ends here. ${{ around: 'The gate is behind you', ahead: 'The gate is straight ahead', left: 'The gate is on your left', right: 'The gate is on your right' }[way]}, ${far(m, 'en')}.`,
    rideDone: () => "You've reached the gate. Now walking to the tower.",
    brief: () => 'Rules here.',
    briefNight: (h) => `Night rule is on. No tower entry after ${hourText(h, 'en')}. Drop at the gate security desk.`,
    briefCurfew: (h) => `No entry after ${hourText(h, 'en')}.`,
    briefGate: (kind, n) => ({ main: 'Bikes use the main gate.', outside: 'Park your bike outside.', basement: `Park in the basement${n ? `, level B ${n}` : ''}.`, service: `Bikes use gate ${n}, the service gate.`, gate: `Bikes use gate ${n}.` }[kind]),
    briefLift: (rule) => ({ 'Service Lift Only': 'Service lift only.', 'Stairs Only': 'Use the stairs, not the lift.', 'Any Lift': 'You can use any lift.' }[rule]),
    briefEntry: (how) => (how === 'MyGate' ? 'Entry is through My Gate.' : 'Sign the register with the guard.'),
  },
  hi: {
    soon: (side, m) => (side === 'back' ? `${round(m)} मीटर बाद वापस मुड़ें` : `${round(m)} मीटर बाद ${SIDE.hi[side]} मुड़ें`),
    now: (side) => (side === 'back' ? 'अब वापस मुड़ें' : `अब ${SIDE.hi[side]} मुड़ें`),
    lost: (way) => `आप रास्ते से हट गए हैं। ${{ around: 'वापस मुड़ें', ahead: 'रास्ता सामने है', left: 'रास्ता आपके बाएँ है', right: 'रास्ता आपके दाएँ है' }[way]}।`,
    missed: () => 'आप मोड़ से आगे निकल गए हैं। वापस मुड़ें।',
    wrong: () => 'आप ग़लत दिशा में जा रहे हैं। वापस मुड़ें।',
    arrived: (tower) => `आप ${tower} पहुँच गए हैं।`,
    gate: () => 'पहले गेट पर जाएँ।',
    start: (tower) => `पीले रास्ते पर ${tower} तक चलें।`,
    rideSoon: (t) => `${round(t.in)} मीटर बाद ${t.side === 'round' ? `गोल चक्कर पर ${EXIT_HI[t.exit] || `${t.exit} नंबर का`} रास्ता लें` : `${t.road && t.side !== 'back' ? `${t.road} पर ` : ''}${RIDE_HI[t.side]}`}`,
    rideNow: (t) => (t.side === 'round' ? `अब ${EXIT_HI[t.exit] || `${t.exit} नंबर का`} रास्ता लें` : `अब ${RIDE_HI[t.side]}`),
    rideStart: () => 'गेट तक पीले रास्ते पर चलें।',
    rideBehind: () => 'वापस मुड़ें। रास्ता आपके पीछे से शुरू होता है।',
    rideNew: () => 'आप रास्ते से हट गए हैं। नया रास्ता ढूँढ रहे हैं।',
    rideArrow: (way, m) => `अभी कोई रास्ता नहीं मिला। ${{ around: 'गेट आपके पीछे है', ahead: 'गेट सामने है', left: 'गेट आपके बाएँ है', right: 'गेट आपके दाएँ है' }[way]}, ${far(m, 'hi')}।`,
    rideEnd: (way, m) => `सड़क यहाँ ख़त्म होती है। ${{ around: 'गेट आपके पीछे है', ahead: 'गेट सामने है', left: 'गेट आपके बाएँ है', right: 'गेट आपके दाएँ है' }[way]}, ${far(m, 'hi')}।`,
    rideDone: () => 'आप गेट पर पहुँच गए हैं। अब टावर तक पैदल चलें।',
    brief: () => 'यहाँ के नियम।',
    briefNight: (h) => `रात का नियम चालू है। ${hourText(h, 'hi')} के बाद टावर में जाना मना है। सामान गेट की सिक्योरिटी डेस्क पर दें।`,
    briefCurfew: (h) => `${hourText(h, 'hi')} के बाद अंदर जाना मना है।`,
    briefGate: (kind, n) => ({ main: 'बाइक मेन गेट से ले जाएँ।', outside: 'बाइक बाहर खड़ी करें।', basement: `बाइक बेसमेंट${n ? ` बी ${n}` : ''} में खड़ी करें।`, service: `बाइक गेट ${n}, सर्विस गेट से ले जाएँ।`, gate: `बाइक गेट ${n} से ले जाएँ।` }[kind]),
    briefLift: (rule) => ({ 'Service Lift Only': 'सिर्फ़ सर्विस लिफ़्ट लें।', 'Stairs Only': 'लिफ़्ट नहीं, सीढ़ियाँ लें।', 'Any Lift': 'कोई भी लिफ़्ट ले सकते हैं।' }[rule]),
    briefEntry: (how) => (how === 'MyGate' ? 'एंट्री माय गेट से होगी।' : 'गार्ड के रजिस्टर में एंट्री करें।'),
  },
};

/**
 * The cue for this moment, or null if there is nothing new to say.
 * g: Guide result. ctx: { tower, way (wayWord to the path), gateFirst, now }. said: Map of cue key -> time spoken (kept by the caller).
 */
export function cue(g, ctx, said, lang = 'en') {
  if (!g || lang === 'off') return null;
  const P = PHRASES[lang] || PHRASES.en, now = ctx.now ?? Date.now();
  const once = (key, text) => (said.has(key) ? null : { key, text });
  if (g.arrived) return once('arrived', P.arrived(ctx.tower));
  if (ctx.gateFirst) return once('gate', P.gate());   // not on the path yet, so they have not left it
  if (g.lost) {
    // Again every 20 s, or after 8 s when the advice changes to or from "turn around".
    const way = ctx.way || 'ahead', key = way === 'around' ? 'lost:around' : 'lost:side', other = key === 'lost:side' ? 'lost:around' : 'lost:side';
    if (now - (said.get(key) ?? -Infinity) < 20000 || now - (said.get(other) ?? -Infinity) < 8000) return null;
    return { key, text: P.lost(way), repeat: true };
  }
  if (g.missed) return once(`missed:${g.missed}`, P.missed());
  if (g.wrong) return once(`wrong:${g.wrong}`, P.wrong());   // once for each time they walk back
  if (g.turn) {
    const id = `${g.turn.side}@${Math.round(g.at + g.turn.in)}`;   // one turn = one place on the path
    if (g.turn.in <= 8) return once('now:' + id, P.now(g.turn.side));
    if (g.turn.in <= 35) return once('soon:' + id, P.soon(g.turn.side, g.turn.in));
  }
  return once('start', P.start(ctx.tower));
}

/**
 * The same for Ride mode. r: the result of Ride.update(). ctx: { way: wayWord to the gate, now }.
 * Like on the trail, each turn is said twice, but earlier because a rider is faster. Without a route the gate's direction is said once a minute.
 */
export function rideCue(r, ctx, said, lang = 'en') {
  if (!r || r.arrived || lang === 'off') return null;
  const P = PHRASES[lang] || PHRASES.en, now = ctx.now ?? Date.now();
  const own = (s) => (ctx.place ? s.replace(/gate/g, 'place').replace(/गेट/g, 'जगह') : s);   // riding to a place from the search, not to a gate
  const once = (key, text) => (said.has(key) ? null : { key, text });
  if (r.state === 'asking') return r.off ? once(`ride:new:${r.trip}`, P.rideNew()) : null;
  if (r.state !== 'route') {
    const end = r.state === 'end', key = end ? 'ride:end' : 'ride:arrow', text = end ? P.rideEnd : P.rideArrow;
    return now - (said.get(key) ?? -Infinity) < 60000 ? null : { key, text: own(text(ctx.way || 'ahead', r.gateFar)), repeat: true };
  }
  if (r.behind) return once(`ride:behind:${r.trip}`, P.rideBehind());
  if (r.turn && r.turn.in <= L.rideSoon) {
    const id = `${r.trip}:${Math.round(r.turn.at)}`;
    if (r.turn.in <= L.rideNow) return once('ride:now:' + id, P.rideNow(r.turn));
    return once('ride:soon:' + id, P.rideSoon(r.turn));
  }
  return once('ride:start', own(P.rideStart()));
}

/** The Gate Brief: the society's rules in a few short sentences, or null when there are none. night: is the night rule on now? */
export function gateBrief(rules, lang = 'en', night = nightRule(rules)) {
  if (!hasRules(rules) || lang === 'off') return null;
  const P = PHRASES[lang] || PHRASES.en, out = [];
  if (night) out.push(P.briefNight(rules.curfewHour));   // first, because it changes the whole delivery
  if (rules.bikeGate) { const { kind, n } = gateParts(rules.bikeGate); out.push(P.briefGate(kind, n)); }
  if (rules.liftRule) out.push(P.briefLift(rules.liftRule));
  if (rules.entryCheck) out.push(P.briefEntry(rules.entryCheck));
  if (!night && rules.curfewHour != null) out.push(P.briefCurfew(rules.curfewHour));
  return [P.brief(), ...out].join(' ');
}
/** Speaks the Gate Brief. Returns a promise that ends with the speech, or null when there is nothing to say. */
export function speakGateBrief(rules, lang, night) { const text = gateBrief(rules, lang, night); return text && speak(text, lang); }

/**
 * Is this a quiet moment for the Gate Brief? Not when a warning is on, and not when the next turn would be spoken before
 * the brief ends. A rider who stands still has time. If they start walking, the turn is spoken and cuts the brief short.
 * ctx: { moving, secs: how long the brief takes }
 */
export function briefFits(g, ctx, said) {
  if (!g || g.arrived || g.lost || g.wrong && !said.has(`wrong:${g.wrong}`) || g.missed && !said.has(`missed:${g.missed}`)) return false;
  if (!g.turn || !ctx.moving) return true;
  const id = `${g.turn.side}@${Math.round(g.at + g.turn.in)}`;
  const next = said.has('now:' + id) ? Infinity : g.turn.in - (said.has('soon:' + id) ? 8 : 35);
  return next >= ctx.secs * 1.4;   // walking speed
}
