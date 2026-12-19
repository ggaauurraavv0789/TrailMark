// Society rules from a notice board: which gate, which lift, when entry stops and who to register with.
// The camera's text is messy and often mixes English and Hindi typed in English letters. Plain rules, no guessing:
// anything not found is null, and the rider confirms every rule before it is saved.
import { privacyProblem } from './privacy.js';

export const LIFT_RULES = ['Service Lift Only', 'Stairs Only', 'Any Lift'], ENTRY_CHECKS = ['MyGate', 'Register'];
const GATE_RULE = /^(Gate \d{1,2}( \(Service\))?|Main Gate|Park Outside|Basement( B\d)?)$/;
export const NIGHT_ENDS = 5;   // a night rule stops at 5 am

// Letters and digits a camera mixes up.
const AS_DIGIT = { o: '0', O: '0', Q: '0', l: '1', I: '1', i: '1', '|': '1', S: '5', s: '5' }, AS_LETTER = { 0: 'o', 1: 'i', 5: 's', 8: 'b', '|': 'i' };
const digits = (s) => [...s].map((c) => AS_DIGIT[c] ?? c).join('');

/** One line in small letters, with the usual camera mistakes in times and words put right. */
function tidy(line) {
  return line
    .replace(/[“”"'`*_~©®°]+/g, ' ').replace(/[–—]/g, '-')
    .replace(/(^|[^A-Za-z0-9|])([0-9OoQlIi|]{1,2})(\s*[:.]\s*[0-9OoS]{2})?\s*([ap])\s?[.,]?\s?m\b\.?/gi, (_, a, h, min, ap) => `${a}${digits(h)}${min ? `:${digits(min.replace(/[:.\s]/g, ''))}` : ''} ${ap}m `)
    .replace(/\b(after|baje|raat|till|until)\s+([0-9OoQlI|]{2})(?![A-Za-z0-9])/gi, (_, w, h) => `${w} ${digits(h)}`)
    .replace(/(^|\s)([0-9OoQlI|]{2})\s*(baje|bje)\b/gi, (_, a, h) => `${a}${digits(h)} baje`)
    .replace(/\S+/g, (w) => (/[A-Za-z].*[A-Za-z]/.test(w) && /[A-Za-z][0158|]|[0158|][A-Za-z]/.test(w) && !/^\d+([ap]m|hrs?|st|nd|rd|th)\b/i.test(w) && !/(gate|b)-?\d{1,2}\W*$/i.test(w) ? w.replace(/[0158|]/g, (c) => AS_LETTER[c]) : w))
    .toLowerCase()
    .replace(/\bmy\W?[gc][ae][tl]e\b/g, 'mygate')
    .replace(/\b[gc]a[tl]e(?=\W|\d)/g, 'gate').replace(/\bgate[\s-]*(?:no|number|num|n0|#)\W{0,3}(?=\d)/g, 'gate ')
    .replace(/\b5?serv[il1]ce/g, 'service').replace(/\b[l1i][il1]ft/g, 'lift').replace(/\bsta[il1]r/g, 'stair').replace(/servicelift/g, 'service lift')
    .replace(/\b(no|rs)\.\s*(?=\d)/g, '$1 ').replace(/\s+/g, ' ').trim();
}

// Phrases end at a full stop or a comma, or where a new instruction starts. A line that stops in the middle goes on in the next one.
const GOES_ON = /\b(from|at|use|using|in|the|for|through|via|to|of|after|before|by|only|no|not|service|main|and|or|ka|ki|ke|se|par|sirf|delivery)$/;
function phrases(raw) {
  const lines = [];
  for (const line of String(raw ?? '').split(/\r?\n/)) {
    const text = tidy(line); if (!text) continue;
    const last = lines.at(-1);
    if (last && GOES_ON.test(last.text)) { last.text += ` ${text}`; last.raw += ` ${line.trim()}`; } else lines.push({ text, raw: line.trim() });
  }
  return lines.flatMap((l) => l.text.split(/(?:\.(?!\d)|[;,!•|])+|(?<!\b(?:not|to|never|dont|don t|no)) (?=use (?:the |only )?(?:service|gate|stair|main)|kripya |please |but |lekin |balki )/)
    .map((text) => ({ text: text.trim(), raw: l.raw })).filter((p) => p.text));
}

const NOT = /\b(no|not|never|nahi|nahin|nhi|mat|mana|band|closed|prohibited|banned|forbidden|strictly off|out of order|don ?t|na kar|na le|without)\b/;
const FINE = /\b(fine|penalty|jurmana|challan)\b/;
const DELIVERY = /\b(deliver\w*|courier|rider|entry|entries|visitor\w*|vendor\w*|allowed|aana|andar|parcel|food|swiggy|zomato|bikes?)\b/;
const PLACE_HOURS = /\b(pool|gym|club|party|hall|music|dj|garden|park|court|water|shop|office|meeting|speaker|garba|function)\b/;
const BIKE = /\b(bikes?|two ?wheelers?|2 ?wheelers?|scooters?|scooty|gaadi|gadi|vehicles?|park\w*|delivery)\b/;

function liftOf(all) {
  for (const { text, raw } of all) {
    if (/\b(fire|aag|earthquake|bhukamp)\b/i.test(raw)) continue;   // "In case of fire use the stairs" is not a delivery rule
    const no = NOT.test(text), fine = FINE.test(text);
    if (/\bservice (lift|elevator)\b/.test(text) && !/\bservice (lift|elevator) (is |me |mein )?(not|band|closed|out|under|nahi|kharab|no)\b/.test(text)) return 'Service Lift Only';
    if (/\b(any|both|all|koi bhi|dono) (lifts?|elevators?)\b/.test(text) && !no && !fine) return 'Any Lift';
    if (/\b(main|passenger|residents?|members?|guest) (lift|elevator)/.test(text) && (no || fine)) return 'Service Lift Only';   // only that lift is closed to riders
    if (/\b(lifts?|elevators?)\b/.test(text) && !/\bservice (lift|elevator)/.test(text) && (no || fine) && !/\b(smok\w*|spit\w*|thook\w*|children|pets?|dogs?|maintenance|kharab|out of order|litter\w*)\b/.test(text)) return 'Stairs Only';
    if (/\b(stairs?|staircase(?! [a-z0-9]\b)|seedh?iy?o?n?|sidh?iy?o?n?|seedhi|sidhi)\b/.test(text) && !no) return 'Stairs Only';
  }
  return null;
}

function gateOf(all) {
  const found = [];
  for (const { text } of all) {
    const bike = BIKE.test(text), service = /\b(service|delivery|deliveries|courier|rider|vendors?)\b/.test(text);
    if (/\bpark(ing)?\b.*\b(outside|bahar)\b|\b(outside|bahar)\b.*\bpark|\b(bikes?|gaadi|gadi|vehicles?|two ?wheelers?)\b.*\b(outside|bahar|not allowed|no entry|nahi|mana)\b/.test(text) && !/\b(no|not|mat) park(ing)? (outside|bahar)\b/.test(text)) found.push({ rule: 'Park Outside', score: 3 });
    const level = text.match(/(?<!\b(?:tower|block|wing|flat|building) ?-?)\bb ?-?([12])\b/), base = /\bbasement|\btehkhana/.test(text);
    if ((base || (level && bike)) && !NOT.test(text)) found.push({ rule: level ? `Basement B${level[1]}` : 'Basement', score: 2 });
    // "Not from gate 1, gate 2 for delivery": each gate is judged by the words up to the next one.
    const gates = [...text.matchAll(/\b(?:(main) gate|gate\W{0,2}(\d{1,2}|ii|iii)\b)/g)];
    gates.forEach((m, i) => {
      const before = text.slice(i ? gates[i - 1].index + gates[i - 1][0].length : 0, m.index), after = text.slice(m.index, gates[i + 1]?.index);
      if ((i ? false : NOT.test(before)) || NOT.test(after) || /\bcloses?\b|\b(residents?|members?) only\b|\bonly (for )?(residents?|members?)\b/.test(after)) return;
      const n = { ii: 2, iii: 3 }[m[2]] ?? Number(m[2]);
      found.push(m[1] ? { rule: 'Main Gate', score: bike || service ? 4 : 1 } : { rule: n === 1 && !service ? 'Gate 1' : `Gate ${n} (Service)`, score: bike || service ? 5 : 2 });
    });
  }
  return found.sort((a, b) => b.score - a.score)[0]?.rule ?? null;
}

/** The evening hour entry stops, 19 to 23, or 0 and 1 after midnight. "10:30 pm" counts as 10, so a warning is never late. */
function curfewOf(all) {
  const found = [];
  for (const { text } of all) {
    const times = [], add = (h, at) => { if (h >= 19 || h <= 1) times.push({ h, at }); };
    for (const m of text.matchAll(/\b(\d{1,2})(?::\d{2})? (am|pm)\b/g)) { const h = +m[1]; if (h >= 1 && h <= 12) add((h % 12) + (m[2] === 'pm' ? 12 : 0), m.index); }
    for (const m of text.matchAll(/\b(2[0-3]|19|00)(?::[0-5]\d(?! ?[ap]m)|[0-5]\d(?= ?(?:hrs?|hours)\b))/g)) add(+m[1], m.index);
    for (const m of text.matchAll(/\b(?:midnight|aadhi raat)\b/g)) add(0, m.index);
    // Without am or pm: "after 10", "raat 11 baje ke baad".
    const bare = text.match(/\b(?:after|beyond|raat|raat ko|raat ke) (\d{1,2})\b(?! ?(?:am|pm|:|min|day|din|hour|ghant|visit|order|person|log|%))/) || text.match(/\b(\d{1,2}) baje (?:raat|ke baad|tak)\b/);
    if (bare && !times.length && !/\b(subah|morning|dopahar)\b/.test(text)) { const h = +bare[1]; if (h >= 8 && h <= 12) add(h === 12 ? 0 : h + 12, 0); }
    if (!times.length || (PLACE_HOURS.test(text) && !DELIVERY.test(text))) continue;
    const score = (DELIVERY.test(text) ? 3 : 0) + (NOT.test(text) || /\b(after|beyond|baad|till|tak|until|curfew)\b/.test(text) ? 2 : 0);
    found.push({ h: times[0].h, score });
  }
  return found.sort((a, b) => b.score - a.score)[0]?.h ?? null;
}

function entryOf(all) {
  if (all.some((p) => /\bmygate\b/.test(p.text))) return 'MyGate';
  // Handing a parcel to the guard at night is not the same as registering.
  const drop = /\b(drop|leave|hand ?over|handed|chho?d\w*|rakh\w*|submit|collect\w*|deposit)\b/;
  return all.some((p) => !drop.test(p.text) && !/\b(available|on duty)\b/.test(p.text) && /\b(regist(er|ry|ration)\w*|rajistar|entry book|log ?book|sign in|security desk|security cabin|security gate|guard)\b/.test(p.text)) ? 'Register' : null;
}

/** Only the lines a rule could come from, without names or phone numbers: the rest of a notice is nobody's business. */
function noteOf(raw) {
  const all = phrases(raw), lines = [...new Set(all.map((p) => p.raw))];
  const keep = lines.filter((l) => { const p = all.filter((x) => x.raw === l); return liftOf(p) || gateOf(p) || curfewOf(p) != null || entryOf(p); })
    .map((l) => l.replace(/\b(mr|mrs|ms|shri|smt|dr)\b\.?\s+\S+(\s+[A-Z][a-z]+)?/gi, '').replace(/\s+/g, ' ').trim()).filter((l) => l && !privacyProblem(l) && !/\d{7,}|\d{3,5}[\s-]\d{3,}/.test(l));
  return keep.join(' / ').slice(0, 240) || null;
}

/** Reads the text of a notice board. Every field is null when the notice does not say it. */
export function parseNoticeText(rawText) {
  const all = phrases(rawText);
  return { bikeGate: gateOf(all), liftRule: liftOf(all), curfewHour: curfewOf(all), entryCheck: entryOf(all), rawNote: noteOf(rawText) };
}

export const RULE_KEYS = ['bikeGate', 'liftRule', 'curfewHour', 'entryCheck'];
export const hasRules = (r) => !!r && RULE_KEYS.some((k) => r[k] != null);

/** Keeps only values this app knows. Rules can arrive in a file or from the server, so nothing else is trusted. Null when empty. */
export function cleanRules(r) {
  if (!r || typeof r !== 'object') return null;
  const note = typeof r.rawNote === 'string' && !privacyProblem(r.rawNote) ? r.rawNote.slice(0, 240) : null;
  const out = {
    bikeGate: typeof r.bikeGate === 'string' && GATE_RULE.test(r.bikeGate) ? r.bikeGate : null,
    liftRule: LIFT_RULES.includes(r.liftRule) ? r.liftRule : null,
    curfewHour: Number.isInteger(r.curfewHour) && r.curfewHour >= 0 && r.curfewHour <= 23 ? r.curfewHour : null,
    entryCheck: ENTRY_CHECKS.includes(r.entryCheck) ? r.entryCheck : null,
    rawNote: note,
  };
  return hasRules(out) ? out : null;
}
/** A new scan adds to the rules already there, and replaces the ones it read again. */
export const joinRules = (old, more) => cleanRules({ ...old, ...Object.fromEntries(Object.entries(more || {}).filter(([, v]) => v != null)) });

/** Is the night rule on at this hour (0 to 23)? From the curfew hour until 5 am. */
export function nightRule(rules, hour = new Date().getHours()) {
  const c = rules?.curfewHour; if (c == null) return false;
  return c < NIGHT_ENDS ? hour >= c && hour < NIGHT_ENDS : hour >= c || hour < NIGHT_ENDS;
}
