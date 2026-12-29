import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareRelief, reliefLightRow, surface } from '../rarity-relief.ts';

// 只需一个底框像素即可取得完整的双层反射表。
function relief(mode) {
  const node = { x: 0, y: 0, width: 1, height: 1 };
  const card = { cardWidth: 1, cardHeight: 1, attributeNode: node, artworkNode: node };
  return prepareRelief(card, mode, undefined, new Uint32Array(1), new Uint8ClampedArray([255]),
    new Uint8ClampedArray([surface.stock]), new Uint8ClampedArray(4));
}

test('covering UTR or CR suppresses only the ambient and white light channels of that card', () => {
  const utr = relief('utr'), cr = relief('cr');
  for (const [bare, layered] of [[utr, cr], [cr, utr]]) {
    for (const phase of [0, .37, -1 / bare.columns]) {
      bare.illuminate(phase);
      const exposed = bare.table.slice();
      const covered = exposed.slice();
      for (let i = reliefLightRow * bare.columns * 4; i < covered.length; i += 4) {
        covered[i + 1] = covered[i + 2] = 0;
      }
      assert.notDeepEqual(covered, exposed);
      layered.illuminate(phase, false);
      assert.deepEqual(layered.table, covered);
      layered.illuminate(phase + .25);
      assert.deepEqual(bare.table, exposed);
      layered.illuminate(phase);
      assert.deepEqual(layered.table, exposed);
    }
  }
});
