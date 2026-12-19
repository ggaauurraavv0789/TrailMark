// The sample walk must run with no internet and no sign-in, and the app's texts must stay honest.
import fs from 'node:fs';
import { expect, test, vi } from 'vitest';
import { sampleRide, ridePoints } from '../src/lib/sampleRide.js';
import { Ride } from '../src/lib/ride.js';
import { Motion } from '../src/lib/motion.js';
import { Track, Guide, metres } from '../src/lib/geo.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';
import { rideCue, gateBrief } from '../src/lib/voice.js';
import { DEMO_RULES } from '../src/lib/demo.js';
import { LIMITS } from '../src/lib/limits.js';

test('the sample ride reaches the gate offline, with both turns spoken and no request', () => {
  const fetchFn = vi.fn(), gate = demoLine[0]; expect(metres(ridePoints[0], gate)).toBeGreaterThan(LIMITS.rideOffer);
  for (let seed = 1; seed <= 40; seed++) {
    const r = new Ride(gate, { fetchFn, route: sampleRide() }), t = new Track(), m = new Motion(), said = new Map(), words = []; let out;
    for (const f of fakeWalk(ridePoints, { noise: 2, speed: 9, seed, t0: 0 })) { const n = t.add(f); if (!n) continue; out = r.update({ ...n, ...m.update(f, n) }, false); const c = rideCue(out, { way: 'ahead' }, said); if (c) { said.set(c.key, 0); words.push(c.text); } if (out.arrived) break; expect(out.state).toBe('route'); }
    expect(out.arrived).toBe(true); expect(words.filter((w) => /turn left$/.test(w)).length).toBe(2); expect(words.filter((w) => w === 'Turn left now').length).toBe(2); expect(words.join(' ')).not.toMatch(/no route|left the route|Turn around/);
  }
  expect(fetchFn).not.toHaveBeenCalled();
});

test('the sample walk after the ride reaches the tower, and its brief has the night rule', () => {
  const t = new Track(), g = new Guide(demoLine); let out; for (const f of fakeWalk(demoLine, { noise: 3, seed: 101 })) { const n = t.add(f); if (n) out = g.update(n); }
  expect(out.arrived).toBe(true); expect(gateBrief(DEMO_RULES, 'en', true)).toMatch(/Night rule is on.*gate 2.*Service lift only/); expect(gateBrief(DEMO_RULES, 'hi', true)).toMatch(/रात का नियम/);
});

const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.(jsx?|html)$/.test(f.name) ? [`${dir}/${f.name}`] : []));
test('no promises the app cannot keep, and no made-up partners', () => {
  for (const f of [...files('src'), 'index.html', 'README.md']) {
    const text = fs.readFileSync(f, 'utf8');
    expect(text, f).not.toMatch(/100% accurate|guaranteed|10-minute|hostel|official (iqoo|swiggy|zomato)|★/i);
  }
});

test('Android asks for steps only after the app has said why', () => {
  const walk = fs.readFileSync('src/lib/walk.js', 'utf8'); expect(walk).toContain('Walk.start({ askSteps: false })'); expect(walk).not.toContain('askSteps: true');
  for (const f of files('src').filter((x) => !/Sheet\.jsx|walk\.js/.test(x))) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/\baskSteps\(/);
  for (const f of files('src').filter((x) => !/Camera\.jsx/.test(x))) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/getUserMedia/);
});
