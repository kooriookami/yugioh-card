import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import skia from 'skia-canvas';
import { RushDuelCard, YugiohCard } from '../../../index.ts';
import { setRarity } from '../rarity.ts';
import { makeFilm } from '../rarity-light.ts';
import { collectResources } from '../resources.ts';

const artwork = path.resolve('src/assets/image/blue-eyes.jpg');
const resourcePath = path.resolve('src/assets/yugioh-card');
const create = (t, Card, data) => {
  const card = new Card({ skia, resourcePath, data: { artwork, level: 8, name: '青眼白龙', ...data } });
  t.after(() => card.leafer.destroy(true));
  return card;
};
const plate = card => card.leafer.children.find(node => node.tag === 'Canvas');
const alpha = (card, x, y) => plate(card).context.getImageData(x, y, 1, 1).data[3];
const capture = async card => {
  await card.ready;
  const result = await card.leafer.export('png', { screenshot: true, pixelRatio: 0.25, blob: true });
  assert.ifError(result.error);
  return result.data;
};

test('all card surfaces render distinct Skia exports without overlay assets or implicit foil titles', async t => {
  for (const [Card, modes] of [[YugiohCard, ['ur', 'ser', 'gr', 'gser', 'hr', 'dt', 'pser']], [RushDuelCard, ['rr', 'sr', 'pser']]]) {
    const card = create(t, Card, { nameColor: '#215313' });
    const plain = await capture(card);
    const versions = [plain];
    for (const rarity of modes) {
      card.setData({ rarity });
      const png = await capture(card);
      assert.ok(versions.every(prior => !prior.equals(png)), rarity);
      versions.push(png);
      assert.equal(card.nameNode.color, '#215313');
      assert.equal(card.data.nameFinish, '');
      assert.equal(alpha(card, 0, 0), 0);
      for (const url of collectResources(card).images.keys()) assert.doesNotMatch(url, /\/(rare-|attribute-rare)/);
    }
    const layer = plate(card);
    card.setData({ animateLight: true });
    assert.ok((await capture(card)).equals(versions.at(-1)), 'Node keeps the static exposure');
    card.setData({ nameFinish: 'gold-prism', cardText: '正文' });
    await card.ready;
    assert.equal(plate(card), layer);
    const title = card.nameNode.group.children.find(node => node.tag === 'Canvas');
    assert.ok(title);
    card.setData({ rarity: '' });
    await card.ready;
    assert.ok(layer.destroyed);
    assert.equal(plate(card), undefined);
    assert.ok(!title.destroyed);
    assert.equal(card.data.nameFinish, 'gold-prism');
    card.setData({ nameFinish: '', cardText: '' });
    assert.ok((await capture(card)).equals(plain));
  }
});

test('rarity follows the visible symbols, frame, pendulum opening, and Rush Duel stat strip', async t => {
  const card = create(t, YugiohCard, { rarity: 'ser' });
  await card.ready;
  assert.ok(alpha(card, 660, 712) > 0 && alpha(card, 1201, 288) > 0 && alpha(card, 1225, 153) > 0);
  assert.equal(alpha(card, 22, 815), 0);
  assert.equal(alpha(card, 750, 1770), 0);
  assert.equal(alpha(card, 180, 293), 0);
  card.setData({ rarity: 'hr' });
  const ready = card.ready;
  card.setData({ rarity: 'ser', attribute: '', monsterFrame: 'xyz', rank: 2 });
  assert.equal(card.ready, ready);
  await ready;
  assert.equal(alpha(card, 1225, 153), 0);
  assert.equal(alpha(card, 1201, 288), 0);
  assert.ok(alpha(card, 189, 292) > 0);
  card.setData({ cardLayout: 'pendulum', rarity: 'gr' });
  await card.ready;
  assert.equal(alpha(card, 687, 1580), 0, 'the art rim must not cut through pendulum rules');
  assert.equal(alpha(card, 687, 357), 255);
  card.setData({ rarity: 'pser', roundCorners: false });
  await card.ready;
  assert.ok(alpha(card, 0, 0) > 0 && alpha(card, 34, 840) > 0 && alpha(card, 750, 1770) > 0);
  card.setData({ rarity: 'rr' });
  await card.ready;
  assert.equal(plate(card), undefined);
  const rd = create(t, RushDuelCard, { rarity: 'pser', maximumAtk: 4100 });
  await rd.ready;
  assert.equal(alpha(rd, 418, 1400), 0, 'ATK lettering is kept clear');
  assert.ok(alpha(rd, 188, 1390) > 0, 'level badge overlaps the stats background');
});

test('PSER and GSER share neutral highlights across stars and the attribute without tinting its lettering', async t => {
  const card = create(t, YugiohCard, { attribute: 'light', renderScale: 0.27 });
  for (const rarity of ['pser', 'gser']) {
    card.setData({ rarity });
    await card.ready;
    const surface = setRarity(card);
    const pixels = (x, y, size) => plate(card).context.getImageData(x, y, size, size).data;
    const mean = (x, y, channel) => {
      const data = pixels(x - 32, y - 32, 64);
      let total = 0;
      for (let k = channel; k < data.length; k += 4) total += data[k];
      return total / (64 * 64);
    };
    const still = pixels(1163, 96, 128);
    surface.paint(0.955, 0);
    // 首尾两颗星的高光跨过循环起点，按卡面位置从左往右传播。
    assert.ok(mean(559, 291, 2) > mean(1203, 291, 2) + 40);
    const dim = mean(1227, 160, 1);
    surface.paint(0.2, 0);
    assert.ok(mean(1203, 291, 2) > mean(559, 291, 2) + 40);
    assert.ok(mean(1227, 160, 1) > dim + 10);
    assert.ok(pixels(1227, 150, 1).every(channel => channel >= 250));
    // 比较同一光位下的区域平均色，给两种底膜的色差留出余量。
    const matchesHighlight = (x, y, rgb) => rgb.every((value, channel) => Math.abs(mean(x, y, channel) - value) < 5);
    assert.ok(matchesHighlight(1203, 291, [225, 171, 120]), `${rarity} star`);
    assert.ok(matchesHighlight(1227, 160, [196, 177, 162]), `${rarity} attribute`);
    surface.paint(1, 0);
    assert.deepEqual(pixels(1163, 96, 128), still);
  }
});

test('icon light follows visible rank stars and leaves gaps, Rush Duel labels and numbers on the normal film', async t => {
  const card = create(t, YugiohCard, { rarity: 'gser', attribute: 'light' });
  await card.ready;
  assert.equal(alpha(card, 559, 291), 255);
  assert.equal(alpha(card, 605, 291), 0);
  card.setData({ monsterFrame: 'xyz', rank: 2, attribute: '' });
  await card.ready;
  assert.equal(alpha(card, 191, 291), 255);
  assert.equal(alpha(card, 559, 291), 0);
  assert.equal(alpha(card, 1227, 160), 0);
  card.setData({ rank: 13 });
  await card.ready;
  assert.equal(alpha(card, 145, 291), 255);
  assert.equal(alpha(card, 1249, 291), 255);
  card.setData({ rank: 0 });
  await card.ready;
  assert.equal(alpha(card, 145, 291), 0);

  const rush = create(t, RushDuelCard, { rarity: 'pser', attribute: 'light' });
  await rush.ready;
  assert.equal(alpha(rush, 1209, 150), 255);
  assert.equal(alpha(rush, 142, 1354), 255);
  assert.ok(alpha(rush, 150, 1250) < 255, 'LEVEL');
  assert.ok(alpha(rush, 177, 1353) < 255, 'level number');
});

test('gold follows all four raised corners, the recessed text opening and pendulum dividers', async t => {
  const card = create(t, YugiohCard, { rarity: 'gr' });
  for (const rarity of ['gr', 'gser']) {
    for (const cardLayout of ['monster', 'pendulum']) {
      card.setData({ rarity, cardLayout });
      await card.ready;
      const pendulum = cardLayout === 'pendulum';
      const covered = (x, y) => assert.equal(alpha(card, x, y), 255, `${rarity} ${cardLayout} at ${x},${y}`);
      // 灵摆栏的半透明纸底会透出少量卡图反光，金属框自身始终不透明。
      const clear = (x, y) => assert.ok(alpha(card, x, y) < (pendulum ? 16 : 1), `unexpected trim at ${x},${y}`);
      for (const x of [102, 1290]) {
        covered(x, pendulum ? 1522 : 1526);
        covered(x, 1902);
        clear(x, 1540);
        clear(x, 1887);
      }
      for (const y of [1508, 1515, 1914, 1923]) covered(700, y);
      for (const x of [83, 92, 1301, 1309]) covered(x, 1700);
      for (const y of [1518, 1910, 1926]) clear(700, y);
      clear(77, 1510);
      if (pendulum) {
        for (const x of [200, 1190]) covered(x, 1328);
        for (const x of [102, 1290]) covered(x, 1281);
        clear(149, 1393);
        clear(700, 1420);
      }
    }
  }
});

test('silver and gold prismatic frames keep a textured metal base throughout the light cycle', () => {
  for (const mode of ['pser', 'gser']) {
    const film = makeFilm(mode, 1394, 2031);
    const edge = Array.from({ length: 1200 }, (_, i) => 4 * film.index(94.5 + i, 24.5, true, 0));
    const samples = [];
    for (const t of [0, .25, .5, .75, 1]) {
      film.illuminate(t);
      const frame = edge.map(k => film.table[k]);
      const blue = edge.reduce((sum, k) => sum + film.table[k + 2], 0) / edge.length;
      assert.ok(edge.every(k => film.table[k + 3] === 255));
      assert.ok(mode === 'pser' ? blue > 145 : blue < 130);
      assert.ok(new Set(frame).size > 30);
      samples.push(frame);
    }
    assert.deepEqual(samples[0], samples.at(-1));
    assert.notDeepEqual(samples[0], samples[1]);
  }
});

test('a moving prismatic sheet repeats exactly and keeps its facet positions', () => {
  const film = makeFilm('pser', 1394, 2031);
  const sample = () => Array.from({ length: 32 }, (_, i) => film.index(i * 39, i * 51, false, 0));
  const cells = sample();
  film.illuminate(0);
  const base = film.table.slice();
  film.illuminate(.4);
  assert.ok(film.table.some((v, i) => v !== base[i]));
  assert.deepEqual(sample(), cells);
  film.illuminate(1);
  assert.deepEqual(film.table, base);
});
