// Copies the code the phone and the server must share into supabase/functions/_shared.
// Run with: npm run sync:server   (a test fails if the copies drift)
import fs from 'node:fs';
export const SHARED = ['geo.js', 'limits.js', 'gatecode.js', 'privacy.js', 'checks.js', 'wifi.js', 'reportrules.js', 'nearby.js'];
const here = new URL('..', import.meta.url);
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  for (const f of SHARED) {
    const text = fs.readFileSync(new URL('src/lib/' + f, here), 'utf8');
    fs.writeFileSync(new URL('supabase/functions/_shared/' + f, here), '// Copied from src/lib by scripts/sync-server.mjs. Edit the original, then run npm run sync:server.\n' + text);
  }
  console.log('Copied', SHARED.join(', '));
}
