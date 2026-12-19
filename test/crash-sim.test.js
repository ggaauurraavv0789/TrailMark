// 5,600 pretend rides. The limits below are a little looser than the result, so an honest small change does not fail the build.
import { expect, test } from 'vitest';
import { CrashGuard } from '../src/lib/crashGuard.js';
import { FALSE_ALARMS, CRASHES, REPORTED, TEST_RIDES, play } from '../src/lib/crashSim.js';

const N = 400;
/** Share of rides that reach the countdown. */
function rate(ride) { let hit = 0; for (let i = 1; i <= N; i++) { let reached = false; const g = new CrashGuard({ on: (s) => { if (s === 'COUNTDOWN') reached = true; } }); g.arm(); play(ride, i, g); hit += reached; } return hit / N; }
const show = (name, r) => console.log(`${name.padEnd(42)} ${(100 * r).toFixed(1).padStart(5)}%`);

test.concurrent.each(Object.entries(FALSE_ALARMS))('no countdown: %s', (name, ride) => { const r = rate(ride); show(name, r); expect(r).toBeLessThanOrEqual(0.005); }, 30000);
test.concurrent.each(Object.entries(CRASHES))('countdown: %s', (name, ride) => { const r = rate(ride); show(name, r); expect(r).toBeGreaterThanOrEqual(0.9); }, 30000);
test.concurrent.each(Object.entries(REPORTED))('only reported: %s', (name, ride) => { const r = rate(ride); show(name, r); expect(r).toBeLessThan(0.7); }, 30000);

test('the two tests in the side menu do what their names say', () => {
  for (const [kind, want] of [['pothole', false], ['crash', true]]) { const seen = [], g = new CrashGuard({ on: (s) => seen.push(s) }); g.arm(); play(TEST_RIDES[kind], 3, g); expect(seen.includes('COUNTDOWN'), kind).toBe(want); if (!want) { expect(g.lastBump.peak).toBeGreaterThan(3.2); expect(g.lastBump.turned).toBeLessThan(40); } }
});
