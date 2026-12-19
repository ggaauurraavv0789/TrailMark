import { expect, test } from 'vitest';
import { scramble, compareWifi, wifiCheck } from '../src/lib/wifi.js';
import { secondPersonCheck } from '../src/lib/checks.js';
import { fakeWalk, demoLine } from '../src/lib/sim.js';

const scan = (ids, level = -60) => ids.map((n) => ({ bssid: `AA:BB:CC:00:00:${String(n).padStart(2, '0')}`, level }));

test('only scrambled router ids are kept, never names, and the same router differs between trails', async () => {
  const a = await scramble([...scan([1, 2, 3]), { bssid: 'aa:bb:cc:00:00:01', ssid: 'Home-Network', level: -40 }], 'trail-1');
  expect(a.length).toBe(3);
  expect(a.every((h) => /^[0-9a-f]{12}$/.test(h))).toBe(true);
  expect(JSON.stringify(a)).not.toMatch(/aa:bb|Home-Network/i);
  const b = await scramble(scan([1, 2, 3]), 'trail-2');
  expect(a.some((h) => b.includes(h))).toBe(false);
});

test('weak routers are dropped and only the strongest 15 are kept', async () => {
  expect((await scramble(scan([1, 2], -95), 't')).length).toBe(0);
  expect((await scramble(scan([...Array(30).keys()]), 't')).length).toBe(15);
});

test('compare: match, different, or not enough to say', async () => {
  const made = await scramble(scan([1, 2, 3, 4, 5, 6]), 't'), same = await scramble(scan([2, 3, 4, 5, 9]), 't'), other = await scramble(scan([20, 21, 22, 23]), 't');
  expect(compareWifi(made, same).state).toBe('match');
  expect(compareWifi(made, other).state).toBe('different');
  expect(compareWifi(made, made.slice(0, 2)).state).toBe('unknown');
});

test('different Wi-Fi never fails an honest walk', async () => {
  const trail = { line: demoLine, createdBy: 'maker', wifi: { gate: await scramble(scan([1, 2, 3, 4]), 't'), tower: await scramble(scan([5, 6, 7, 8]), 't') } };
  const w = fakeWalk(demoLine, { seed: 4 }), steps = Math.round(w.length * 1.8);
  const away = { gate: await scramble(scan([30, 31, 32, 33]), 't'), tower: await scramble(scan([40, 41, 42, 43]), 't') };
  const r = secondPersonCheck(trail, 'rider2', w, steps, 1, { wifi: away });
  expect(r.check.ok).toBe(true);
  expect(r.check.checks.find((c) => c.id === 'wifi')).toMatchObject({ state: 'info' });
  expect(r.check.checks.some((c) => c.state === 'fail')).toBe(false);
  expect(wifiCheck(trail.wifi, null).state).toBe('skip');                 // no scan (browser, Wi-Fi off): fine
  expect(wifiCheck(trail.wifi, { gate: trail.wifi.gate }).state).toBe('pass');
});

test('Wi-Fi cannot rescue a walk somewhere else', async () => {
  const trail = { line: demoLine, createdBy: 'maker', wifi: { gate: await scramble(scan([1, 2, 3, 4]), 't') } };
  const elsewhere = fakeWalk([demoLine[0], demoLine.at(-1)], { seed: 2 });
  const r = secondPersonCheck(trail, 'rider2', elsewhere, Math.round(elsewhere.length * 1.8), 1, { wifi: { gate: trail.wifi.gate } });
  expect(r.check.ok).toBe(false);
});
