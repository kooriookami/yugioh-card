import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import skia from 'skia-canvas';
import { resolveParallel, RushDuelCard, YugiohCard, YugiohSeries2Card } from '../../../index.ts';
import { createPaperLight } from '../paper-light.ts';
import { createStampLight } from '../stamp-light.ts';
import { setRarity } from '../rarity.ts';
import { makeFilm, ocgRarities, parallelFilms, prepareFilmMap, rushRarities } from '../rarity-light.ts';
import { forEachMark } from '../rarity-marks.ts';
import {
  ambientLight, diffractionOrder, diffractionPitch, diffractionWhite, front, lightAxis, lightLane, paperWhite, phaseIndex,
  patternScale, spectralWidth, textureFill, textureLight, whiteBand,
} from '../rarity-math.ts';
import { materialFor, polishedFrame } from '../rarity-metal.ts';
import { millenniumTable } from '../rarity-millennium.ts';
import { makeRainbowBase, rainbowIndex, rainbowSize } from '../rarity-rainbow.ts';
import { shardPattern } from '../rarity-shards.ts';
import { collectResources } from '../resources.ts';
import { hasSmoothPeak, samplePaper } from './paper-sample.js';

const artwork = path.resolve('src/assets/image/blue-eyes.jpg');
const resourcePath = path.resolve('src/assets/yugioh-card');
const create = (t, Card, data) => {
  const card = new Card({ skia, resourcePath, data: { artwork, level: 8, name: '青眼白龙', ...data } });
  t.after(() => card.leafer.destroy(true));
  return card;
};
const sheetAt = (card, zIndex) => card.leafer.children.find(node => node.tag === 'Canvas' && node.zIndex === zIndex);
const plate = card => sheetAt(card, 25) ?? sheetAt(card, 35);
const alpha = (card, x, y) => plate(card).context.getImageData(x, y, 1, 1).data[3];
const over = (rgba, channel, stock) => stock + (rgba[channel] - stock) * rgba[3] / 255;
const whitePeak = .20;
const checkPaperLight = (paper, x, y, label) => {
  const { canvas } = paper;
  const peak = lightLane((x + .5) / canvas.width, (y + .5) / canvas.height) - front;
  // 同一块纸面的峰顶、两侧和远处的漫反射都应平滑过渡。
  for (const offset of [0, -.0782, .0782, -.22, .22, .5]) {
    paper.paint((1 + peak - offset) % 1, 1);
    const sample = samplePaper(canvas, x, y);
    const at = `${label} paper at ${offset}: ${JSON.stringify(sample)}`;
    assert.ok(Math.abs(sample.mean - 255 * paperWhite(offset)) <= 1, at);
    assert.ok(sample.step <= 1, at);
    if (!offset) assert.ok(hasSmoothPeak(sample), at);
    if (offset === .5) assert.equal(sample.peak, 0, at);
  }
  return peak;
};
const goldAt = (card, x, y, width, height) => {
  const data = plate(card).context.getImageData(x, y, width, height).data;
  let warmth = 0;
  for (let i = 0; i < data.length; i += 4) warmth += data[i] - data[i + 2];
  return warmth / (width * height) > 65;
};
// 只选实际合成画布上原本全黑的笔画，避开随底色改变的抗锯齿边缘。
const black = (rgba, i) => !rgba[i] && !rgba[i + 1] && !rgba[i + 2] && rgba[i + 3] === 255;
const blackStrokes = rgba => {
  const offsets = [];
  for (let i = 0; i < rgba.length; i += 4) if (black(rgba, i)) offsets.push(i);
  return offsets;
};
const capture = async card => {
  await card.ready;
  const result = await card.leafer.export('png', { screenshot: true, pixelRatio: 0.25, blob: true });
  assert.ifError(result.error);
  return result.data;
};

test('distinct surface materials render different Skia exports without legacy overlays or implicit foil titles', async t => {
  const ocg = [
    ...parallelFilms.map(parallel => ({ parallel })),
    ...['ur', 'utr', 'cr', 'ser', 'esr', 'gr', 'gser', 'hr', 'pser'].map(rarity => ({ rarity, parallel: '' })),
  ];
  const rush = ['rr', 'sr', 'pser'].map(rarity => ({ rarity }));
  for (const [Card, modes] of [[YugiohCard, ocg], [RushDuelCard, rush]]) {
    const card = create(t, Card, { nameColor: '#215313' });
    const plain = await capture(card);
    const versions = [plain];
    for (const mode of modes) {
      card.setData(mode);
      const png = await capture(card);
      assert.ok(versions.every(prior => !prior.equals(png)), mode.parallel || mode.rarity);
      versions.push(png);
      assert.equal(card.nameNode.color, '#215313');
      assert.equal(card.data.nameFinish, '');
      assert.equal(alpha(card, 0, 0), 0);
      if (mode.rarity) {
        const stock = sheetAt(card, 35);
        assert.equal(samplePaper(stock, 573, 700).peak, 0, mode.rarity);
        if (mode.rarity !== 'pser' || Card === YugiohCard) {
          assert.ok(hasSmoothPeak(samplePaper(stock, 167, 1670)), mode.rarity);
        }
      }
      const assets = [...collectResources(card).images.keys()];
      for (const url of assets) assert.doesNotMatch(url, /\/(rare-|attribute-rare)/);
      assert.equal(assets.some(url => path.basename(url) === 'parallel-millennium.svg'), mode.parallel === 'millennium');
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

test('relief, smooth and cross light tables wrap at the nearest step across the cycle boundary', () => {
  for (const count of [2048, 4096, 8192]) {
    assert.equal(phaseIndex(-.51 / count, count), count - 1);
    assert.equal(phaseIndex(-.5 / count, count), 0);
    assert.equal(phaseIndex(1 - .5 / count, count), 0);
    assert.equal(phaseIndex(1 + .5 / count, count), 1);
  }
});

test('one broad light illuminates paper and textures with a faint ambient reflection only on film', () => {
  assert.equal(whiteBand(0), 1);
  assert.ok(Math.abs(whiteBand(.0782) - .5) < .001);
  assert.equal(whiteBand(.2), 0);
  assert.equal(ambientLight(0), 0);
  assert.ok(Math.abs(ambientLight(.5) - .08) < .001);
  assert.equal(textureFill(0), 0);
  assert.equal(textureFill(.5), 0);
  assert.equal(paperWhite(0), .135);
  assert.equal(paperWhite(.5), 0);
  assert.ok(Math.abs(paperWhite(.0782) - .077) < .001);
  assert.ok(Math.abs(paperWhite(.22) - .01274) < .0001);
  assert.ok(textureLight(.2) > .08, 'the texture still responds beyond the direct beam');
  let fillPeak = 0;
  for (let i = 1; i <= 256; i++) {
    const d = i / 512;
    assert.ok(whiteBand(d) <= whiteBand((i - 1) / 512) + .0001, 'no secondary peaks');
    assert.equal(whiteBand(d), whiteBand(-d));
    assert.equal(paperWhite(d), paperWhite(-d));
    assert.equal(paperWhite(d), .135 * whiteBand(d) + .125 * textureFill(d));
    fillPeak = Math.max(fillPeak, textureFill(d));
  }
  assert.ok(Math.abs(fillPeak - .12) < .001);
});

test('exposed film and the clear Millennium coating share a 20% white peak', () => {
  for (const power of [3.5, 4, 5]) {
    assert.equal(diffractionWhite(0, whiteBand(0), power), whitePeak);
    for (const offset of [.04, .08, .2]) {
      const left = diffractionWhite(-offset, whiteBand(-offset), power);
      assert.ok(left > 0 && left < whitePeak);
      assert.equal(diffractionWhite(offset, whiteBand(offset), power), left);
    }
  }
  // 千年膜第二行的红通道存透明膜白光，取样时尚未乘以微粒覆盖率。
  const film = millenniumTable();
  film.illuminate(0);
  assert.equal(film.table[4 * film.columns], 255 * whitePeak);
});

test('paper has a smooth broad reflection below foil names on all fronts', async t => {
  for (const Card of [YugiohCard, YugiohSeries2Card, RushDuelCard]) {
    const link = Card === YugiohCard ? { monsterFrame: 'link', linkArrows: [1, 8] } : {};
    const card = create(t, Card, { ...link, animateLight: true, nameFinish: 'silver' });
    await card.ready;
    assert.equal(plate(card), undefined, 'Node keeps the plain surface static');
    const { cardWidth: w, cardHeight: h } = card;
    const paper = createPaperLight(card.leafer, w, h, true);
    assert.ok(card.nameNode.zIndex > paper.canvas.zIndex && card.cornerMarkNode.zIndex > paper.canvas.zIndex);
    if (Card === YugiohCard) assert.ok(card.linkArrowsNode.zIndex < paper.canvas.zIndex);
    card.setData({ nameFinish: '' });
    await card.ready;
    assert.ok(card.nameNode.zIndex < paper.canvas.zIndex && card.cardTextNode.zIndex < paper.canvas.zIndex);
    const peak = checkPaperLight(paper, 697, 1015, Card.name);
    const sample = (progress, strength = 1) => {
      paper.paint(progress, strength);
      return paper.canvas.context.getImageData(677, 995, 40, 40).data;
    };
    const white = sample(peak);
    const half = sample(peak, .5);
    assert.ok(white.every((v, i) => i % 4 === 3 ? Math.abs(half[i] - v * .5) <= 1 : v === 255));
    // 光柱扫离后，整块纸面沿同一方向逐渐变暗。
    const shoulder = sample(peak + .0782);
    const next = sample(peak + .0882);
    assert.ok(next.every((v, i) => i % 4 !== 3 || (v < shoulder[i] && shoulder[i] - v <= 4)));
    assert.ok(sample(peak, 0).every(v => !v));
    assert.deepEqual(sample(0), sample(1));
    assert.deepEqual(sample(peak), white);
    paper.paint(1 + lightLane(28.5 / w, 28.5 / h) - front, 1);
    assert.equal(alpha(card, 0, 0), 0);
    assert.ok(hasSmoothPeak(samplePaper(paper.canvas, 28, 28)));
  }
});

test('N and R share the same static paper without choosing a name finish or adding a film', async t => {
  const card = create(t, YugiohCard, { nameTextAlign: 'right' });
  const original = await capture(card);
  assert.equal(card.data.rarity, '');
  assert.equal(plate(card), undefined);
  card.setData({ rarity: 'n' });
  const normal = await capture(card);
  assert.ok(!normal.equals(original));
  assert.equal(setRarity(card), undefined);
  assert.equal(card.data.nameFinish, '');
  // 同一道正面光穿过卡顶、插画和正文，三处都应平滑无颗粒。
  for (const [x, y] of [[856, 26], [573, 700], [167, 1670]]) assert.ok(hasSmoothPeak(samplePaper(plate(card), x, y)));
  assert.equal(alpha(card, 0, 0), 0);
  card.setData({ rarity: 'r' });
  assert.ok((await capture(card)).equals(normal));
  assert.equal(setRarity(card), undefined);
  assert.equal(card.data.nameFinish, '');

  card.setData({ nameFinish: 'silver' });
  const silver = await capture(card);
  const title = card.nameNode.group.children.find(node => node.tag === 'Canvas');
  const ink = () => title.context.getImageData(0, 0, title.context.canvas.width, title.context.canvas.height).data;
  const lit = ink();
  assert.ok(!normal.equals(silver));
  card.setData({ rarity: 'n', animateLight: true });
  assert.ok((await capture(card)).equals(silver));
  card.setData({ rarity: '' });
  await card.ready;
  assert.equal(plate(card), undefined);
  assert.equal(card.data.nameFinish, 'silver');
  const base = ink();
  assert.ok(lit.some((v, i) => i % 4 !== 3 && v > base[i] + 10), 'front light also brightens the silver glyphs');
  card.setData({ nameFinish: '' });
  assert.ok((await capture(card)).equals(original));
  card.setData({ rarity: 'invalid' });
  assert.ok((await capture(card)).equals(original));
});

test('local finishes keep the same broad paper light on uncoated pixels', async t => {
  const card = create(t, YugiohCard, { attribute: 'light' });
  for (const rarity of ['sr', 'gr', 'pser', 'esr', 'utr', 'cr']) {
    card.setData({ rarity });
    await card.ready;
    const stock = sheetAt(card, 35);
    assert.ok(hasSmoothPeak(samplePaper(stock, 167, 1670)), rarity);
    assert.equal(samplePaper(stock, 573, 700).peak, 0, rarity);
    const surface = setRarity(card);
    const paper = createPaperLight(card.leafer, card.cardWidth, card.cardHeight, true, surface.coverage);
    const at = (x, y) => paper.canvas.context.getImageData(x, y, 1, 1).data[3];
    checkPaperLight(paper, 740, 1790, rarity);
    for (const progress of [.02, .1]) {
      paper.paint(progress, 1);
      assert.ok(at(740, 1790) > 0, rarity);
      for (const [x, y] of [[640, 690], [559, 291], [1192, 168]]) assert.equal(at(x, y), 0, rarity);
      assert.equal(at(445, 128) > 0, rarity === 'sr' || rarity === 'gr', rarity);
      assert.equal(at(24, 1260) > 0, rarity === 'sr', rarity);
    }
    paper.canvas.destroy();
  }
});

test('switching OCG stamps only requests the selected asset and keeps the other finishes', async t => {
  const card = create(t, YugiohCard, { rarity: 'pser', nameFinish: 'red-prism', cardText: '钢印上方的正文' });
  const stamps = () => [...collectResources(card).images.keys()].map(url => path.basename(url)).filter(file => file.startsWith('stamp-'));
  const plain = await capture(card);
  assert.equal(card.data.stamp, '');
  assert.deepEqual(stamps(), []);
  const film = plate(card);
  card.setData({ stamp: '20th' });
  const twenty = await capture(card);
  const node = card.stampNode;
  assert.deepEqual(stamps(), ['stamp-20th.svg']);
  assert.ok(node.ready && !plain.equals(twenty));
  card.setData({ stamp: '25th' });
  const quarter = await capture(card);
  assert.deepEqual(stamps(), ['stamp-25th.svg']);
  assert.equal(card.stampNode, node);
  assert.ok(node.ready && !plain.equals(quarter) && !twenty.equals(quarter));
  card.setData({ stamp: '10000' });
  const stamped = await capture(card);
  assert.deepEqual(stamps(), ['stamp-10000.svg']);
  assert.equal(card.stampNode, node);
  assert.ok(node.ready && [plain, twenty, quarter].every(previous => !previous.equals(stamped)));
  assert.ok(node.zIndex < card.cardTextNode.zIndex && node.zIndex < card.battleStatsNode.zIndex);
  const highlight = sheetAt(card, 27);
  assert.ok(highlight.context.getImageData(85, 151, 1, 1).data[3] > 0);
  assert.equal(sheetAt(card, 35).context.getImageData(280, 1716, 1, 1).data[3], 0);
  assert.equal(plate(card), film);
  assert.equal(card.data.nameFinish, 'red-prism');
  card.setData({ animateLight: true });
  assert.ok((await capture(card)).equals(stamped), 'Node keeps the static stamp highlight when playback is enabled');
  card.setData({ rarity: '', parallel: 'cross' });
  await card.ready;
  assert.ok(highlight.destroyed);
  assert.equal(card.stampNode, node);
  assert.ok(node.zIndex < plate(card).zIndex);
  card.setData({ stamp: '20th', parallel: '', rarity: 'pser' });
  assert.ok((await capture(card)).equals(twenty));
  card.setData({ stamp: '' });
  assert.ok((await capture(card)).equals(plain));
  assert.ok(node.destroyed);
  assert.deepEqual(stamps(), []);
  for (const stamp of ['invalid', 'constructor', ['20th'], 10000]) {
    card.setData({ stamp });
    await card.ready;
    assert.deepEqual(stamps(), []);
  }
});

const stampSamples = [
  { stamp: '20th', bounds: [472, 1532, 445, 358], solid: [280, 250], cutout: [160, 210] },
  { stamp: '25th', bounds: [532, 1523, 372, 385], solid: [265, 290], cutout: [100, 190] },
  { stamp: '10000', bounds: [195, 1565, 1011, 302], solid: [310, 151], cutout: [246, 151] },
];

test('OCG stamps multiply the same neutral ink into the stock and leave cutouts clear', async t => {
  const card = create(t, YugiohCard, { cardLayout: 'spell', cardText: '' });
  await card.ready;
  const pixel = (x, y) => [...card.leafer.canvas.context.getImageData(x, y, 1, 1).data];
  for (const { stamp, bounds, cutout } of stampSamples) {
    const [x, y] = bounds;
    const body = () => pixel(x + 100, y + 100);
    const digit = () => pixel(x + cutout[0], y + cutout[1]);
    const paper = body(), gap = digit();
    card.setData({ stamp });
    await card.ready;
    const node = card.stampNode;
    assert.deepEqual([node.x, node.y, node.width, node.height], bounds);
    const actual = body();
    for (const [i, ink] of [0xea, 0xe8, 0xe6].entries()) {
      assert.ok(Math.abs(actual[i] - paper[i] * (.3 + .7 * ink / 255)) < 2, stamp);
    }
    assert.deepEqual(digit(), gap);
    card.setData({ stamp: '' });
    await card.ready;
  }
});

test('10000 has a 74 px stem and four evenly spaced zeros with centered openings', async t => {
  const card = create(t, YugiohCard, { cardLayout: 'spell', cardText: '' });
  await card.ready;
  const scan = () => card.leafer.canvas.context.getImageData(0, 1716, card.cardWidth, 1).data;
  const paper = scan();
  card.setData({ stamp: '10000' });
  await card.ready;
  const ink = scan();
  const edges = [];
  let solid = false;
  for (let x = 0; x < card.cardWidth; x++) {
    const darker = paper[4 * x] - ink[4 * x] > 6;
    if (darker !== solid) edges.push(x);
    solid = darker;
  }
  const expected = [246, 320];
  for (const x of [340, 561, 782, 1003]) expected.push(x, x + 74, x + 74 + 54, x + 202);
  assert.deepEqual(edges, expected);
});

for (const { stamp, solid, cutout } of stampSamples) {
  test(`${stamp} uses the card light axis and its own alpha, leaving cutouts to the paper`, async t => {
    const card = create(t, YugiohCard, { stamp });
    await card.ready;
    const { leafer, cardWidth: w, cardHeight: h, stampNode: node } = card;
    const light = createStampLight(leafer, w, h, node, card.cardFrameNode);
    const paper = createPaperLight(leafer, w, h, true, undefined, light);
    assert.ok(light.canvas.zIndex > node.zIndex && light.canvas.zIndex < card.cardTextNode.zIndex);
    const at = (x, y) => [...light.canvas.context.getImageData(x, y, 1, 1).data];
    const paperAt = (x, y) => paper.canvas.context.getImageData(node.x + x, node.y + y, 1, 1).data[3];
    for (const [x, y] of [[100, 100], solid]) {
      const peak = lightLane((node.x + x + .5) / w, (node.y + y + .5) / h) - front;
      light.paint(peak, 1);
      paper.paint(peak, 1);
      const ink = leafer.canvas.context.getImageData(node.x + x, node.y + y, 1, 1).data;
      const sample = () => {
        const reflection = at(x, y);
        return [0, 1, 2].map(c => over(reflection, c, ink[c]));
      };
      // 预览中的银灰底与反射按能量合成。反算后的图层 Alpha 同时承载白光和彩光。
      const center = sample();
      for (const [c, energy] of [.68, .72, .76].entries()) {
        const white = ink[c] + (255 - ink[c]) * .1785;
        const ray = .70 * .85 * energy * (255 - .18 * ink[c]);
        assert.ok(Math.abs(center[c] - Math.min(255, Math.hypot(white, ray))) < 3);
      }
      assert.equal(paperAt(x, y), 0);
      for (const [cx, cy] of [cutout, [0, 0]]) {
        assert.equal(at(cx, cy)[3], 0);
        assert.ok(paperAt(cx, cy) > 0);
      }
      light.paint(peak - .04, 1);
      const warm = sample();
      light.paint(peak + .04, 1);
      const cool = sample();
      assert.ok(warm[0] > cool[0] + 5 && cool[2] > warm[2] + 5);
      assert.ok(center.every((v, c) => v >= Math.max(warm[c], cool[c]) - 1));
      light.paint(peak + .5, 1);
      assert.equal(at(x, y)[3], 0);
      light.paint(peak, .5);
      assert.ok(sample().every((v, c) => Math.abs(v - (ink[c] + center[c]) / 2) < 2));
      light.paint(peak + 1, 1);
      assert.deepEqual(sample(), center);
    }
  });
}

test('changing effect paper refreshes stamp colour without switching the stamp', async t => {
  const card = create(t, YugiohCard, { rarity: 'n', stamp: '10000' });
  await card.ready;
  const stamp = card.stampNode;
  let previous = sheetAt(card, 27);
  card.setData({ name: '同一钢印' });
  await card.ready;
  assert.equal(sheetAt(card, 27), previous);
  for (const layout of [{ monsterFrame: 'xyz' }, { cardLayout: 'pendulum' }]) {
    card.setData(layout);
    await card.ready;
    const current = sheetAt(card, 27);
    assert.ok(previous.destroyed && current && card.stampNode === stamp);
    const pixel = () => [...card.leafer.canvas.context.getImageData(280, 1716, 1, 1).data];
    const lit = pixel();
    card.setData({ rarity: '' });
    await card.ready;
    const ink = pixel();
    assert.ok(lit[0] > ink[0] && lit[2] > ink[2]);
    card.setData({ rarity: 'n' });
    await card.ready;
    assert.deepEqual(pixel(), lit);
    previous = sheetAt(card, 27);
  }
});

test('OCG SR and UR share the same foil and light cycle without choosing a name finish', async t => {
  const sr = create(t, YugiohCard, { rarity: 'sr', attribute: 'light' });
  const ur = create(t, YugiohCard, { rarity: 'ur', attribute: 'light' });
  const plain = await capture(sr);
  assert.ok(plain.equals(await capture(ur)));
  assert.equal(sr.data.rarity, 'sr');
  assert.equal(sr.data.nameFinish, '');
  const sheet = plate(sr);
  assert.ok(sheet && alpha(sr, 660, 712) > 0);
  assert.equal(alpha(sr, 22, 815), 0);
  assert.equal(alpha(sr, 750, 1770), 0);
  for (const progress of [.16, .54, 0]) {
    for (const card of [sr, ur]) setRarity(card).paint(progress, 0);
    for (const [x, y] of [[640, 692], [1183, 271], [1207, 140]]) {
      const sample = card => plate(card).context.getImageData(x, y, 40, 40).data;
      assert.deepEqual(sample(sr), sample(ur));
    }
  }
  sr.setData({ rarity: 'ur', nameFinish: 'gold' });
  const gold = await capture(sr);
  assert.ok(!gold.equals(plain));
  sr.setData({ rarity: 'sr' });
  assert.ok(gold.equals(await capture(sr)));
  assert.equal(sr.data.rarity, 'sr');
  assert.equal(sr.data.nameFinish, 'gold');
  assert.equal(plate(sr), sheet);
});

test('smooth rainbow foil keeps the artwork clear and reverses the colour order across the beam', async t => {
  // 对照通透版预览。暖色块在卡图上完全透光，便于读出同一位置的最终颜色。
  const source = new skia.Canvas(8, 8);
  const context = source.getContext('2d');
  context.fillStyle = '#603a18';
  context.fillRect(0, 0, 8, 8);
  const card = create(t, YugiohCard, { rarity: 'sr', artwork: await source.toDataURL() });
  await card.ready;
  const film = setRarity(card);
  const x = 698, y = 1014;
  const peak = lightLane(x / card.cardWidth, y / card.cardHeight) - front;
  const sample = offset => {
    film.paint((1 + peak + offset) % 1, 0);
    const rgba = plate(card).context.getImageData(x, y, 1, 1).data;
    return [96, 58, 24].map((v, c) => Math.round(over(rgba, c, v)));
  };
  for (const [offset, expected] of [
    [-.10, [135, 72, 46]], [-.07, [112, 157, 55]], [-.04, [114, 112, 133]],
    [0, [136, 99, 70]],
    [.04, [123, 85, 169]], [.07, [120, 181, 122]], [.10, [172, 77, 59]],
  ]) {
    const actual = sample(offset);
    assert.ok(actual.every((v, c) => Math.abs(v - expected[c]) <= 3), `offset ${offset}: ${actual}`);
  }
  assert.ok(sample(.5).every((v, c) => Math.abs(v - [96, 58, 24][c]) <= 3), 'the unlit artwork stays close to the ink');
});

test('UTR and CR reverse the texture contrast of the rim and stock and repeat at the same light position', async t => {
  const card = create(t, YugiohCard, { attribute: 'light' });
  // 比较等宽的外沿和底框区域内相邻像素的色差，避开图框和投影。
  const contrast = pixels => {
    let total = 0;
    for (let i = 4; i < pixels.length; i++) {
      if (i % (32 * 4) >= 4) total += Math.abs(pixels[i] - pixels[i - 4]);
    }
    return total;
  };
  for (const rarity of ['utr', 'cr']) {
    card.setData({ rarity });
    await card.ready;
    const light = setRarity(card);
    const sample = (x, y, w, h) => plate(card).context.getImageData(x, y, w, h).data;
    const frame = () => ({
      rim: sample(7, 630, 32, 240), stock: sample(88, 650, 32, 240),
      star: sample(540, 270, 40, 40), attribute: sample(1200, 128, 42, 44),
      art: sample(180, 400, 132, 126), trim: sample(660, 1510, 42, 6),
    });
    const still = frame();
    const rough = rarity === 'utr' ? still.stock : still.rim;
    const smooth = rarity === 'utr' ? still.rim : still.stock;
    assert.ok(contrast(rough) > 2 * contrast(smooth), rarity);
    light.paint(.53, 0);
    const later = frame();
    for (const key of Object.keys(still)) assert.notDeepEqual(later[key], still[key], `${rarity} ${key}`);
    assert.equal(alpha(card, 700, 1740), 0);
    assert.equal(alpha(card, 1100, 1870), 0);
    light.paint(1, 0);
    assert.deepEqual(frame(), still, rarity);
  }
});

test('ESR reflects in rising diagonal stripes on blank stock and repeats after one cycle', async t => {
  const card = create(t, YugiohCard, { rarity: 'esr', artwork: '' });
  await card.ready;
  const film = setRarity(card);
  const width = 512, height = 240;
  const patch = () => Buffer.from(plate(card).context.getImageData(300, 650, width, height).data);
  const still = patch();
  // 同样向右移四个设计像素，沿斜纹向上取样时的反光差应小于向下跨纹取样。
  let along = 0, across = 0;
  for (let y = 4; y < height - 4; y++) {
    for (let x = 0; x < width - 4; x++) {
      const i = (y * width + x) * 4 + 3;
      along += Math.abs(still[i] - still[i + 16 - 16 * width]);
      across += Math.abs(still[i] - still[i + 16 + 16 * width]);
    }
  }
  assert.ok(across > 1.4 * along);
  // 初始光位下沿亮纹中心取样，再平移半个纹距检查槽间的独立闪点。
  const diagonal = x => Array.from({ length: height }, (_, y) => still[(y * width + x - y) * 4 + 3]);
  const core = diagonal(457), gap = diagonal(467);
  const threshold = Math.max(...core) / 2;
  assert.ok(core.every(a => a > threshold), 'bright stripe stays continuous');
  const glints = gap.filter(a => a > threshold).length;
  assert.ok(glints > 0 && glints < height / 4, 'only scattered glints between stripes');
  film.paint(.4, 0);
  assert.ok(!patch().equals(still));
  film.paint(1, 0);
  assert.ok(patch().equals(still));
});

test('ESR refreshes the reflected colour but keeps continuous coverage and the same grooves on artwork changes', async t => {
  const card = create(t, YugiohCard, { rarity: 'esr' });
  await card.ready;
  const { x, y, width, height } = card.artworkNode;
  const layer = plate(card);
  const mask = setRarity(card).coverage;
  const original = mask.slice();
  for (let row = y; row < y + height; row++) {
    const start = row * card.cardWidth + x;
    assert.ok(mask.subarray(start, start + width).every(weight => weight > 0));
  }
  const artworkFilm = () => Buffer.from(plate(card).context.getImageData(x, y, width, height).data);
  const printed = artworkFilm();
  let blank;
  for (const artwork of [await new skia.Canvas(8, 8).toDataURL(), '']) {
    card.setData({ artwork });
    await card.ready;
    assert.equal(plate(card), layer);
    assert.equal(setRarity(card).coverage, mask);
    assert.deepEqual(mask, original);
    const reflected = artworkFilm();
    assert.ok(!reflected.equals(printed));
    if (blank) assert.ok(reflected.equals(blank));
    blank = reflected;
  }
  card.setData({ artwork });
  await card.ready;
  assert.ok(artworkFilm().equals(printed));
  // 重建后的膜层应与换图时复用的斜纹及原色完全一致。
  card.setData({ rarity: '' });
  await card.ready;
  card.setData({ rarity: 'esr' });
  await card.ready;
  assert.ok(artworkFilm().equals(printed));
});

test('ESR keeps the silver rim but leaves the effect box, stats and Pendulum scales clear', async t => {
  const card = create(t, YugiohCard, { nameFinish: 'silver-prism', cardText: '正文', atk: 3000, def: 2500 });
  await card.ready;
  const title = () => card.nameNode.group.children.find(node => node.tag === 'Canvas');
  const silver = title();
  const ink = (context = card.leafer.canvas.context) => context.getImageData(110, 1528, 1170, 380).data;
  const strokes = blackStrokes(ink());
  assert.ok(silver && strokes.length > 1000);
  card.setData({ rarity: 'esr' });
  await card.ready;
  assert.equal(title(), silver);
  // 黑色笔画上只有纸面白光，各色道应相等，画布合成与纸面透明度允许一级舍入误差。
  const printed = ink(), paper = ink(sheetAt(card, 35).context);
  const peak = strokes.reduce((value, i) => Math.max(value, paper[i + 3]), 0);
  assert.ok(Math.abs(peak - 255 * .135) <= 1);
  assert.ok(strokes.every(i => printed[i + 3] === 255 && Math.abs(printed[i] - paper[i + 3]) <= 1
    && printed[i + 1] === printed[i] && printed[i + 2] === printed[i]));
  for (const y of [12, 357]) {
    assert.ok(!goldAt(card, 210, y, 940, 8));
    assert.ok(alpha(card, 700, y) >= 200);
  }
  const clear = (x, y, width, height) => {
    const data = plate(card).context.getImageData(x, y, width, height).data;
    assert.ok(!data.some((v, i) => i % 4 === 3 && v), `unexpected film at ${x},${y}`);
  };
  clear(110, 1507, 1170, 419);
  for (const x of [86, 1305]) clear(x, 1512, 5, 410);
  // 斜槽间的透明间隙可以没有反光，覆膜几何仍应延伸到效果框的上下沿。
  const coated = (x, y) => setRarity(card).coverage[y * card.cardWidth + x] > 0;
  assert.ok(coated(700, 1495) && coated(700, 1940));
  card.setData({ cardLayout: 'pendulum', pendulumScale: 8, pendulumEffect: '灵摆效果' });
  await card.ready;
  clear(110, 1528, 1170, 372);
  clear(215, 1278, 970, 225);
  for (const x of [116, 1218]) clear(x, 1400, 60, 80);
  assert.ok(coated(150, 1350) && coated(1244, 1350));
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
  assert.ok(alpha(card, 0, 0) > 0 && alpha(card, 34, 840) > 0);
  assert.equal(alpha(card, 750, 1770), 0);
  assert.equal(alpha(card, 750, 1420), 0);
  assert.equal(alpha(card, 145, 1440), 0);
  card.setData({ rarity: 'rr' });
  await card.ready;
  assert.equal(plate(card), undefined);
  const rd = create(t, RushDuelCard, { rarity: 'pser', maximumAtk: 4100 });
  await rd.ready;
  assert.equal(alpha(rd, 418, 1400), 0, 'ATK lettering is kept clear');
  assert.ok(alpha(rd, 188, 1390) > 0, 'level badge overlaps the stats background');
  for (const rarity of ['n', 'r', 'utr', 'cr', 'esr']) {
    rd.setData({ rarity });
    await rd.ready;
    assert.equal(plate(rd), undefined, rarity);
  }
});

test('Rush Duel foil respects the notched frame, transparency and removable plates', async t => {
  const source = new skia.Canvas(30, 30);
  const ctx = source.getContext('2d');
  ctx.fillStyle = '#a918c0';
  ctx.fillRect(0, 0, 30, 30);
  const solid = await source.toDataURL();
  ctx.clearRect(10, 0, 20, 30);
  ctx.globalAlpha = 0.5;
  ctx.fillRect(10, 0, 10, 30);
  const cutout = await source.toDataURL();
  const card = create(t, RushDuelCard, { rarity: 'sr', attribute: '', artwork: solid });
  const expose = async patch => {
    card.setData(patch);
    await card.ready;
    setRarity(card).paint(.4, 0);
  };
  for (const rarity of ['sr', 'rr']) {
    await expose({ rarity, artwork: solid, showLegendMark: false, maximumAtk: 0 });
    const open = alpha(card, 675, 835);
    assert.ok(open > 0);
    for (const [x, y] of [[250, 249], [355, 1301], [1104, 218], [1220, 300], [700, 1451]]) {
      assert.ok(alpha(card, x, y) > 0, `${rarity} artwork at ${x},${y}`);
    }
    for (const [x, y] of [[1131, 220], [1166, 247], [1220, 278], [700, 1462], [418, 1400]]) {
      assert.equal(alpha(card, x, y), 0, `${rarity} covered at ${x},${y}`);
    }
    await expose({ showLegendMark: true, maximumAtk: 4000 });
    assert.equal(alpha(card, 250, 249), 0);
    assert.equal(alpha(card, 355, 1301), 0);
    await expose({ artwork: cutout });
    assert.ok(Math.abs(alpha(card, 675, 835) - open / 2) <= 1);
    assert.equal(alpha(card, 1110, 760), 0);
    await expose({ artwork: '' });
    assert.equal(alpha(card, 675, 835), 0);
    assert.ok(alpha(card, 120, 1342) > 0, 'the level shield has its own mask');
  }
});

test('metallic stock has equal 48 px borders and the hologram stops at the Pendulum text', async t => {
  for (const Card of [YugiohCard, RushDuelCard]) {
    const card = create(t, Card, { rarity: 'pser' });
    await card.ready;
    for (const d of [0, 47, 48]) {
      for (const [x, y] of [[d, 800], [1393 - d, 800], [700, d], [700, 2030 - d]]) {
        assert.equal(alpha(card, x, y) === 255, d < 48, `${card.tag} edge at ${x},${y}`);
      }
    }
  }
  const card = create(t, YugiohCard, { cardLayout: 'pendulum', rarity: 'hr', artwork: path.join(resourcePath, 'yugioh/image/level.svg') });
  await card.ready;
  assert.equal(alpha(card, 145, 423), 0, 'transparent corner in the artwork');
  assert.ok(alpha(card, 700, 1060) > 0);
  assert.equal(alpha(card, 700, 1360), 0, 'no relief behind translucent paper');
  card.setData({ artwork: '' });
  await card.ready;
  assert.equal(alpha(card, 700, 1060), 0);
});

test('single-film attributes and stars sample the artwork film at full strength with no extra highlights', async t => {
  // 星面和属性球取底色饱满的像素，避开半透明轮廓和白色笔画。
  const cases = [
    [YugiohCard, ['sr', 'ur', 'gr', 'hr', 'esr'], [[559, 291], [1203, 291], [1192, 168]]],
    [RushDuelCard, ['sr', 'rr'], [[142, 1354], [1209, 150]]],
  ];
  for (const [Card, modes, points] of cases) {
    const card = create(t, Card, { attribute: 'light' });
    await card.ready;
    const stock = points.map(([x, y]) => card.leafer.canvas.context.getImageData(x, y, 1, 1).data);
    for (const rarity of modes) {
      card.setData({ rarity });
      await card.ready;
      const film = makeFilm(rarity, card.cardWidth, card.cardHeight);
      const indices = points.map(([x, y]) => 4 * film.index(x + .5, y + .5, false, 0));
      for (const progress of [0, .16, .53, .955, 1]) {
        setRarity(card).paint(progress, 0);
        film.illuminate(progress);
        for (const [i, [x, y]] of points.entries()) {
          const actual = plate(card).context.getImageData(x, y, 1, 1).data;
          const expected = film.table.subarray(indices[i], indices[i] + 4);
          const at = `${rarity} at ${x},${y} phase ${progress}`;
          // 表内是分光能量与中性光。对真实星面、属性底色合成后再核对明暗。
          const scale = rarity === 'rr' || rarity === 'esr' ? 128 : 255;
          for (let c = 0; c < 3; c++) {
            const v = stock[i][c];
            const lit = Math.hypot(v + (255 - v) * expected[3] / 255, expected[c] * (255 - .18 * v) / scale);
            const seen = over(actual, c, v);
            assert.ok(Math.abs(seen - Math.min(255, lit)) <= 2, `${at} channel ${c}: ${seen}, expected ${lit}`);
          }
        }
      }
    }
  }
});

test('SR and UR address the full 4 × 4 rainbow grid without a pixel index map', () => {
  const w = 1394, h = 2031;
  for (const mode of ['sr', 'ur']) {
    const { film, map } = prepareFilmMap(mode, w, h);
    assert.equal(map, null);
    // 检查网格分界、末列换行和最末单元。整卡的 4 × 4 色表超过 16 位索引上限。
    for (const [x, y] of [[0, 0], [3, 3], [4, 3], [w - 1, 3], [0, 4], [w - 1, h - 1]]) {
      const cell = Math.floor(y / 4) * Math.ceil(w / 4) + Math.floor(x / 4);
      assert.equal(film.index(x + .5, y + .5, false, 0), cell);
      assert.equal(rainbowIndex(y * w + x, w, film.columns, rainbowSize), cell);
    }
  }
});

test('dot and shard maps use 16 bits on a standard card and preserve larger indices on oversized sheets', () => {
  for (const mode of ['dot', 'shard']) {
    const standard = prepareFilmMap(mode, 1394, 2031);
    assert.ok(standard.map instanceof Uint16Array, mode);
    assert.equal(standard.map.byteLength, 1394 * 2031 * 2);
    // 狭长画布用较少像素触发超过 65536 个表项的情形，检查实际写入的高位没有截断。
    const w = 4, h = 420000;
    const { film, map } = prepareFilmMap(mode, w, h);
    assert.ok(map instanceof Uint32Array, mode);
    // 碎片在创建时已写入全部多边形，圆点在取样时逐像素写入。
    if (mode === 'dot') map[map.length - 1] = film.index(w - .5, h - .5, false, 0);
    assert.ok(map.some(i => i > 65535 && i < film.table.length / 4), mode);
  }
});

test('the rainbow base shares one colour per 8 × 8 cell but keeps one coverage byte per pixel', () => {
  // 宽高不是 8 的倍数，最后一列和最后一行也应取到各自的切面。
  const w = 19, h = 17;
  const base = makeRainbowBase(w, h, .55);
  assert.ok(base.coverage instanceof Uint8ClampedArray);
  assert.equal(base.coverage.byteLength, w * h);
  const points = [[0, 0, 255, 0], [7, 7, 128, 0], [8, 0, 64, 1], [0, 8, 192, 3], [18, 16, 255, 8]];
  for (const [x, y, alpha] of points) base.cover(x, y, alpha);
  for (const [x, y, alpha, cell] of points) {
    const p = y * w + x;
    assert.equal(base.coverage[p], alpha);
    const k = base.offset(p);
    assert.equal(k, 4 * cell);
    base.film.illuminate(lightLane((x + .5) / w, (y + .5) / h) - front, false);
    assert.ok(base.film.table.subarray(k, k + 3).some(v => v > 0));
    assert.equal(base.film.table[k + 3], 0);
  }
  assert.equal(base.coverage[1], 0, 'uncovered neighbour in a lit cell');
  base.cover(7, 7, 0);
  assert.equal(base.coverage[7 * w + 7], 0);
  assert.equal(base.coverage[0], 255);
});

test('Secret Rares add 55% of the covered SR spectrum once on artwork, stars and attributes', async t => {
  // 在珠心取样，避开强闪点的邻域光晕。第二个点选浅色插画，检查局部覆盖率只作用一次。
  const cases = [
    [YugiohCard, ['ser', 'pser', 'gser'], [[710, 465], [738, 800], [810, 514], [556, 293], [1203, 293], [1194, 169]]],
    [RushDuelCard, ['pser'], [[701, 839], [665, 750], [720, 877], [144, 1354], [1212, 150]]],
  ];
  for (const [Card, modes, points] of cases) {
    const card = create(t, Card, { attribute: 'light' });
    await card.ready;
    // 半尺寸 SR 的 4 × 4 采样中心与原尺寸底膜的 8 × 8 采样中心处在同一归一化光位。
    const sr = makeFilm('sr', card.cardWidth / 2, card.cardHeight / 2);
    const cross = makeFilm('cross', card.cardWidth, card.cardHeight);
    // 记录未覆膜的实际底色，用两份独立色表计算加光后的可见颜色。
    const samples = points.map(([x, y]) => ({
      x, y, base: 4 * sr.index((x + .5) / 2, (y + .5) / 2, false, 0), top: 4 * cross.index(x + .5, y + .5, false, 0),
      stock: card.leafer.canvas.context.getImageData(x, y, 1, 1).data,
    }));
    for (const rarity of modes) {
      card.setData({ rarity });
      await card.ready;
      const film = setRarity(card);
      const [px, py] = points[1];
      const partial = film.coverage[py * card.cardWidth + px];
      assert.ok(partial > 0 && partial < 255);
      for (const phase of [0, .16, .54, .984, 1]) {
        film.paint(phase, 0);
        sr.illuminate(phase, false);
        cross.illuminate(phase);
        for (const { x, y, base, top, stock } of samples) {
          const actual = plate(card).context.getImageData(x, y, 1, 1).data;
          const at = `${Card.name} ${rarity} at ${x},${y} phase ${phase}`;
          const weight = film.coverage[y * card.cardWidth + x] / 255;
          const white = cross.table[top + 3] * weight / 255;
          const energy = [0, 1, 2].map(c => weight * (cross.table[top + c] / 100 + .55 * sr.table[base + c] / 255));
          const opacity = Math.min(1, white + Math.max(...energy));
          // Alpha 在两个整数正中时 Uint8ClampedArray 向偶数舍入，允许浮点尾差。
          assert.ok(Math.abs(actual[3] - 255 * opacity) <= .5 + 1e-9, at);
          for (let c = 0; c < 3; c++) {
            const v = stock[c];
            const lit = Math.hypot(v + (255 - v) * white, (255 - .18 * v) * energy[c]);
            const expected = Math.min(lit, v + (255 - v) * opacity);
            const seen = over(actual, c, v);
            assert.ok(Math.abs(seen - expected) <= 2, `${at} channel ${c}: ${seen}, expected ${expected}`);
          }
        }
      }
    }
  }
});

// 单层十字膜的白光与最强色道共同决定透明度；珠心周围另有局部光晕。
function crossOpacity(table, k, coverage = 255) {
  const energy = Math.max(table[k], table[k + 1], table[k + 2]) / 100;
  return Uint8ClampedArray.of((energy + table[k + 3] / 255) * coverage)[0];
}

test('prismatic borders leave only the cross film on the stock and transparent parts of the artwork', async t => {
  const card = create(t, YugiohCard, { artwork: path.join(resourcePath, 'yugioh/image/level.svg') });
  const cross = makeFilm('cross', card.cardWidth, card.cardHeight);
  // 底框取星星左侧的空白，卡图取透明角。两处都只保留十字膜原有的覆盖率。
  const stock = 4 * cross.index(363.5, 285.5, false, 0);
  const corner = 4 * cross.index(228.5, 437.5, false, 0);
  for (const rarity of ['pser', 'gser']) {
    card.setData({ rarity });
    await card.ready;
    for (const phase of [0, .16, .54]) {
      setRarity(card).paint(phase, 0);
      cross.illuminate(phase);
      assert.equal(alpha(card, 363, 285), crossOpacity(cross.table, stock, Math.round(255 * .96)));
      assert.equal(alpha(card, 228, 437), crossOpacity(cross.table, corner, Math.round(255 * .54)));
      assert.equal(alpha(card, 700, 1740), 0);
    }
  }
});

test('SER and Rush Duel PSER use the cross pattern at the same coordinates with their own masks', async t => {
  // 留空卡图，排除原画明暗对覆盖率的影响。在横竖两道亮带相交处采样。
  const ser = create(t, YugiohCard, { rarity: 'ser', artwork: '' });
  const rush = create(t, RushDuelCard, { rarity: 'pser', artwork: '' });
  await Promise.all([ser.ready, rush.ready]);
  const film = makeFilm('cross', 1394, 2031);
  const indices = Array.from({ length: 120 * 90 }, (_, i) =>
    film.index(798.5 + i % 120, 807.5 + Math.floor(i / 120), false, 0));
  for (const phase of [.13, .62, .99]) {
    film.illuminate(phase);
    const [left, right] = [ser, rush].map(card => {
      setRarity(card).paint(phase, 0);
      const data = plate(card).context.getImageData(798, 807, 120, 90).data;
      return data.filter((_, i) => i % 4 === 3);
    });
    assert.deepEqual(left, right);
    const direct = indices.map(j => crossOpacity(film.table, 4 * j));
    assert.ok(left.every((v, i) => v >= direct[i]));
    const glow = left.filter((v, i) => v > direct[i] + 2);
    if (phase === .62) assert.equal(glow.length, 0, 'no halo away from strong glints');
    else assert.ok(glow.length > 100 && glow.length < .4 * left.length, 'glints light their immediate neighbours');
    for (const [x, y] of [[43, 820], [162, 820], [720, 144], [684, 1512], [700, 1740]]) {
      assert.equal(alpha(ser, x, y), 0);
    }
    assert.equal(alpha(rush, 43, 820), 255);
    const paper = plate(rush).context.getImageData(600, 1720, 160, 32).data;
    const opacity = paper.filter((_, i) => i % 4 === 3);
    const { coverage } = setRarity(rush);
    assert.ok(opacity.some(a => a > 0));
    assert.ok(opacity.every((_, i) => coverage[(1720 + Math.floor(i / 160)) * rush.cardWidth + 600 + i % 160] === Math.round(255 * .31)));
  }
});

test('symbol coverage follows visible ranks and leaves the gaps and level lettering clear', async t => {
  const card = create(t, YugiohCard, { rarity: 'ser', attribute: 'light' });
  await card.ready;
  assert.ok(alpha(card, 559, 291) > 0);
  assert.equal(alpha(card, 605, 291), 0);
  assert.ok(alpha(card, 1227, 150) < alpha(card, 1219, 168), 'white attribute lettering');
  card.setData({ monsterFrame: 'xyz', rank: 2, attribute: '' });
  await card.ready;
  assert.ok(alpha(card, 191, 291) > 0);
  assert.equal(alpha(card, 559, 291), 0);
  assert.equal(alpha(card, 1227, 160), 0);
  card.setData({ rank: 13 });
  await card.ready;
  assert.ok(alpha(card, 145, 291) > 0 && alpha(card, 1249, 291) > 0);
  card.setData({ rank: 0 });
  await card.ready;
  assert.equal(alpha(card, 145, 291), 0);

  const rush = create(t, RushDuelCard, { rarity: 'pser', attribute: 'light' });
  await rush.ready;
  const star = alpha(rush, 142, 1354);
  assert.ok(alpha(rush, 150, 1250) < star, 'LEVEL');
  assert.ok(alpha(rush, 177, 1353) < star, 'level number');
});

test('gold follows all four raised corners, the recessed text opening and pendulum dividers', async t => {
  const card = create(t, YugiohCard, { rarity: 'gr' });
  for (const rarity of ['gr', 'gser']) {
    for (const cardLayout of ['monster', 'pendulum']) {
      card.setData({ rarity, cardLayout });
      await card.ready;
      const pendulum = cardLayout === 'pendulum';
      const covered = (x, y) => assert.equal(alpha(card, x, y), 255, `${rarity} ${cardLayout} at ${x},${y}`);
      const clear = (x, y) => assert.equal(alpha(card, x, y), 0, `unexpected trim at ${x},${y}`);
      for (const x of [102, 1290]) {
        covered(x, pendulum ? 1522 : 1526);
        covered(x, 1902);
        clear(x, 1540);
        clear(x, 1887);
      }
      for (const y of [1508, 1515, 1914, 1923]) covered(700, y);
      for (const x of [83, 92, 1301, 1309]) covered(x, 1700);
      // 现代横框覆盖 1507–1518，灵摆横框覆盖 1505–1516。
      covered(700, pendulum ? 1516 : 1518);
      for (const y of [pendulum ? 1517 : 1519, 1910]) clear(700, y);
      for (const [x, y] of [[77, 1510], [700, 1926]]) {
        assert.ok(alpha(card, x, y) < 150, 'outside the trim only the base film is visible');
      }
      if (pendulum) {
        for (const x of [200, 1190]) covered(x, 1328);
        for (const x of [102, 1290]) covered(x, 1281);
        clear(149, 1393);
        clear(700, 1420);
      }
    }
  }
});

test('OCG PSER and GSER share the same gold effect frame throughout the light cycle', async t => {
  const pser = create(t, YugiohCard, { rarity: 'pser' });
  const gser = create(t, YugiohCard, { rarity: 'gser' });
  await Promise.all([pser.ready, gser.ready]);
  // 同时覆盖四条框线、四角装饰和不覆膜的正文纸面。
  const trim = card => Buffer.from(plate(card).context.getImageData(77, 1501, 1240, 427).data);
  for (const phase of [0, .192, .44, .968]) {
    for (const card of [pser, gser]) setRarity(card).paint(phase, 0);
    assert.ok(trim(pser).equals(trim(gser)), `effect frame at phase ${phase}`);
  }
});

test('OCG metal presets keep gold standard text trim, silver PSER pendulum trim and uncovered effect paper', async t => {
  const card = create(t, YugiohCard, { rarity: 'pser', pendulumScale: 8 });
  for (const rarity of ['pser', 'gser']) {
    for (const cardLayout of ['monster', 'pendulum']) {
      card.setData({ rarity, cardLayout });
      await card.ready;
      const gold = rarity === 'gser';
      const pendulum = cardLayout === 'pendulum';
      for (const phase of [0, .35, .72]) {
        setRarity(card).paint(phase, 0);
        assert.equal(goldAt(card, 100, 8, 1194, 30), gold);
        assert.equal(goldAt(card, 200, 355, 994, 8), gold);
        assert.equal(goldAt(card, 200, 1507, 994, 9), gold || !pendulum);
        assert.ok(alpha(card, 102, 1523) >= 210 && alpha(card, 1290, 1902) >= 210);
        assert.equal(alpha(card, 120, 1550), 0);
        assert.equal(alpha(card, 1100, 1880), 0);
        if (pendulum) {
          assert.equal(goldAt(card, 200, 1267, 994, 8), gold);
          for (const x of [200, 1190]) {
            assert.ok(alpha(card, x, 1350) >= 210);
            assert.equal(goldAt(card, x - 3, 1300, 7, 180), gold);
          }
          for (const x of [145, 1250]) {
            assert.ok(alpha(card, x, 1355) > 0);
            assert.equal(alpha(card, x, 1440), 0);
          }
          assert.equal(alpha(card, 620, 1450), 0);
        }
      }
    }
  }
  card.setData({ rarity: '', parallel: 'cross' });
  await card.ready;
  assert.ok(alpha(card, 700, 1700) > 0 && alpha(card, 620, 1450) > 0);
  assert.ok(alpha(card, 695, 1511) < 255);
});

test('metal frames keep their colour on both sides of the shared highlight and under a full-card coating', () => {
  // 对照通透版预览，取外沿一块 64 × 32 的样区，避免用单个珠点或斜槽代表整条边。
  const w = 1394, h = 2031, phase = lightLane(1167.5 / w, 23.5 / h) - front;
  for (const [mode, before, peak, after, coveredPeak] of [
    ['gr', [249, 181, 70], [255, 246, 220], [226, 202, 120], [255, 235, 213]],
    ['esr', [218, 204, 197], [251, 252, 253], [183, 206, 232], [241, 243, 247]],
    ['hr', [199, 195, 254], [242, 225, 255], [192, 197, 255], [230, 213, 254]],
    ['gser', [237, 159, 72], [242, 180, 150], [215, 163, 121], [242, 176, 147]],
    ['pser', [237, 157, 157], [252, 160, 199], [198, 148, 218], [250, 156, 195]],
  ]) {
    const film = makeFilm(mode, w, h);
    const samples = Array.from({ length: 64 * 32 }, (_, i) =>
      4 * film.index(1135.5 + i % 64, 7.5 + Math.floor(i / 64), true, 0));
    const check = (offset, expected, exposed = true) => {
      film.illuminate((1 + phase + offset) % 1, exposed);
      assert.ok(samples.every(k => film.table[k + 3] === 255), mode);
      const actual = [0, 1, 2].map(c => samples.reduce((sum, k) => sum + film.table[k + c], 0) / samples.length);
      assert.ok(actual.every((v, c) => Math.abs(v - expected[c]) < 3), `${mode} at ${offset} exposed=${exposed}: ${actual}`);
    };
    check(-.04, before);
    check(0, peak);
    check(.04, after);
    check(0, coveredPeak, false);
  }
});

test('silver and gold prismatic frames keep a textured metal base throughout the light cycle', () => {
  for (const mode of ['pser', 'gser']) {
    const film = makeFilm(mode, 1394, 2031);
    const edge = Array.from({ length: 1200 }, (_, i) => 4 * film.index(94.5 + i, 24.5, true, 0));
    const samples = [];
    for (const t of [0, .25, .5, .75, 1]) {
      film.illuminate(t);
      const frame = edge.map(k => film.table.slice(k, k + 3));
      const blue = edge.reduce((sum, k) => sum + film.table[k + 2], 0) / edge.length;
      assert.ok(edge.every(k => film.table[k + 3] === 255));
      assert.ok(mode === 'pser' ? blue > 145 : blue < 130);
      // 分光后刻纹可能主要由绿、蓝通道表现。检查相邻像素的色差，排除只有平滑渐变的情况。
      let contrast = 0;
      for (let i = 1; i < frame.length; i++) {
        for (let c = 0; c < 3; c++) contrast += Math.abs(frame[i][c] - frame[i - 1][c]);
      }
      assert.ok(contrast / (frame.length - 1) > 4, `${mode} at ${t}`);
      samples.push(frame);
    }
    assert.deepEqual(samples[0], samples.at(-1));
    assert.notDeepEqual(samples[0], samples[1]);
  }
});

test('every configured film has a rendering path and each facet can split the incident light', () => {
  // Playground 的选项与库枚举另有一致性测试。新增材质必须在这里确认使用哪条渲染路径。
  const modes = new Set([...ocgRarities, ...rushRarities, ...parallelFilms]);
  const lookup = {
    sr: 'rainbow', ur: 'rainbow', gr: 'rainbow', hr: 'rainbow', rr: 'rush',
    ser: 'cross', pser: 'cross', gser: 'cross', cross: 'cross',
    esr: 'pattern', dot: 'pattern', shard: 'pattern',
  };
  // 纸面、双层刻纹、动态方框和千年字形独立绘制，其余材质走切面查表。
  assert.deepEqual(modes, new Set(['n', 'r', 'utr', 'cr', 'square', 'millennium', ...Object.keys(lookup)]));
  for (const mode of ['utr', 'cr']) assert.equal(materialFor(mode).film, 'relief');
  assert.equal(materialFor('millennium').film, 'millennium');
  for (const [mode, route] of Object.entries(lookup)) {
    const film = makeFilm(mode, 320, 466);
    assert.equal(film.diffraction, route, mode);
    // 取一片切面，避免绑定特定颗粒。至少有一处在扫光时分别出现红、绿、蓝占优的时刻。
    const samples = Array.from({ length: 256 }, (_, i) =>
      4 * film.index(88 + i % 16 * 9, 161 + Math.floor(i / 16) * 9, false, 0));
    const peaks = new Uint8Array(samples.length);
    const center = lightLane(.5, .5) - front;
    for (let j = -12; j <= 12; j++) {
      film.illuminate((1 + center + j / 100) % 1);
      const { table } = film;
      for (const [i, k] of samples.entries()) {
        const r = table[k], g = table[k + 1], b = table[k + 2];
        if (r > Math.max(g, b) + 12) peaks[i] |= 1;
        if (g > Math.max(r, b) + 12) peaks[i] |= 2;
        if (b > Math.max(r, g) + 12) peaks[i] |= 4;
      }
    }
    assert.ok(peaks.includes(7), mode);
  }
});

test('micrometre pitches place RGB peaks and half-intensity points at the expected light phases', () => {
  // 以周期为单位核对未偏转的色峰。绿光半宽取 0.01064，对应三色波长各乘 0.02。
  const halfWidths = [.0129, .01064, .009];
  for (const [pitch, centers] of [
    [diffractionPitch.rainbow, [.167055, .137788, .11655]],
    [diffractionPitch.facet, [.10449, .086184, .0729]],
  ]) {
    for (const [c, center] of centers.entries()) {
      const width = spectralWidth(halfWidths[1], c);
      assert.equal(diffractionOrder(center, pitch, c, width), 1);
      assert.equal(diffractionOrder(center - halfWidths[c], pitch, c, width), .5);
      assert.equal(diffractionOrder(center + halfWidths[c], pitch, c, width), .5);
    }
  }
});

test('ESR separates the red and blue peaks on opposite sides of green within a single stripe', () => {
  const film = makeFilm('esr', 320, 466);
  const k = 4 * film.index(143, 170, false, 0);
  const peak = lightLane(143 / 320, 170 / 466) - front;
  // 固定一条斜槽，主光扫到之前依次经过红、绿、蓝峰。比较同一色道随光位的变化，排除底色影响。
  const [early, middle, late] = [.044, .032, .023].map(offset => {
    film.illuminate((1 + peak - offset) % 1);
    return film.table.slice(k, k + 3);
  });
  assert.ok(early[0] > middle[0] + 20);
  assert.ok(middle[1] > Math.max(early[1], late[1]) + 20);
  assert.ok(late[2] > middle[2] + 20);
});

test('CR and shard share large facets, and the film keeps strong glints sparse across the sweep', () => {
  const w = 1394, h = 2031;
  const { indices, lutStart, stride } = shardPattern(w, h);
  const faces = new Set();
  const film = makeFilm('shard', w, h);
  const samples = [];
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) {
      const index = indices[y * w + x];
      if (index >= lutStart) faces.add(Math.floor((index - lutStart) / stride));
      samples.push(4 * film.index(x, y, false, 0));
    }
  }
  assert.ok(faces.size > 340 && faces.size < 410, `sampled facets: ${faces.size}`);
  // 分别约束受光面积和强闪面积，避免仅靠整体调暗减少亮片。
  for (const phase of [.94, 0, .065, .125]) {
    film.illuminate(phase);
    let lit = 0, bright = 0;
    for (const k of samples) {
      const energy = Math.max(film.table[k], film.table[k + 1], film.table[k + 2]) / patternScale;
      if (energy > .25) lit++;
      if (energy > .625) bright++;
    }
    assert.ok(lit > .12 * samples.length && lit < .22 * samples.length, `lit at ${phase}: ${lit / samples.length}`);
    assert.ok(bright > .03 * samples.length, `glints at ${phase}: ${bright / samples.length}`);
  }
});

test('exposed patterns keep the 20% highlight on the texture and leave gaps clear', () => {
  // 在相邻位置取斜槽、圆点和碎片间隙。白光存放在第四通道，独立于前三个色道的反射能量。
  const gap = .14;
  for (const [mode, x, amount] of [['rr', 700, 1], ['hr', 700, 1], ['esr', 700, 1], ['dot', 712, 1],
    ['esr', 712, gap], ['dot', 700, gap], ['shard', 752, gap]]) {
    const film = makeFilm(mode, 1394, 2031);
    const k = 4 * film.index(x, 900, false, 0);
    const peak = lightLane(x / 1394, 900 / 2031) - front;
    film.illuminate(peak);
    const rgb = film.table.slice(k, k + 3);
    assert.equal(rgb.some(v => v > 0), amount === 1, mode);
    assert.equal(film.table[k + 3], Math.round(255 * whitePeak * amount), mode);
    if (amount === gap) {
      // 在峰顶保留 13% 和 14% 都会取整为 7。偏离中心后，只有 14% 仍为 7。
      film.illuminate(peak + .008);
      assert.equal(film.table[k + 3], 7, mode);
    }
    film.illuminate(peak, false);
    assert.deepEqual(film.table.slice(k, k + 3), rgb, mode);
    assert.equal(film.table[k + 3], 0, mode);
  }
});

test('a full-card coating takes over the soft halo and ambient light from the base film', () => {
  const peak = lightLane(700 / 1394, 900 / 2031) - front;
  for (const mode of ['esr', 'hr']) {
    const film = makeFilm(mode, 1394, 2031);
    const k = 4 * film.index(700, 900, false, 0);
    for (const offset of [-.08, .08, .2, .5]) {
      const progress = (1 + peak - offset) % 1;
      film.illuminate(progress);
      const white = film.table[k + 3];
      assert.ok(white > 0 && white < 255 * whitePeak, `${mode} at ${offset}`);
      film.illuminate(progress, false);
      assert.equal(film.table[k + 3], 0, mode);
      if (Math.abs(offset) === .08) assert.ok(film.table.slice(k, k + 3).some(v => v > 0), mode);
    }
  }
});

test('smooth rainbow foil follows local tilt while only the exposed surface reflects white and ambient light', () => {
  for (const mode of ['sr', 'ur', 'gr']) {
    const film = makeFilm(mode, 1394, 2031);
    // 同一列的上下两处按各自的光轴取样。切面倾角只移动色峰，不移动白光中心。
    const read = y => {
      const k = 4 * film.index(698, y, false, 0);
      const peak = lightLane(698 / 1394, y / 2031) - front;
      return (offset, exposed = true) => {
        film.illuminate((1 + peak + offset) % 1, exposed);
        return [...film.table.subarray(k, k + 4)];
      };
    };
    const upper = read(454), lower = read(1350);
    for (const sample of [upper, lower]) {
      const direct = sample(0);
      assert.equal(direct[3], 255 * whitePeak);
      assert.deepEqual(sample(0, false), [...direct.slice(0, 3), 0]);
      for (const offset of [-.08, .08, .2]) {
        const surface = sample(offset), covered = sample(offset, false);
        assert.ok(surface[3] > 0 && surface[3] < direct[3], `${mode} at ${offset}`);
        assert.equal(covered[3], 0);
        assert.ok(covered.slice(0, 3).some(v => v > 0), 'the covered spectrum is still visible');
      }
      assert.ok(sample(.5)[3] > 0, 'ambient reflection on exposed film');
      assert.deepEqual(sample(.5, false), [0, 0, 0, 0]);
    }
    const top = upper(.07), bottom = lower(.07);
    assert.ok(top[2] > top[1] + 30 && bottom[1] > bottom[2] + 30);
    assert.equal(top[3], bottom[3]);
  }
});

test('UR and HR light the same diagonal together while keeping their own spectra', () => {
  const axis = lightAxis(1394, 2031);
  assert.ok(Math.abs(Math.atan2(axis.y, axis.x) * 180 / Math.PI - 22.70217) < .001);
  assert.ok(Math.abs(lightLane(1, 0) - lightLane(0, 0) - .357) < 1e-6);
  assert.ok(Math.abs(lightLane(0, 1) - lightLane(0, 0) - .2176) < 1e-6);
  // 同一条受光线向右 300 个设计单位时向上约 717 个单位。
  const points = [[450, 430], [750, 430], [450, 1147], [750, 1147]];
  for (const mode of ['ur', 'hr']) {
    const film = makeFilm(mode, 1394, 2031);
    // 全息的反光强度存放在第二个表项，单独检测亮度，避免将横向分色误认作另一束光。
    const indices = points.map(([x, y]) => 4 * film.index(x, y, false, 0) + (mode === 'hr' ? 4 : 0));
    const sample = progress => {
      film.illuminate(progress);
      return indices.map(i => film.table[i + 3]);
    };
    const phase = ([x, y]) => (1 + lightLane(x / 1394, y / 2031) - front) % 1;
    const before = sample(phase(points[0])), after = sample(phase(points[3]));
    const [left, upper, lower, right] = sample(phase(points[1]));
    assert.ok(before[0] > left + 25 && after[3] > right + 25, mode);
    assert.ok(Math.abs(upper - lower) <= 2 && Math.min(upper, lower) > Math.max(left, right) + 25, mode);
    if (mode === 'hr') {
      const tint = i => film.table.subarray(i, i + 3);
      assert.notDeepEqual(tint(indices[1]), tint(indices[2]));
    }
  }
});

test('cross foil splits colours on both sides of a facet and leaves the gaps clear', () => {
  const peak = lightLane(701.5 / 1394, 839.5 / 2031) - front;
  for (const mode of ['cross', 'ser', 'pser', 'gser']) {
    const film = makeFilm(mode, 1394, 2031);
    const pearl = 4 * film.index(701.5, 839.5, false, 0);
    const gap = 4 * film.index(697.5, 839.5, false, 0);
    const read = k => [...film.table.subarray(k, k + 4)];
    film.illuminate(peak);
    assert.equal(read(pearl)[3], 255 * whitePeak, mode);
    assert.deepEqual(read(gap), [0, 0, 0, 8], mode);
    film.illuminate(peak + .5);
    assert.deepEqual(read(gap), [0, 0, 0, 0], mode);
    assert.ok(read(pearl)[3] > 0, 'ambient reflection stays on the texture');
    // 同一珠点两侧的分光顺序相反。倾角使两侧的峰位不完全对称。
    for (const [offset, channel] of [[-.10, 0], [-.08, 1], [-.06, 2], [.05, 2], [.07, 1], [.09, 0]]) {
      film.illuminate(peak + offset);
      const rgb = read(pearl).slice(0, 3);
      assert.ok(rgb.every((v, i) => i === channel || rgb[channel] > v + 20), `${mode} at ${offset}: ${rgb}`);
    }
    // 外覆闪膜时保留分光，只由最上层提供白光和环境光。
    for (const offset of [0, -.08, .08, .2, .5]) {
      film.illuminate(peak + offset);
      const exposed = read(pearl);
      assert.ok(exposed[3] > 0);
      film.illuminate(peak + offset, false);
      assert.deepEqual(read(pearl), [...exposed.slice(0, 3), 0], mode);
    }
  }
});

test('cross foil concentrates light at intersections and keeps isolated glints on a dim background', async t => {
  // 黑色底图上读出单层十字膜的实际反光，包含强闪点在周围刻纹上的光晕。
  const stock = new skia.Canvas(8, 8);
  stock.getContext('2d').fillRect(0, 0, 8, 8);
  const card = create(t, YugiohCard, { artwork: await stock.toDataURL(), parallel: 'cross' });
  await card.ready;
  const film = setRarity(card);
  function patch(x, y) {
    return () => {
      let sum = 0, bright = 0, clear = 0;
      const pixels = plate(card).context.getImageData(x - 32, y - 32, 64, 64).data;
      for (let k = 0; k < pixels.length; k += 4) {
        const light = (.2126 * pixels[k] + .7152 * pixels[k + 1] + .0722 * pixels[k + 2]) * pixels[k + 3] / 255;
        sum += light;
        if (light > 128) bright++;
        if (pixels[k + 3] <= 9) clear++;
      }
      const count = pixels.length / 4;
      return { mean: sum / count, highlights: bright / count, clear: clear / count };
    };
  }
  const crossing = patch(368, 849), horizontal = patch(520, 849), vertical = patch(368, 710);
  const scattered = patch(1084, 699);
  const phase = (x, y) => (1 + lightLane(x / 1394, y / 2031) - front) % 1;
  film.paint(phase(368, 849), 0);
  const peak = crossing();
  assert.ok(peak.mean > 1.3 * Math.max(horizontal().mean, vertical().mean));
  assert.ok(peak.clear > .25 && peak.highlights > .35, 'the lit intersection retains gaps and strong glints');
  // 光柱离开后，纹理在环境光下仍有弱反射，强闪点消退。
  film.paint(phase(1084, 699), 0);
  const dots = scattered();
  film.paint(phase(1084, 699) + .5, 0);
  const dim = scattered();
  assert.ok(dots.highlights > .04 && dots.highlights < .2, 'strong glints occupy only a fraction of the area');
  assert.ok(dim.mean > 0 && dim.mean < dots.mean / 3 && dim.highlights < .01);
  film.paint(phase(368, 849) + .5, 0);
  assert.ok(crossing().mean < peak.mean / 5);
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

test('only explicit parallel patterns enable full-card films', () => {
  assert.equal(resolveParallel({}), '');
  for (const pattern of ['cross', 'dot', 'shard', 'square', 'millennium']) {
    assert.equal(resolveParallel({ parallel: pattern }), pattern);
    assert.equal(resolveParallel({ rarity: pattern }), '');
  }
  for (const value of ['pr', 'npr', 'dt-dot', 'dt-shard', 'dt-square', 'unknown']) {
    assert.equal(resolveParallel({ parallel: value }), '');
    assert.equal(resolveParallel({ rarity: value }), '');
  }
});

test('full-card patterns are repeatable films with no metal frame or separate symbol highlights', async t => {
  const card = create(t, YugiohCard, {
    attribute: 'light', nameColor: '#114477', cardText: '正文', cornerMark: 'laser1',
  });
  await card.ready;
  assert.equal(plate(card), undefined);
  const text = () => card.leafer.canvas.context.getImageData(111, 1528, 98, 55).data;
  const ink = blackStrokes(text());
  assert.ok(ink.length > 0);
  const area = (x, y, width = 55, height = width) => plate(card).context.getImageData(x, y, width, height).data;
  const snapshots = new Map();
  for (const parallel of parallelFilms) {
    card.setData({ parallel, nameFinish: '' });
    await card.ready;
    const surface = setRarity(card);
    const layer = plate(card);
    assert.equal(surface.coverage, undefined, `${parallel} has no uncoated paper`);
    assert.ok(card.nameNode.zIndex < layer.zIndex && card.cardTextNode.zIndex < layer.zIndex, parallel);
    assert.ok(layer.zIndex < card.cornerMarkNode.zIndex, parallel);
    const printed = text();
    assert.ok(ink.some(i => !black(printed, i)), `${parallel} reflects over the printed text`);
    // 同一位置有字与无字的合成结果应保持反差，最强的闪点也不能抹掉黑色笔画。
    card.setData({ cardText: '' });
    await card.ready;
    const blank = text();
    const brightness = (rgba, i) => .2126 * rgba[i] + .7152 * rgba[i + 1] + .0722 * rgba[i + 2];
    if (parallel === 'cross') assert.ok(ink.some(i => brightness(printed, i) > 130));
    assert.ok(ink.every(i => brightness(blank, i) - brightness(printed, i) > 40), parallel);
    card.setData({ cardText: '正文' });
    await card.ready;
    assert.equal(plate(card), layer);
    const still = area(390, 560, 410, 313);
    for (const [x, y] of [[0, 500], [1170, 264], [1198, 130]]) {
      const data = area(x, y, 40);
      assert.ok(data.some((v, i) => i % 4 === 3 && v < 100), parallel);
    }
    assert.equal(card.nameNode.color, '#114477');
    assert.equal(card.data.nameFinish, '');
    // 同一块插画内含方块轮廓、千年文字和各类细纹。比较第 98 百分位与中位数，
    // 排除整片膜随白光一起提亮的部分，分别检查主光、漫反射和环境光下的纹样反差。
    const x = 607, y = 937, radius = 72;
    const peak = lightLane(x / card.cardWidth, y / card.cardHeight) - front;
    const contrast = offset => {
      surface.paint((1 + peak - offset) % 1, 0);
      const pixels = area(x - radius, y - radius, 2 * radius);
      const opacity = pixels.filter((_, i) => i % 4 === 3).sort();
      return opacity[Math.floor(opacity.length * .98)] - opacity[opacity.length / 2];
    };
    const direct = contrast(0), diffuse = contrast(.20), ambient = contrast(.5);
    assert.ok(direct > diffuse && diffuse > ambient && ambient >= 4,
      `${parallel} pattern contrast: ${direct}, ${diffuse}, ${ambient}`);
    surface.paint(.45, 0);
    assert.notDeepEqual(area(390, 560, 410, 313), still, parallel);
    surface.paint(1, 0);
    assert.deepEqual(area(390, 560, 410, 313), still, parallel);
    assert.equal(alpha(card, 0, 0), 0);
    card.setData({ nameFinish: 'gold' });
    snapshots.set(parallel, await capture(card));
    assert.equal(plate(card), layer);
    assert.ok(card.nameNode.zIndex > layer.zIndex, parallel);
  }
  for (const [parallel, png] of snapshots) {
    card.setData({ parallel });
    assert.ok((await capture(card)).equals(png), parallel);
  }
  card.setData({ parallel: '' });
  await card.ready;
  assert.equal(plate(card), undefined);
});

test('Millennium glyphs and their clear surroundings peak on the same diagonal while the hue shifts', async t => {
  const card = create(t, YugiohCard, { parallel: 'millennium' });
  await card.ready;
  const film = setRarity(card);
  // 同一条受光线上的两列文字。每个样区约四分之一是笔画，其余是透明底膜与零星闪点。
  const points = [[598, 920], [795, 449]];
  const peak = lightLane(598.5 / card.cardWidth, 920.5 / card.cardHeight) - front;
  const sample = offset => {
    film.paint(peak + offset, 0);
    return points.map(([x, y]) => {
      const data = plate(card).context.getImageData(x - 24, y - 24, 48, 48).data;
      const opacity = new Uint8Array(data.length / 4);
      let warmth = 0;
      for (let i = 0; i < data.length; i += 4) {
        opacity[i / 4] = data[i + 3];
        warmth += (data[i] - data[i + 2]) * data[i + 3];
      }
      opacity.sort();
      // 取中位数与第 90 百分位分别测量底膜、笔画，避开最亮的散点。
      return { gloss: opacity[opacity.length / 2], glyph: opacity[Math.floor(opacity.length * .9)], warmth };
    });
  };
  const before = sample(-.07), center = sample(0), after = sample(.07), dim = sample(.5);
  for (const [i, { gloss, glyph }] of center.entries()) {
    assert.ok(glyph > 1.5 * gloss && gloss > 0);
    assert.ok(gloss > 1.3 * Math.max(before[i].gloss, after[i].gloss));
    // 透明度会受印字保护上限限制，用两侧的相对峰位检查字形和底膜同步。
    assert.ok(glyph > Math.max(before[i].glyph, after[i].glyph));
    assert.ok(before[i].warmth > 0 && after[i].warmth < 0);
    assert.ok(dim[i].glyph > dim[i].gloss + 4 && dim[i].glyph < glyph / 5);
  }
});

test('OCG base finish and parallel film can be switched and released independently', async t => {
  const card = create(t, YugiohCard, { rarity: 'ur', nameFinish: 'gold' });
  const layers = () => card.leafer.children.filter(node => node.tag === 'Canvas');
  // 沿插画同一行取主光中心和两侧过渡区，始终读取底层的 UR 画布。
  const urLight = () => [332, 573, 889].map(x => alpha(card, x, 700));
  const gold = await capture(card);
  const exposed = urLight();
  const base = plate(card);
  const paper = sheetAt(card, 35);
  card.setData({ parallel: 'shard' });
  const shardPng = await capture(card);
  const top = layers().find(node => node !== base);
  assert.ok(!shardPng.equals(gold) && paper.destroyed && layers().length === 2);
  assert.ok(layers().includes(base) && base.zIndex < card.cardTextNode.zIndex && top.zIndex > card.cardTextNode.zIndex);
  assert.ok(card.nameNode.zIndex > top.zIndex);
  assert.equal(setRarity(card).coverage, undefined);
  const coated = urLight();
  assert.ok(coated.every((a, i) => a > 0 && a < exposed[i]), 'UR keeps its spectrum but leaves the white light to the top film');

  card.setData({ parallel: 'cross' });
  const crossPng = await capture(card);
  const cross = layers().find(node => node !== base);
  assert.ok(!crossPng.equals(shardPng) && !crossPng.equals(gold));
  assert.ok(top.destroyed && layers().includes(base) && layers().length === 2);
  assert.deepEqual(urLight(), coated);
  card.setData({ rarity: '' });
  assert.ok(!(await capture(card)).equals(crossPng), 'the underlying UR contributes to the combined export');
  assert.ok(base.destroyed && layers().length === 1 && plate(card) === cross);
  assert.equal(card.data.nameFinish, 'gold');

  card.setData({ rarity: 'ur' });
  assert.ok((await capture(card)).equals(crossPng));
  assert.ok(layers().includes(cross));
  const restored = plate(card);
  card.setData({ parallel: '' });
  assert.ok((await capture(card)).equals(gold));
  assert.equal(plate(card), restored);
  assert.deepEqual(urLight(), exposed);
  assert.ok(cross.destroyed && layers().length === 2 && sheetAt(card, 35));
  assert.ok(setRarity(card).coverage);
});

test('The cross film extends over the text independently of the SER and PSER frame treatments', async t => {
  const card = create(t, YugiohCard, { rarity: 'ser', parallel: 'cross', nameFinish: 'silver-prism' });
  await card.ready;
  const layer = z => card.leafer.children.find(node => node.tag === 'Canvas' && node.zIndex === z);
  const rim = () => layer(25).context.getImageData(20, 880, 1, 1).data[3];
  const text = () => card.leafer.canvas.context.getImageData(300, 1610, 160, 80).data;
  const cross = layer(35);
  const coated = text();
  assert.equal(rim(), 0, 'SER leaves the original frame visible');
  card.setData({ rarity: 'pser' });
  await card.ready;
  assert.equal(rim(), 255, 'PSER retains its own metallic rim under the cross film');
  assert.equal(layer(35), cross);
  assert.deepEqual(text(), coated);
  card.setData({ parallel: '' });
  await card.ready;
  assert.notDeepEqual(text(), coated, 'PSER alone leaves the text box clear');
  assert.equal(rim(), 255);
});

test('SR, UR and GR share artwork and symbol colours without a rainbow on the card stock', async t => {
  const card = create(t, YugiohCard, { attribute: 'light' });
  const samples = new Map();
  for (const rarity of ['sr', 'ur', 'gr']) {
    card.setData({ rarity });
    await card.ready;
    for (const phase of [0, .16, .54]) {
      setRarity(card).paint(phase, 0);
      // 卡名栏、星星左侧和间隙、卡图旁、正文与卡底。
      for (const [x, y] of [[445, 128], [360, 288], [605, 291], [100, 870], [740, 1790], [760, 1960]]) {
        assert.equal(alpha(card, x, y), 0, `${rarity} at ${x},${y}`);
      }
      assert.equal(alpha(card, 24, 400), rarity === 'gr' ? 255 : 0);
      const pixels = [[640, 690], [559, 291], [1192, 168]].map(([x, y]) =>
        plate(card).context.getImageData(x, y, 8, 8).data);
      if (rarity === 'sr') samples.set(phase, pixels);
      else assert.deepEqual(pixels, samples.get(phase), `${rarity} at phase ${phase}`);
    }
  }
});

test('rainbow foil stops at the Pendulum artwork and picks out only the scale diamonds below', async t => {
  const card = create(t, YugiohCard, { cardLayout: 'pendulum', pendulumScale: 8 });
  for (const rarity of ['sr', 'ur', 'gr']) {
    card.setData({ rarity });
    await card.ready;
    for (const phase of [.12, .36, .94]) {
      setRarity(card).paint(phase, 0);
      for (const [x, y] of [[700, 1290], [710, 1380], [145, 1440], [1250, 1440], [400, 1544]]) {
        assert.equal(alpha(card, x, y), 0, `${rarity} paper at ${x},${y}`);
      }
      if (phase === .12) assert.ok(alpha(card, 700, 1250) > 0);
      if (phase === .36) assert.ok(alpha(card, 1250, 1355) > 0);
      if (phase === .94) assert.ok(alpha(card, 144, 1356) > 0);
    }
  }
});

test('foil follows both off-centre Pendulum gem tips without covering adjacent scale paper', async t => {
  const card = create(t, YugiohCard, { cardLayout: 'pendulum', pendulumScale: 8 });
  for (const rarity of ['pser', 'hr', 'sr', 'utr', 'cr']) {
    card.setData({ rarity });
    await card.ready;
    for (const phase of [.36, .94]) {
      const film = setRarity(card);
      film.paint(phase, 0);
      for (const [x, y] of [[157, 1324], [157, 1382], [162, 1378], [166, 1374], [157, 1354]]) {
        for (const sx of [x, card.cardWidth - 1 - x]) {
          assert.ok(film.coverage[y * card.cardWidth + sx], `${rarity} gem mask at ${sx},${y}`);
          // 镜碎的透明间隙在背光时可完全无色，两次光位分别正照左右宝石。
          if (rarity !== 'pser' || (sx === x) === (phase === .94)) {
            assert.ok(alpha(card, sx, y) > 0, `${rarity} gem at ${sx},${y}`);
          }
        }
      }
      for (const [x, y] of [[144, 1324], [144, 1386], [120, 1380], [100, 1359], [187, 1378], [144, 1440]]) {
        assert.equal(alpha(card, x, y), 0);
        assert.equal(alpha(card, card.cardWidth - 1 - x, y), 0);
      }
    }
  }
});

test('rainbow and relief films follow visible artwork, including transparent cutouts, independently of symbols', async t => {
  // 用透明四角的星星图片作为卡图，分别取样透明区和中心。
  const cutout = path.join(resourcePath, 'yugioh/image/level.svg');
  const card = create(t, YugiohCard, { artwork: cutout });
  for (const rarity of ['gr', 'utr', 'cr']) {
    card.setData({ rarity, artwork: cutout });
    await card.ready;
    setRarity(card).paint(.06, 0);
    assert.equal(alpha(card, 230, 435), 0, rarity);
    assert.ok(alpha(card, 689, 872) > 0, rarity);
    card.setData({ artwork: '' });
    await card.ready;
    assert.equal(alpha(card, 689, 872), 0, rarity);
    assert.ok(alpha(card, 559, 291) > 0, rarity);
    assert.equal(alpha(card, 24, 400), 255, rarity);
  }
});

test('Link Arrow highlights exclude unpremultiplied shadow pixels and the silver trim', () => {
  const ink = Uint8ClampedArray.of(
    23, 0, 23, 11, 21, 0, 21, 12, 255, 0, 0, 1, // 浏览器回读的微弱投影和透明边缘
    40, 5, 40, 255, 217, 222, 234, 255, // 暗紫色边线、银边
    213, 34, 17, 255, 255, 230, 181, 255, // 红色内芯及其亮部
  );
  const width = ink.length / 4;
  const marked = [];
  forEachMark([{ kind: 'arrow', x: 0, y: 0, width, height: 1 }], ink, width, (x, y, a) => marked.push([x, y, a]));
  assert.deepEqual(marked, [[5, 0, 255], [6, 0, 255]]);
});

test('Link Arrows mask stock, rim and illustration together across foil and artwork changes', async t => {
  const card = create(t, YugiohCard, { monsterFrame: 'link', linkArrows: [1, 7, 8], artwork: '', rarity: 'hr' });
  await card.ready;
  for (const rarity of ['hr', 'pser', 'esr', 'gser', 'utr', 'cr']) {
    if (rarity !== 'hr') {
      card.setData({ rarity, artwork });
      await card.ready;
    }
    for (const phase of [.06, .42]) {
      setRarity(card).paint(phase, 0);
      // 左上亮箭头的银边、左下暗箭头跨越的底纸、金属框和插画。
      for (const [x, y] of [[180, 382], [125, 1459], [142, 1442], [162, 1438], [137, 1415]]) {
        assert.equal(alpha(card, x, y), 0, `${rarity} at ${x},${y}`);
      }
      assert.ok(alpha(card, 179, 313) > 0, 'stock under the soft shadow stays reflective');
      assert.ok(alpha(card, 158, 363) > 0, 'lit red core');
    }
  }
  card.setData({ rarity: 'hr', linkArrows: [6] });
  await card.ready;
  assert.equal(alpha(card, 158, 363), 0);
  assert.ok(alpha(card, 158, 1440) > 0);
});

test('UTR, CR and ESR preserve the ink of a compressed Japanese spell label above the textured stock', async t => {
  const card = create(t, YugiohCard, { language: 'jp', cardLayout: 'spell', spellTrapIcon: 'field', artwork: '' });
  await card.ready;
  // 只比较图标左侧的标签及注音。
  const left = 786, top = 232, width = 364;
  const label = context => context.getImageData(left, top, width, 100).data;
  const strokes = blackStrokes(label(card.leafer.canvas.context));
  assert.ok(strokes.length > 1000);
  for (const rarity of ['utr', 'cr', 'esr']) {
    card.setData({ rarity });
    await card.ready;
    const layer = plate(card);
    assert.ok(card.spellTrapIconNode.zIndex < layer.zIndex && layer.zIndex < card.spellTrapLabelNode.zIndex, rarity);
    const { coverage } = setRarity(card);
    const result = label(card.leafer.canvas.context);
    assert.ok(strokes.every(i => {
      const x = left + i / 4 % width, y = top + Math.floor(i / (4 * width));
      return coverage[y * card.cardWidth + x] > 0;
    }), `${rarity} stock continues under the ink`);
    assert.ok(strokes.every(i => black(result, i)), `${rarity} ink remains intact`);
  }
});

test('a spell with no artwork samples only its visible symbols and reuses the film for text-only edits', async t => {
  const card = create(t, YugiohCard, { language: 'jp', cardLayout: 'spell', spellTrapIcon: 'field', artwork: '' });
  await card.ready;
  const context = Object.getPrototypeOf(new skia.Canvas(1, 1).getContext('2d'));
  const read = t.mock.method(context, 'getImageData');
  card.setData({ rarity: 'sr' });
  await card.ready;
  const layer = plate(card);
  const sampled = read.mock.calls.reduce((sum, { arguments: [, , width, height] }) => sum + width * height, 0);
  assert.ok(sampled < card.cardWidth * card.cardHeight * .05, 'no card-sized readback for two small icons');
  read.mock.resetCalls();
  card.setData({ level: 2, rank: 4, name: '新しい名前', cardText: '本文' });
  await card.ready;
  assert.equal(plate(card), layer);
  assert.equal(read.mock.callCount(), 0);
  card.setData({ spellTrapIcon: 'continuous' });
  await card.ready;
  assert.ok(layer.destroyed && plate(card) !== layer);
});

test('hologram stock stays visible through the outer antialiasing of a spell icon', async t => {
  const card = create(t, YugiohCard, { language: 'jp', cardLayout: 'spell', rarity: 'hr' });
  await card.ready;
  const stock = alpha(card, 1198, 262);
  assert.ok(stock > 0);
  card.setData({ spellTrapIcon: 'quick-play' });
  await card.ready;
  assert.ok(alpha(card, 1198, 262) >= .8 * stock);
});

test('GR follows active Link Arrows and matches SR on antialiased spell symbols', async t => {
  const card = create(t, YugiohCard, { rarity: 'gr', monsterFrame: 'link', linkArrows: [1] });
  await card.ready;
  assert.ok(alpha(card, 695, 338) > 0);
  assert.equal(alpha(card, 1248, 902), 0);
  card.setData({ linkArrows: [3] });
  await card.ready;
  setRarity(card).paint(.06, 0);
  assert.equal(alpha(card, 695, 338), 0);
  assert.ok(alpha(card, 1248, 902) > 0);
  card.setData({ cardLayout: 'spell', spellTrapIcon: 'quick-play' });
  await card.ready;
  const icon = card.spellTrapIconNode;
  const pixels = plate(card).context.getImageData(icon.x, icon.y, 72, 72).data;
  assert.ok(pixels.some((v, i) => i % 4 === 3 && v > 0));
  assert.equal(alpha(card, 695, 288), 0);
  // SR 直接按坐标取色，GR 保留金框与卡图的混合索引。魔法图标的抗锯齿边缘必须一致。
  card.setData({ rarity: 'sr' });
  await card.ready;
  assert.deepEqual(plate(card).context.getImageData(icon.x, icon.y, 72, 72).data, pixels);
  const coverage = setRarity(card).coverage;
  const p = 262 * card.cardWidth + 1176;
  assert.equal(coverage[p], 0);
  assert.ok(coverage[p + 3] > 0 && coverage[p + 3] < 255);
});

test('GSER covers both Synchro backgrounds while GR keeps the white stock', async t => {
  const card = create(t, YugiohCard, { monsterFrame: 'synchro', pendulumFrame: 'synchro-pendulum' });
  for (const cardLayout of ['monster', 'pendulum']) {
    for (const rarity of ['gr', 'gser']) {
      card.setData({ cardLayout, rarity });
      await card.ready;
      assert.equal(alpha(card, 360, 288) > 0, rarity === 'gser');
      assert.equal(alpha(card, 24, 400), 255);
      assert.equal(alpha(card, 700, 1730), 0);
    }
  }
});

test('UR and SER pick out the visible spell icon, active arrows and colored scale diamonds', async t => {
  const card = create(t, YugiohCard, { rarity: 'ur', cardLayout: 'spell', spellTrapIcon: 'quick-play' });
  await card.ready;
  const region = (x, y, width, height) => plate(card).context.getImageData(x, y, width, height).data;
  const shines = (x, y, width, height, phase) => {
    const light = setRarity(card);
    light.paint(.55, 0);
    const dim = region(x, y, width, height);
    light.paint(phase, 0);
    const lit = region(x, y, width, height);
    let count = 0;
    for (let k = 0; k < lit.length; k += 4) {
      if (lit[k + 3] > dim[k + 3] + 16 && lit[k + 3] < 255) count++;
    }
    assert.ok(count > 30, `reflection missing at ${x},${y}`);
  };
  const icon = card.spellTrapIconNode;
  shines(Math.floor(icon.x), Math.floor(icon.y), 72, 72, .16);
  const first = plate(card);
  card.setData({ spellTrapIcon: '' });
  await card.ready;
  assert.ok(first.destroyed);
  assert.equal(alpha(card, 1180, 300), 0);
  card.setData({ cardLayout: 'monster', monsterFrame: 'link', linkArrows: [1, 1, 9], rarity: 'ser' });
  await card.ready;
  shines(630, 320, 130, 40, .99);
  const arrows = plate(card);
  card.setData({ linkArrows: [3] });
  await card.ready;
  assert.ok(arrows.destroyed);
  assert.equal(alpha(card, 695, 340), 0, 'the disabled up arrow is clear');
  card.setData({ cardLayout: 'pendulum' });
  await card.ready;
  shines(100, 1320, 90, 68, .94);
  shines(1207, 1320, 90, 68, .36);
  // 灵摆纸底略微透出下方的卡图，数字上没有菱形高光。
  assert.ok(alpha(card, 145, 1440) < 16, 'the scale number stays clear');
});

test('HR adds a shifting spectrum to the shared polished silver on the border and artwork frame', () => {
  const w = 1394, h = 2031;
  const silver = polishedFrame(w, h, 'silver');
  const base = new Uint8ClampedArray(silver.count * 4);
  const film = makeFilm('hr', w, h);
  for (const [x, y] of [[1122.5, 22.5], [1232.5, 982.5]]) {
    const i = 4 * film.index(x, y, true, 0), j = 4 * silver.index(x, y);
    const phase = lightLane(x / w, y / h) - front;
    const difference = offset => {
      silver.illuminate(base, 0, phase + offset);
      film.illuminate(phase + offset);
      assert.equal(film.table[i + 3], 255);
      return [0, 1, 2].map(c => film.table[i + c] - base[j + c]);
    };
    assert.ok(difference(.5).every(delta => Math.abs(delta) <= 2));
    const green = difference(-.075), red = difference(.105);
    assert.ok(green[1] > green[0] + 30 && red[0] > red[1] + 40);
  }
});

test('HR shifts the artwork spectrum while retaining the metallic border and bare effect paper', async t => {
  const card = create(t, YugiohCard, { rarity: 'hr' });
  await card.ready;
  const film = setRarity(card);
  const sample = () => plate(card).context.getImageData(450, 640, 360, 80).data;
  const still = sample();
  film.paint(.4, 0);
  const later = sample();
  assert.ok(still.some((v, i) => i % 4 === 2 && Math.abs(v - later[i]) > 50));
  assert.equal(alpha(card, 25, 900), 255);
  assert.equal(alpha(card, 700, 1740), 0);
  film.paint(1, 0);
  assert.deepEqual(sample(), still);
});
