// The street map must never be needed: when it cannot load, the canvas radar is used.
import { expect, test, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { startMap, MAX_TILE_ERRORS } from '../src/lib/mapwatch.js';
import { mapStyle, routeLayers, splitRoute, TILES } from '../src/lib/mapstyle.js';
import FollowMap from '../src/FollowMap.jsx';
import { Line } from '../src/lib/geo.js';
import { demoLine } from '../src/lib/sim.js';

const fakeMap = () => { const on = {}; return { removed: 0, on: (k, f) => { (on[k] ||= []).push(f); }, send: (k, e = {}) => (on[k] || []).forEach((f) => f(e)), remove() { this.removed++; } }; };
const net = () => Object.assign(new EventTarget(), {});
const run = (make, extra = {}) => { const got = []; const stop = startMap(make, { onReady: () => got.push('map'), onFail: (why) => got.push(`canvas: ${why}`), net: net(), ...extra }); return { got, stop }; };
const tick = () => new Promise((r) => setTimeout(r, 0));
const good = { sourceId: 'osm', tile: { state: 'loaded' } }, bad = { sourceId: 'osm', tile: { state: 'errored' } };

test('the map is used only once real streets have loaded', async () => {
  const m = fakeMap(), { got } = run(() => m); await tick();
  m.send('load'); expect(got).toEqual([]);                       // the style alone is an empty map
  m.send('sourcedata', good); expect(got).toEqual(['map']);
});

test('the fallback is used when the map cannot load', async () => {
  let made = 0;
  const off = run(() => { made++; return fakeMap(); }, { online: () => false }); await tick();
  expect(off.got).toEqual(['canvas: offline']); expect(made).toBe(0);
  const broken = run(() => { throw new Error('no WebGL'); }); await tick();
  expect(broken.got).toEqual(['canvas: no WebGL']);
  const list = fakeMap(), a = run(() => list); await tick(); list.send('error', { sourceId: 'osm' });
  expect(a.got).toEqual(['canvas: tiles']); expect(list.removed).toBe(1);
  const tiles = fakeMap(), b = run(() => tiles); await tick(); tiles.send('load');
  for (let i = 0; i < MAX_TILE_ERRORS; i++) tiles.send('error', bad);
  expect(b.got).toEqual(['canvas: tiles']);
});

test('a map that hangs is given up, and reports only once', async () => {
  vi.useFakeTimers();
  const m = fakeMap(), { got } = run(() => m, { wait: 1000 }); await vi.advanceTimersByTimeAsync(1001);
  m.send('load'); m.send('sourcedata', good); m.send('error', bad);
  expect(got).toEqual(['canvas: timeout']); expect(m.removed).toBe(1);
  vi.useRealTimers();
});

test('losing the internet or the tiles during a walk goes back to the canvas; one bad tile does not', async () => {
  const n = net(), m = fakeMap(), a = run(() => m, { net: n }); await tick(); m.send('load'); m.send('sourcedata', good);
  m.send('error', bad); m.send('error', bad); m.send('sourcedata', good); m.send('error', bad);
  expect(a.got).toEqual(['map']);
  n.dispatchEvent(new Event('offline')); expect(a.got).toEqual(['map', 'canvas: offline']);
});

test('closing the screen while the map is still being built leaves nothing behind', async () => {
  const m = fakeMap(); let done; const { got, stop } = run(() => new Promise((r) => { done = () => r(m); }));
  stop(); done(); await tick();
  expect(m.removed).toBe(1); expect(got).toEqual([]);
});

test('the follow view shows the canvas radar until the map is ready', () => {
  const html = renderToStaticMarkup(createElement(FollowMap, { line: new Line(demoLine), at: 0, me: demoLine[0], heading: 0, stops: [] }));
  expect(html).toContain('class="radar"'); expect(html).toContain('map-hidden'); expect(html).not.toContain('map-note');
});

test('the route is cut where the rider is: grey behind, gold ahead', () => {
  const l = new Line(demoLine), r = splitRoute(l, 80), here = [l.at(80).lng, l.at(80).lat];
  expect(r.walked.geometry.coordinates.at(-1)).toEqual(here); expect(r.left.geometry.coordinates[0]).toEqual(here);
  expect(r.walked.geometry.coordinates.length + r.left.geometry.coordinates.length).toBe(demoLine.length + 2);
  for (const at of [0, l.len, -5, 9999]) for (const part of Object.values(splitRoute(l, at))) expect(part.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
});

test('the map needs no key, credits OpenStreetMap, and draws the route outline under the gold', () => {
  expect(TILES).toMatch(/^https:/); expect(JSON.stringify(mapStyle('dark'))).not.toMatch(/key=|token=/);
  expect(mapStyle().sources.osm.attribution).toMatch(/OpenMapTiles.*OpenStreetMap/);
  const ids = routeLayers().map((x) => x.id); expect(ids.indexOf('left-edge')).toBeLessThan(ids.indexOf('left'));
});

test('the dark map has the same layers as the light one, in other colours, with the same gold route', () => {
  const ids = (x) => x.map((l) => l.id), light = mapStyle('light').layers, dark = mapStyle('dark').layers;
  expect(ids(dark)).toEqual(ids(light)); expect(JSON.stringify(dark)).not.toBe(JSON.stringify(light)); expect(JSON.stringify([light, dark])).not.toContain('undefined');
  for (const t of ['light', 'dark']) expect(routeLayers(t).find((l) => l.id === 'left').paint['line-color']).toBe('#F5B800');
});
