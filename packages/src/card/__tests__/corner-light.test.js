import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import skia from 'skia-canvas';
import { RushDuelCard, YugiohCard, YugiohSeries2Card } from '../../../index.ts';
import { createCornerLight } from '../corner-light.ts';
import { front, lightLane } from '../rarity-math.ts';
import { collectResources } from '../resources.ts';

const resourcePath = path.resolve('src/assets/yugioh-card');
const create = async (t, Card, data) => {
  const card = new Card({ skia, resourcePath, data: { cornerMark: 'laser2', renderScale: .2, ...data } });
  t.after(() => card.leafer.destroy(true));
  await card.ready;
  return card;
};
const layer = card => card.leafer.children.find(node => node.tag === 'Canvas' && node.zIndex === 121);
const close = (actual, expected) => {
  assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) <= 2), `${actual} vs ${expected}`);
};

test('the corner reflects the card beam through its original artwork and alpha', async t => {
  const card = await create(t, YugiohSeries2Card, { animateLight: true });
  assert.equal(layer(card), undefined, 'the unlit Node export keeps the SVG');
  const { leafer, cardWidth: w, cardHeight: h, cornerMarkNode: node } = card;
  const light = createCornerLight(leafer, w, h, node, 'laser2');
  const { canvas } = light;
  const source = new skia.Canvas(280, 280).getContext('2d');
  source.drawImage(node.image.view, 0, 0, 280, 280);
  const original = source.getImageData(0, 0, 280, 280).data;
  const pixels = () => canvas.context.getImageData(0, 0, 280, 280).data;
  light.paint(0, 0);
  assert.deepEqual(pixels(), original);
  // 四倍采样下的底材、眼纹、字母和星纹。固定原图坐标，只移动整卡光位。
  for (const [x, y, rgb] of [
    [30, 30, [57, 70, 82]],
    [90, 50, [181, 252, 255]],
    [30, 170, [255, 255, 211]],
    [90, 110, [255, 225, 248]],
  ]) {
    const peak = lightLane((1276 + (x + .5) / 4) / w, (1913 + (y + .5) / 4) / h) - front;
    const sample = (delta, strength = 1) => {
      light.paint(peak + delta, strength);
      return canvas.context.getImageData(x, y, 1, 1).data.slice(0, 3);
    };
    const warm = sample(-.042), cool = sample(.042);
    assert.ok(warm[0] > cool[0] + 9 && cool[2] > warm[2] + 9);
    const raw = sample(0, 0);
    close(sample(0, .5), rgb.map((value, i) => (value + raw[i]) / 2));
    close(sample(0), rgb);
    assert.deepEqual(sample(1), sample(0));
  }
  assert.ok(pixels().every((v, i) => i % 4 !== 3 || v === original[i]));
});

test('corner changes replace the sampled asset, retain one layer and restore the SVG when unlit', async t => {
  const card = await create(t, YugiohCard, { rarity: 'n' });
  const assets = () => [...collectResources(card).images.keys()].map(url => path.basename(url)).filter(file => file.startsWith('laser'));
  const node = card.cornerMarkNode;
  const initial = layer(card);
  assert.deepEqual([initial.x, initial.y, initial.width, initial.height], [1276, 1913, 70, 70]);
  card.setData({ rarity: 'r', animateLight: true });
  await card.ready;
  assert.equal(layer(card), initial);
  for (const [kind, stock] of [
    ['laser1', [105, 144, 179]],
    ['laser3', [118, 204, 206]],
    ['laser4', [224, 205, 185]],
  ]) {
    const previous = layer(card);
    card.setData({ cornerMark: kind });
    await card.ready;
    assert.ok(previous.destroyed);
    assert.equal(node.opacity, 0, 'the SVG is not drawn twice');
    assert.deepEqual(assets(), [kind + '.svg']);
    close(layer(card).context.getImageData(130, 130, 1, 1).data.slice(0, 3), stock);
  }
  card.setData({ rarity: '' });
  await card.ready;
  assert.equal(layer(card), undefined);
  assert.equal(node.opacity, 1);
  assert.deepEqual(assets(), ['laser4.svg']);
  card.setData({ rarity: 'n' });
  await card.ready;
  const final = layer(card);
  card.setData({ cornerMark: '' });
  await card.ready;
  assert.ok(final.destroyed);
  assert.deepEqual(assets(), []);
});

test('Rush Duel shares the same static corner lighting, even without an artwork', async t => {
  const card = await create(t, RushDuelCard, { rarity: 'sr' });
  const mark = layer(card);
  assert.ok(mark.zIndex > card.cornerMarkNode.zIndex);
  close(mark.context.getImageData(90, 50, 1, 1).data.slice(0, 3), [115, 147, 188]);
});
