import assert from 'node:assert/strict';
import test from 'node:test';
import { artworkSubject } from '../rarity-subject.ts';

test('flat artwork separates an off-centre subject and its cutout inside a strided crop', () => {
  const stride = 183, x = 9, y = 27, width = 166, height = 93;
  const pixels = new Uint8ClampedArray(4 * stride * (height + y + 1)).fill(255);
  const at = (i, j) => 4 * ((y + j) * stride + x + i);
  for (let j = 20; j < 78; j++) {
    for (let i = 16; i < 68; i++) pixels.set([2, 4, 8, 255], at(i, j));
  }
  pixels[at(38, 35) + 3] = 0;
  const mask = artworkSubject(pixels, stride, x, y, width, height);
  assert.equal(mask.length, width * height);
  assert.equal(mask[35 * width + 37], 255);
  assert.equal(mask[35 * width + 38], 0);
  assert.equal(mask[46 * width + 83], 0);
  assert.equal(mask[mask.length - 1], 0);
});

test('contrasting linework protects similarly coloured details without picking a fixed hue', () => {
  const width = 160, height = 128;
  const pixels = new Uint8ClampedArray(4 * width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const inBand = i > 92 && i < 148;
      const value = inBand ? (j % 6 < 2 ? 18 : 244) : 130;
      pixels.set([value, value, value, 255], (j * width + i) * 4);
    }
  }
  const mask = artworkSubject(pixels, width, 0, 0, width, height);
  assert.ok(mask[64 * width + 112] > 200);
  assert.ok(mask[64 * width + 24] < 50);
  pixels.fill(255);
  assert.ok(artworkSubject(pixels, width, 0, 0, width, height).every(value => value === 0));
});
