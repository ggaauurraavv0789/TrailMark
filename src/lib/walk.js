// Live position, steps and direction from one of three sources:
// 'phone' (WalkPlugin.java), 'browser' (navigator.geolocation) or 'demo' (pretend walk from sim.js).
import { Capacitor, registerPlugin } from '@capacitor/core';
import { fakeWalk, demoLine } from './sim.js';
import { ridePoints } from './sampleRide.js';
import { Line, bearing } from './geo.js';

const Walk = registerPlugin('Walk');
export const native = Capacitor.isNativePlatform();
export const defaultSource = native ? 'phone' : 'browser';

/** An error with a `code`: 'denied', 'approximate', 'off', 'unsupported' or 'failed'. */
const fail = (code, message) => Object.assign(new Error(message), { code });

/**
 * Starts listening. Returns a function that stops everything.
 * on: { fix({lat,lng,acc,speed,course,t,mock}), steps(count so far), step() for each single step, heading(deg), error(err) }
 * Physical activity is not asked for here: Sheet.jsx explains it first and then calls askSteps(). opts.ride: the demo starts on the road, not at the gate.
 */
export async function startWalk(source, on, opts) {
  if (source === 'phone') return startPhone(on);
  if (source === 'demo') return startDemo(on, opts);
  return startBrowser(on);
}

async function startPhone(on) {
  const hs = await Promise.all([
    Walk.addListener('fix', (f) => on.fix?.(f)),
    Walk.addListener('steps', (s) => on.steps?.(s.count)),
    Walk.addListener('step', () => on.step?.()),
    Walk.addListener('heading', (h) => on.heading?.(h.deg)),
  ]);
  const off = () => hs.forEach((h) => h.remove());
  try {
    const info = await Walk.start({ askSteps: false });
    on.info?.(info);
  } catch (e) {
    off();
    throw fail(['denied', 'approximate', 'off'].includes(e.code) ? e.code : 'failed', e.message);
  }
  return () => { off(); Walk.stop().catch(() => {}); };
}

function startBrowser(on) {
  if (!navigator.geolocation) throw fail('unsupported', 'This browser has no GPS');
  const id = navigator.geolocation.watchPosition(
    (p) => on.fix?.({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, speed: p.coords.speed ?? undefined, course: p.coords.heading ?? undefined, t: p.timestamp, mock: false }),
    (e) => on.error?.(fail(e.code === 1 ? 'denied' : 'failed', e.message)),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

// Pretend GPS: a fresh noisy walk of the demo route each time, played 5 times faster than real life.
let demoRun = 0;
export const DEMO_SPEEDUP = 5;
const demo = new Line(demoLine), SAMPLE_SPEED = 9, RIDE_TICKS = 2;   // the ride: 9 m/s, and slower on screen than the walk
function startDemo(on, { ride = false } = {}) {
  const t0 = Date.now();
  let i = 0, n = 0, steps = 0, path = null, riding = false, beat = 0, timer;
  let still = { ...(ride ? ridePoints[0] : demoLine[0]), acc: 6, speed: 0, mock: false };
  const tick = () => {
    if (path && riding) {
      if (beat++ % RIDE_TICKS) return;
      const p = path[i++]; if (p) { on.fix?.({ ...p, t: t0 + n++ * 1000 }); return; }
      path = null; riding = false;                                  // at the gate, waiting
    }
    if (!path) { on.fix?.({ ...still, t: t0 + n++ * 1000 }); return; }
    const p = path[Math.min(i++, path.length - 1)];
    if (i <= path.length) { steps += 2; on.steps?.(steps); }
    on.fix?.({ ...p, t: t0 + n++ * 1000 });
    const ahead = demo.at(Math.min(demo.len, Math.max(0, i - 1) * 1.3 + 6)), here = demo.at(Math.max(0, i - 1) * 1.3);
    on.heading?.(bearing(here, ahead));   // the demo walker faces along the route
  };
  timer = setInterval(tick, 1000 / DEMO_SPEEDUP);
  const stop = () => clearInterval(timer);
  // The demo starts moving when told to, and stays at the end when the route is done.
  stop.go = (leg) => { riding = leg === 'ride'; still = { ...still, ...demoLine[0] }; i = 0;
    if (riding) { path = fakeWalk(ridePoints, { noise: 2, speed: SAMPLE_SPEED, seed: 11, t0 }); return; }
    path = fakeWalk(demoLine, { noise: 3, seed: 101 + 37 * demoRun++, t0 }); };
  return stop;
}

export const openSettings = () => (native ? Walk.openSettings() : Promise.resolve());
export const openLocationSettings = () => (native ? Walk.openLocationSettings() : Promise.resolve());
export const openMaps = (lat, lng) => (native ? Walk.openMaps({ lat, lng }) : window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=two-wheeler`));

/** May steps be counted? 'granted', 'prompt', 'denied', or 'none' when there is nothing to ask (no sensor, a browser or the demo). Never asks. */
export const stepsState = (source) => (native && source === 'phone' ? Walk.stepsState().then((r) => r.state).catch(() => 'none') : Promise.resolve('none'));
/** Asks for the physical activity permission. Following goes on the same if it is refused. */
export const askSteps = () => Walk.askSteps().then((r) => !!r.steps).catch(() => false);

/** 'granted', 'prompt' or 'denied' for location, without asking. */
export async function locationState(source) {
  try {
    if (source === 'demo') return 'granted';
    if (source === 'phone') { const s = await Walk.checkPermissions(); return s.location === 'granted' ? 'granted' : s.location === 'denied' ? 'denied' : 'prompt'; }
    const s = await navigator.permissions?.query({ name: 'geolocation' }); return s?.state || 'prompt';
  } catch { return 'prompt'; }
}

/** While on, the phone's Back button calls `onBack` instead of closing the app. Returns a function that turns it off. */
export function guardBack(onBack) {
  if (!native) return () => {};
  const h = Walk.addListener('back', onBack);
  Walk.guardBack({ on: true }).catch(() => {});
  return () => { Walk.guardBack({ on: false }).catch(() => {}); h.then((x) => x.remove()); };
}

/** Tells Android the theme chosen in the menu, so its own start screen matches next time (Android 12 and newer). */
export const nightMode = (dark) => (native ? Walk.nightMode({ dark }).catch(() => {}) : Promise.resolve());
/** Keeps the screen on (guard screen). */
/** Nearby Wi-Fi routers [{ bssid, level }], or [] in a browser, the demo, or when the phone gives nothing. */
export const scanWifi = (source) => (native && source === 'phone' ? Walk.wifiScan().then((r) => r.list || []).catch(() => []) : Promise.resolve([]));
export const keepAwake = (on) => (native ? Walk.keepAwake({ on }).catch(() => {}) : Promise.resolve());
