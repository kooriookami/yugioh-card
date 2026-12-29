import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { Leafer, useCanvas } from 'leafer-unified';
import skia from 'skia-canvas';
import { YugiohCard } from '../../../index.ts';
import { createCornerLight } from '../corner-light.ts';

const resourcePath = path.resolve('src/assets/yugioh-card');
useCanvas('skia', skia);

test('two cards sample the same decoded corner once and paint independent frames', async t => {
  const cards = Array.from({ length: 2 }, () => {
    const card = new YugiohCard({ skia, resourcePath, data: { cornerMark: 'laser2', renderScale: .2 } });
    t.after(() => card.leafer.destroy(true));
    return card;
  });
  await Promise.all(cards.map(card => card.ready));
  const image = cards[0].cornerMarkNode.image.view;
  assert.equal(cards[1].cornerMarkNode.image.view, image);
  const draw = t.mock.method(skia.CanvasRenderingContext2D.prototype, 'drawImage');
  const [a, b] = cards.map(card => createCornerLight(card.leafer, card.cardWidth, card.cardHeight, card.cornerMarkNode, 'laser2'));
  assert.equal(draw.mock.calls.filter(call => call.arguments[0] === image).length, 1);
  const pixels = light => light.canvas.context.getImageData(0, 0, 280, 280).data;
  a.paint(0, 1);
  const lit = pixels(a);
  b.paint(.5, 0);
  const raw = pixels(b);
  assert.notDeepEqual(raw, lit);
  assert.deepEqual(pixels(a), lit);
  a.paint(.5, 0);
  assert.deepEqual(pixels(a), raw);
  a.canvas.destroy();
  b.paint(0, 1);
  assert.deepEqual(pixels(b), lit);
});

test('corner sampling respects source identity, size, material and the current placement', t => {
  const leafer = new Leafer({ width: 100, height: 100 });
  t.after(() => leafer.destroy(true));
  const image = new skia.Canvas(6, 6);
  const fill = () => {
    const ctx = image.getContext('2d');
    ctx.fillStyle = '#2050a0';
    ctx.fillRect(0, 0, image.width, image.height);
  };
  const sample = (source, kind, x = 88) => {
    const light = createCornerLight(leafer, 100, 100, { x, y: 88 }, kind, source);
    light.paint(0, 1);
    return light.canvas.context.getImageData(source.width * 4 - 1, source.height * 4 - 1, 1, 1).data;
  };
  fill();
  const original = sample(image, 'laser2');
  assert.notDeepEqual(sample(image, 'laser2', 0), original);
  assert.notDeepEqual(sample(new skia.Canvas(6, 6), 'laser2'), original);
  const plain = sample(image, 'laser4');
  assert.notDeepEqual(plain, original);
  image.width = 10;
  fill();
  assert.equal(sample(image, 'laser4')[3], 255);
});

test('a denied corner read falls back to the SVG and leaves no cached sample', t => {
  const leafer = new Leafer({ width: 100, height: 100 });
  t.after(() => leafer.destroy(true));
  const image = new skia.Canvas(6, 6);
  const create = () => createCornerLight(leafer, 100, 100, { x: 88, y: 88 }, 'laser1', image);
  t.mock.method(skia.CanvasRenderingContext2D.prototype, 'getImageData', () => {
    throw new DOMException('Cross-origin image', 'SecurityError');
  }, { times: 1 });
  assert.equal(create(), undefined);
  assert.equal(leafer.children.length, 0);
  assert.ok(create());
});
