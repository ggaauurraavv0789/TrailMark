// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// Nearby Wi-Fi as a supporting signal. Only router hardware ids (BSSIDs), never network names, and only scrambled:
// each id is hashed (SHA-256) with the trail's id, so the same router looks different in every trail and cannot simply be
// looked up in public Wi-Fi maps. This makes the values hard to reverse, not impossible. Wi-Fi never fails a check on its own.
export const KEEP = 15;            // strongest routers kept
export const MIN_LEVEL = -85;      // dBm: weaker ones are too unreliable
export const MIN_FOR_COMPARE = 3;  // fewer than this on either side: not compared
export const MATCH = 0.2;          // share of routers in common that counts as a match

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Scrambles a scan: [{ bssid, level }] -> sorted list of 12-character hashes, strongest routers only. */
export async function scramble(scan, salt) {
  const ids = [...new Set((scan || []).filter((w) => w?.bssid && (w.level ?? -50) >= MIN_LEVEL).sort((a, b) => (b.level ?? -50) - (a.level ?? -50)).map((w) => w.bssid.toLowerCase()))].slice(0, KEEP);
  const out = [];
  for (const id of ids) out.push(hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`trailmark:${salt}:${id}`))).slice(0, 12));
  return out.sort();
}

/** 'match', 'different' or 'unknown', with the share of routers in common. */
export function compareWifi(a = [], b = []) {
  if (a.length < MIN_FOR_COMPARE || b.length < MIN_FOR_COMPARE) return { state: 'unknown', score: null };
  const A = new Set(a), common = b.filter((x) => A.has(x)).length, score = common / new Set([...a, ...b]).size;
  return { state: score >= MATCH ? 'match' : 'different', score: Math.round(score * 100) / 100 };
}

/** A check line for the walk checks. Never 'fail': at worst 'info', so it cannot block an honest person. */
export function wifiCheck(trailWifi, walkWifi) {
  const parts = ['gate', 'tower'].map((k) => compareWifi(trailWifi?.[k], walkWifi?.[k]));
  if (parts.some((p) => p.state === 'match')) return { id: 'wifi', state: 'pass', text: 'Nearby Wi-Fi matches the trail' };
  if (parts.every((p) => p.state === 'unknown')) return { id: 'wifi', state: 'skip', text: 'Wi-Fi not compared' };
  return { id: 'wifi', state: 'info', text: 'Nearby Wi-Fi was different. This does not count against you' };
}
