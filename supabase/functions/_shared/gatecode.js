// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.
// Gate codes: 6 digits that change every 30 seconds (the TOTP method, RFC 6238), shown on the guard's phone.
// The secret stays with the guard's phone and, later, the server. A rider types the code; only a holder of the secret can check it.
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const STEP = 30;

export function toBase32(bytes) { let bits = 0, v = 0, out = ''; for (const b of bytes) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += A[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += A[(v << (5 - bits)) & 31]; return out; }
export function fromBase32(s) { const out = []; let bits = 0, v = 0; for (const c of s.replace(/=+$/, '').toUpperCase()) { const i = A.indexOf(c); if (i < 0) throw new Error('Bad gate key'); v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(out); }

export const newSecret = () => toBase32(crypto.getRandomValues(new Uint8Array(20)));

/** The code for a moment (seconds since 1970). */
export async function codeAt(secret, seconds, digits = 6) {
  const counter = Math.floor(seconds / STEP), msg = new Uint8Array(8);
  for (let i = 7, c = counter; i >= 0; i--, c = Math.floor(c / 256)) msg[i] = c & 255;
  const key = await crypto.subtle.importKey('raw', typeof secret === 'string' ? fromBase32(secret) : secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg)), o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** digits).padStart(digits, '0');
}

/** True if `code` was shown within one step either side of `seconds`, allowing for small clock differences. */
export async function checkCode(secret, code, seconds) {
  const c = String(code || '').replace(/\D/g, '');
  if (c.length !== 6) return false;
  for (const d of [0, -1, 1]) if ((await codeAt(secret, seconds + d * STEP)) === c) return true;
  return false;
}

export const secondsLeft = (ms = Date.now()) => STEP - (Math.floor(ms / 1000) % STEP);
