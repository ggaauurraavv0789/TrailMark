// The phone's Back button: one listener for the whole app, and only the newest screen or box reacts.
import fs from 'node:fs';
import { expect, test, vi } from 'vitest';
const phone = { press: null, on: 0, off: 0 };
vi.mock('../src/lib/walk.js', () => ({ guardBack: (fn) => { phone.press = fn; phone.on++; return () => { phone.press = null; phone.off++; }; } }));
const { onBack } = await import('../src/lib/useBack.js');

test('only the newest handler reacts, and the phone closes the app again when none is left', () => {
  const heard = [], screen = onBack(() => heard.push('screen')), camera = onBack(() => heard.push('camera'));
  phone.press(); camera(); phone.press(); expect(heard).toEqual(['camera', 'screen']); expect(phone.on).toBe(1);
  screen(); expect(phone.press).toBe(null); expect(phone.off).toBe(1);
  const next = onBack(() => heard.push('next')); phone.press(); expect(heard.at(-1)).toBe('next'); next();
});

test("the sign-in plugin's own Back handler is off, or it would swallow every press", () => {
  expect(JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')).plugins.App.disableBackButtonHandler).toBe(true);
});
