import { expect, test } from 'vitest';
import { codeAt, checkCode, newSecret, toBase32, fromBase32, secondsLeft } from '../src/lib/gatecode.js';

// RFC 6238 test key (SHA-1): the ASCII text "12345678901234567890".
const rfc = new TextEncoder().encode('12345678901234567890');
test('matches the official test values', async () => {
  expect(await codeAt(rfc, 59, 8)).toBe('94287082');
  expect(await codeAt(rfc, 1111111109, 8)).toBe('07081804');
  expect(await codeAt(rfc, 1234567890, 8)).toBe('89005924');
  expect(await codeAt(rfc, 20000000000, 8)).toBe('65353130');
});
test('key text round trip', () => {
  expect(fromBase32(toBase32(rfc))).toEqual(rfc);
  expect(newSecret()).toMatch(/^[A-Z2-7]{32}$/);
});
test('a code works for about 30 seconds either side, then stops', async () => {
  const s = newSecret(), t = 1_800_000_000, c = await codeAt(s, t);
  expect(await checkCode(s, c, t)).toBe(true);
  expect(await checkCode(s, c, t + 30)).toBe(true);
  expect(await checkCode(s, c, t + 95)).toBe(false);
  expect(await checkCode(s, '000000' === c ? '111111' : '000000', t)).toBe(false);
  expect(await checkCode(newSecret(), c, t)).toBe(false);     // another gate's code
  expect(await checkCode(s, '12', t)).toBe(false);
});
test('countdown', () => { expect(secondsLeft(0)).toBe(30); expect(secondsLeft(29_000)).toBe(1); });
