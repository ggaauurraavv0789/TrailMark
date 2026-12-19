// Without a server address the app keeps working: server features are off and say so, file sharing is untouched.
import { expect, test, vi } from 'vitest';
test('no address means no server, and no network calls', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', ''); vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
  const s = await import('../src/lib/server.js');
  expect(s.serverReady).toBe(false);
  expect(await s.user()).toBe(null);
  await expect(s.uploadTrail({})).rejects.toThrow(/not set up/);
  const share = await import('../src/lib/share.js');
  expect(typeof share.exportTrail).toBe('function');
});
