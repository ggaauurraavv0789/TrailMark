import { expect, test } from 'vitest';
import { addFeedback, summary, mergeFeedback } from '../src/lib/feedback.js';

const t0 = { id: 't' };
test('feedback counts one per person per day, and leaves out demo GPS', () => {
  let t = addFeedback(t0, { by: 'a', value: 'easy', at: 1000 });
  t = addFeedback(t, { by: 'a', value: 'easy', at: 2000 });                  // same person, same day
  t = addFeedback(t, { by: 'b', value: 'wrong-gate', at: 3000 });
  t = addFeedback(t, { by: 'c', value: 'easy', at: 4000, pretend: true });
  t = addFeedback(t, { by: 'a', value: 'closed', at: 2 * 86400e3 });         // next day
  expect(summary(t)).toEqual({ easy: 1, 'wrong-gate': 1, closed: 1 });
});
test('only the three answers', () => { expect(() => addFeedback(t0, { by: 'a', value: 'flat 4 rude' })).toThrow(); });
test('feedback from two phones joins without doubles', () => {
  const a = addFeedback(t0, { by: 'a', value: 'easy' }).feedback;
  expect(mergeFeedback(a, [...a, { id: 'x', by: 'b', value: 'easy', at: 1 }]).length).toBe(2);
});
