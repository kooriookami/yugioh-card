import test from 'node:test';
import assert from 'node:assert/strict';
import { pt, textLinePt } from '../style-types.ts';

test('print points resolve to unscaled 600 ppi coordinates, including fractional pixels', () => {
  assert.equal(pt(72), 600);
  assert.equal(pt(13), 13 * 600 / 72);
  assert.equal(pt(9.12), 76);
  assert.equal(pt(1.488), 12.4);
  assert.equal(pt(5.2), 130 / 3);
});

test('point sizes and baseline pitches preserve exact line-height multipliers', () => {
  assert.deepEqual(textLinePt(4.32, 5.1408), { fontSize: 36, lineHeight: 1.19 });
  assert.deepEqual(textLinePt(5.04, 5.04), { fontSize: 42, lineHeight: 1 });
  assert.deepEqual(textLinePt(4.5, 5.295), { fontSize: 37.5, lineHeight: 44.125 / 37.5 });
});
