// A made-up trail for showing the app indoors. Always labelled DEMO. It follows the same route as demo GPS.
import { demoLine } from './sim.js';
import { saveTrail, saveMedia, getTrail } from './trails.js';

export const DEMO_ID = 'demo-trail', PLACE = 'Sample route (store-seeded example)';

// Simple drawn pictures, clearly marked as demo, instead of real photos.
const picture = (title, line) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="#14432E"/>` +
  `<rect x="20" y="20" width="600" height="440" rx="18" fill="none" stroke="#F5B800" stroke-width="6" stroke-dasharray="18 12"/>` +
  `<text x="320" y="210" font-family="sans-serif" font-size="52" font-weight="700" fill="#FFFFFF" text-anchor="middle">${title}</text>` +
  `<text x="320" y="270" font-family="sans-serif" font-size="28" fill="#CFE2D7" text-anchor="middle">${line}</text>` +
  `<text x="320" y="400" font-family="sans-serif" font-size="30" font-weight="700" fill="#F5B800" text-anchor="middle">DEMO PHOTO</text></svg>`);

/** The sample's made-up rules, so the chips, the Gate Brief and the night rule can be seen without a notice board. */
export const DEMO_RULES = { bikeGate: 'Gate 2 (Service)', liftRule: 'Service Lift Only', curfewHour: 22, entryCheck: null, rawNote: null };

/** Adds the demo trail if it is missing, and returns its id. One saved by an older version gets the new name and the rules. */
export async function ensureDemoTrail() {
  const old = await getTrail(DEMO_ID);
  if (old) { if (!old.rules || old.place !== PLACE) await saveTrail({ ...old, place: PLACE, rules: DEMO_RULES }); return DEMO_ID; }
  const stops = [
    { at: 0, title: 'Gate 2', line: 'Enter by the small gate' },
    { at: 55, title: 'Turn right', line: 'At the club house' },
    { at: 103, title: 'Turn left', line: 'Past the parking ramp' },
    { at: 160, title: 'Tower A', line: 'Lift lobby on the left' },
  ];
  const saved = [];
  for (const s of stops) saved.push({ id: `demo-stop-${s.at}`, at: s.at, sign: '', note: s.line, photo: await saveMedia(picture(s.title, s.line)) });
  await saveTrail({
    id: DEMO_ID, demo: true, place: PLACE, gate: 'Demo Gate 2', tower: 'Demo Tower A',
    line: demoLine, stops: saved, rules: DEMO_RULES, createdBy: 'demo',
    inside: [{ id: 'demo-lift', kind: 'photo', note: 'Lift lobby: lifts on the left of the entrance', media: await saveMedia(picture('Lift lobby', 'Lifts on the left of the entrance')) }], createdAt: Date.now(), checks: [],
  });
  return DEMO_ID;
}
