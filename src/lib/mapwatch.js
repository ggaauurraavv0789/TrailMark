// Decides whether the street map can be used. Until it is ready, and whenever it fails, the canvas radar is shown.
export const MAP_WAIT = 12000;     // ms: give up on a map that has not loaded
export const MAP_RETRY = 30000;    // ms: try again this long after a failure
export const MAX_TILE_ERRORS = 3;  // tiles failing in a row, with none loading in between

/**
 * Starts a map and watches it. make() builds it (may be async, may throw, for example with no WebGL).
 * Calls onReady(map) once streets have really loaded, or onFail(reason) once, and then removes the map.
 * Returns a function that stops everything.
 */
export function startMap(make, { onReady, onFail, online = () => true, net = globalThis, wait = MAP_WAIT } = {}) {
  let map = null, over = false, ready = false, loaded = false, tiles = 0, errors = 0;
  const offline = () => fail('offline');
  const end = () => { over = true; clearTimeout(timer); net.removeEventListener?.('offline', offline); try { map?.remove(); } catch { /* already gone */ } map = null; };
  const fail = (why) => { if (over) return; end(); onFail?.(why); };
  const check = () => { if (!over && !ready && loaded && tiles > 0) { ready = true; clearTimeout(timer); onReady?.(map); } };
  const timer = setTimeout(() => fail('timeout'), wait);
  net.addEventListener?.('offline', offline);
  if (!online()) { Promise.resolve().then(() => fail('offline')); return end; }
  (async () => {
    try {
      const m = await make();
      if (over) { m.remove(); return; }
      map = m;
      m.on('load', () => { loaded = true; check(); });
      m.on('sourcedata', (e) => { if (e.sourceId === 'osm' && e.tile?.state === 'loaded') { tiles++; errors = 0; check(); } });
      m.on('error', (e) => {
        if (e.tile) { if (++errors >= MAX_TILE_ERRORS) fail('tiles'); }
        else if (!ready && e.sourceId === 'osm') fail('tiles');      // the tile list itself did not load
      });
      m.on('webglcontextlost', () => fail('graphics'));
    } catch (e) { fail(e?.message || 'failed'); }
  })();
  return end;
}
