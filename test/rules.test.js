import { expect, test } from 'vitest';
import { parseNoticeText as parse, cleanRules, joinRules, nightRule, hasRules } from '../src/lib/rules.js';

const NONE = { bikeGate: null, liftRule: null, curfewHour: null, entryCheck: null, rawNote: null };
const each = (field, cases) => { for (const [text, want] of cases) expect(parse(text)[field], text).toBe(want); };

test('a clean English notice gives every rule', () => {
  const r = parse('NOTICE\nAll delivery bikes must use Gate 2.\nService lift only.\nNo delivery entry after 10 PM.\nMyGate approval is compulsory.');
  expect(r).toMatchObject({ bikeGate: 'Gate 2 (Service)', liftRule: 'Service Lift Only', curfewHour: 22, entryCheck: 'MyGate' });
  expect(r.rawNote).toContain('Service lift only');
});

test('a Hinglish notice gives every rule', () => {
  expect(parse('SOOCHNA\nDelivery wale bhaiya Gate No. 3 se aaye\nLift ka use mana hai, seedhi se jaye\nRaat 11 baje ke baad entry band\nGuard ke paas register me entry kare'))
    .toMatchObject({ bikeGate: 'Gate 3 (Service)', liftRule: 'Stairs Only', curfewHour: 23, entryCheck: 'Register' });
});

test('messy camera text is still understood', () => {
  expect(parse('N0TICE\n~ DEL1VERY B0YS USE GATE N0. 2 ~\n5ERVICE LlFT 0NLY!!\nN0 ENTRY AFTER 1O P.M.\nMY GATE APPR0VAL')).toMatchObject({ bikeGate: 'Gate 2 (Service)', liftRule: 'Service Lift Only', curfewHour: 22, entryCheck: 'MyGate' });
  expect(parse('delivery\nuse\nGATE-2\n\nSERVICE\nLIFT\n|  no entry after ll pm |')).toMatchObject({ bikeGate: 'Gate 2 (Service)', liftRule: 'Service Lift Only', curfewHour: 23 });
  expect(parse('SERV1CE L1FT\nSTA1RS')).toMatchObject({ liftRule: 'Service Lift Only' });
  expect(parse('MyCate  entry  I0PM')).toMatchObject({ entryCheck: 'MyGate', curfewHour: 22 });
});

test('which gate or parking place', () => each('bikeGate', [
  ['Gate 2', 'Gate 2 (Service)'], ['GATE NO 4 FOR DELIVERY', 'Gate 4 (Service)'], ['gate2 delivery entry', 'Gate 2 (Service)'],
  ['Delivery not allowed from Gate 1, use Gate 2', 'Gate 2 (Service)'], ['Gate 1 se entry nahi Gate 2 se aaye', 'Gate 2 (Service)'], ['NO DELIVERY FROM\nGATE 1\nUSE GATE 3', 'Gate 3 (Service)'],
  ['Gate 1 residents only\nGate 2 delivery', 'Gate 2 (Service)'], ['NO PARKING\nGATE 2 FOR DELIVERY', 'Gate 2 (Service)'],
  ['Gate 1 closes at 11 pm. Gate 2 open 24 hours', 'Gate 2 (Service)'], ['Riders enter from main gate', 'Main Gate'], ['Main gate closed for delivery. Use gate 2', 'Gate 2 (Service)'],
  ['Park your bike outside', 'Park Outside'], ['Bike bahar park kare', 'Park Outside'], ['Delivery bikes not allowed inside', 'Park Outside'],
  ['Two wheeler parking in basement B2', 'Basement B2'], ['Park in B1', 'Basement B1'], ['Bikes in basement', 'Basement'], ['Basement parking not for delivery', null],
  ['Tower B2', null], ['Meeting in tower B1 parking hall', null], ['Keep the society clean', null],
]));

test('which lift, and signs about lifts that are not delivery rules', () => each('liftRule', [
  ['Use service lift', 'Service Lift Only'], ['Main lift not allowed', 'Service Lift Only'], ['Rs. 500 fine for using passenger lift', 'Service Lift Only'],
  ['No lift for delivery', 'Stairs Only'], ['Lift use karne par 500 fine', 'Stairs Only'], ['Please use the stairs', 'Stairs Only'], ['Delivery staff do not use lift', 'Stairs Only'], ['sirf seedhi', 'Stairs Only'],
  ['Any lift can be used', 'Any Lift'], ['koi bhi lift use kare', 'Any Lift'],
  ['Service lift not working', null], ['In case of fire do not use lift, use stairs', null], ['In case of fire use stairs', null], ['No smoking in lift', null], ['Lift lobby', null], ['Staircase B', null], ['Fine day for a walk', null],
]));

test('when entry stops', () => each('curfewHour', [
  ['No entry after 10 pm', 22], ['10 PM', 22], ['11PM', 23], ['11.00 p.m. ke baad entry nahi', 23], ['No delivery after 12 am', 0], ['Entry closes at midnight', 0], ['after 10', 22], ['No delivery after 10', 22],
  ['Raat 10 baje ke baad delivery mana hai', 22], ['10 baje ke baad entry band', 22], ['Delivery timings 7 AM to 10 PM', 22], ['Gate closed 11 PM to 5 AM', 23], ['No entry after 22:00 hrs', 22], ['No entry after 2300 hrs', 23],
  ['No entry after 10:30 pm', 22], ['Swimming pool open till 9 pm\nNo delivery entry after 11 pm', 23],
  ['Swimming pool open till 9 pm', null], ['Date 20.12.2026', null], ['Open from 10 am', null], ['Subah 10 baje ke baad', null], ['Report after 10 minutes', null], ['Fine Rs 1000', null], ['Meeting at 8 pm in club hall', null],
]));

test('how to register, but not where to drop at night', () => each('entryCheck', [
  ['MyGate', 'MyGate'], ['My Gate app entry', 'MyGate'], ['MYGATE approval at security desk', 'MyGate'], ['Entry in register', 'Register'], ['Show ID to the guard', 'Register'], ['Report at security desk', 'Register'],
  ['Drop the parcel at the security desk after 10 pm', null], ['Parcel guard ke paas chhod de', null], ['Gate 2', null], ['Guard available 24 hours', null],
]));

test('nothing to read gives nothing, and never throws', () => {
  for (const t of ['', '   \n ', null, undefined, '~~ || ..', 'Happy Diwali to all residents', '%$#@ 0O0O l1l1']) expect(parse(t), String(t)).toEqual(NONE);
  expect(hasRules(parse(''))).toBe(false);
});

test('the note keeps only lines with a rule, and never a name or a phone number', () => {
  const { rawNote } = parse('Dear residents of Green Park\nService lift only\nGuard: 98765 43210\nNo entry after 10 pm, ask Mr Sharma\nFlat 402 register here\nOffice 079-2345678 guard');
  expect(rawNote).toContain('Service lift only'); expect(rawNote).toContain('10 pm');
  expect(rawNote).not.toMatch(/98765|Sharma|402|Dear|2345678/);
});

test('rules from a file are cleaned: unknown values, long notes and phone numbers are dropped', () => {
  expect(cleanRules({ bikeGate: '<b>Gate</b>', liftRule: 'Any Lift', curfewHour: 99, entryCheck: {}, rawNote: 'call 9876543210', extra: 1 })).toEqual({ bikeGate: null, liftRule: 'Any Lift', curfewHour: null, entryCheck: null, rawNote: null });
  for (const x of [null, 'text', {}, { rawNote: 'only a note' }, { curfewHour: '22' }]) expect(cleanRules(x)).toBe(null);
  const all = parse('Bikes in basement B1\nAny lift\nafter 10\nMyGate'); expect(cleanRules(all)).toEqual(all);
  expect(cleanRules({ curfewHour: 0 }).curfewHour).toBe(0);
});

test('a second scan adds to the first one', () => {
  const a = parse('Service lift only'), b = parse('No entry after 11 pm');
  expect(joinRules(a, b)).toMatchObject({ liftRule: 'Service Lift Only', curfewHour: 23 });
  expect(joinRules(null, parse(''))).toBe(null);
});

test('the night rule runs from the curfew hour until 5 am', () => {
  const on = (c) => Array.from({ length: 24 }, (_, h) => h).filter((h) => nightRule({ curfewHour: c }, h));
  expect(on(22)).toEqual([0, 1, 2, 3, 4, 22, 23]); expect(on(23)).toEqual([0, 1, 2, 3, 4, 23]); expect(on(0)).toEqual([0, 1, 2, 3, 4]); expect(on(null)).toEqual([]);
  expect(nightRule(null, 23)).toBe(false);
});
