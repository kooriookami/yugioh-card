// 在实际 Leafer 节点上验证图谱坐标，包含同一实例反复切换资源的情况。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ImageManager } from 'leafer-unified';
import skia from 'skia-canvas';
import { FieldCenterCard, RushDuelCard, YugiohBackCard, YugiohCard, YugiohSeries2Card, fieldCenterBackgrounds } from '../../../packages/index.ts';
import { collectResources } from '../../../packages/src/card/resources.ts';
import { runtimePath } from './integration.mjs';

const resourcePath = fileURLToPath(new URL('../../../src/assets/yugioh-card/', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('../data/manifest.json', import.meta.url), 'utf8'));
const assets = new Map();
for (const row of [...manifest.assets, ...manifest.additional]) {
  const path = runtimePath(row.path);
  if (path) assets.set(path, row);
}

const attributes = ['earth', 'water', 'fire', 'wind', 'light', 'dark', 'divine'];
const icons = ['continuous', 'equip', 'field', 'quick-play', 'ritual', 'counter'];

function* faces(languages, frames) {
  for (const [index, attribute] of attributes.entries()) {
    const monsterFrame = frames[index % frames.length];
    for (const language of languages) {
      yield { language, cardLayout: 'monster', monsterFrame, attribute, cornerMark: 'laser' + (1 + index % 4) };
    }
  }
  for (const language of languages) {
    for (const cardLayout of ['spell', 'trap']) {
      for (const spellTrapIcon of icons) yield { language, cardLayout, spellTrapIcon };
    }
  }
}

function* modern() {
  const frames = ['normal', 'effect', 'ritual', 'fusion', 'synchro', 'xyz', 'token'];
  yield* faces(['sc', 'tc', 'jp', 'kr', 'en', 'astral'], frames);
  for (const copyrightLanguage of ['sc', 'jp', 'en']) {
    for (const monsterFrame of ['normal', 'xyz']) {
      for (const count of [12, 13]) {
        yield { language: 'sc', cardLayout: 'monster', monsterFrame, level: count, rank: count, copyrightLanguage };
      }
    }
  }
  for (const language of ['jp', 'astral']) {
    for (const linkArrows of [[1, 3, 5, 7], [2, 4, 6, 8]]) {
      yield { language, cardLayout: 'monster', monsterFrame: 'link', linkArrows };
    }
  }
  for (const frame of frames.slice(0, 6)) {
    yield { cardLayout: 'pendulum', pendulumFrame: frame + '-pendulum', level: 4, rank: 3, pendulumScale: 8 };
  }
  for (const stamp of ['20th', '25th', '10000']) yield { cardLayout: 'monster', monsterFrame: 'normal', stamp, attribute: '' };
  yield { stamp: '', parallel: 'millennium' };
  yield { parallel: '' };
}

function* series2() {
  yield* faces(['jp'], ['normal', 'effect', 'ritual', 'fusion', 'tormentor', 'sky-dragon', 'winged-dragon']);
  for (const level of [11, 12]) yield { cardLayout: 'monster', level, copyrightLanguage: 'jp' };
}

function* rush() {
  yield* faces(['jp', 'sc'], ['normal', 'effect', 'ritual', 'fusion']);
  yield { cardLayout: 'monster', maximumAtk: 4000, level: 10, showLegendMark: true, copyrightLanguage: 'jp' };
  yield { language: 'jp' };
  yield { copyrightLanguage: '' };
}

function* backs() {
  const gameLogos = ['ocg', 'tcg', 'rd', ''];
  for (const [i, backDesign] of ['normal', 'sky-dragon', 'tormentor', 'winged-dragon'].entries()) {
    yield { backDesign, gameLogo: gameLogos[i], showRegisteredMark: i % 2 === 0, showKonamiLogo: i < 3 };
  }
}

function* centers() {
  const languages = ['sc', 'tc', 'jp', 'en'];
  for (const [i, background] of fieldCenterBackgrounds.entries()) yield { language: languages[i % 4], background };
  for (const backLogo of ['normal', '20th']) yield { renderBackSide: true, backLogo, centerBackground: 'egypt-red' };
  yield { renderBackSide: false, background: 'silver' };
}

const cases = new Map([
  [YugiohCard, modern()], [YugiohSeries2Card, series2()], [RushDuelCard, rush()],
  [YugiohBackCard, backs()], [FieldCenterCard, centers()],
]);

const used = new Set();
const positioned = new Set();
function checkTarget(card, asset, node, slot) {
  const { data } = card;
  const variants = manifest.variants.filter(v => v.id === asset.id);
  let expected = asset;
  if (variants.length) {
    let variant = data.language;
    if (asset.key === 'level' || asset.key === 'rank') {
      const full = data[asset.key] === 13;
      const row = card instanceof YugiohSeries2Card ? (data.level === 12 ? 'series2full' : 'series2')
        : asset.key + (full ? '13' : '');
      variant = row + '-' + (slot + 1);
    } else if (card instanceof RushDuelCard && data.language === 'jp') variant += '-' + data.cardLayout;
    expected = variants.find(v => v.variant === variant);
    assert.ok(expected, asset.path + ' 缺少位置 ' + variant);
    positioned.add(expected);
  }
  const { x, y, width, height } = node.getBounds('box', 'local');
  assert.deepEqual([x, y, width, height], expected.new, asset.path + ' ' + (expected.variant ?? ''));
  used.add(asset);
}

function checkCard(card) {
  const { images } = collectResources(card);
  assert.ok(images.size);
  if (card instanceof RushDuelCard) {
    const jpCredit = [...images.keys()].some(url => url.endsWith('copyright-jp-white.svg'));
    assert.equal(jpCredit, card.data.copyrightLanguage === 'jp', 'Rush Duel 版权行按独立选项绘制');
  }
  let millennium = false;
  for (const [url, { targets }] of images) {
    const path = relative(resourcePath, url).split(sep).join('/');
    const asset = assets.get(path);
    assert.ok(asset, '图谱未选用 ' + path);
    if (asset.key === 'parallel-millennium') {
      // 闪膜纹样只取样，不创建具有落版坐标的图片节点。
      assert.equal(targets.length, 0);
      const image = ImageManager.get({ url });
      try {
        assert.deepEqual([0, 0, image.view.width, image.view.height], asset.viewBox, path);
      } finally {
        ImageManager.recycle(image);
      }
      millennium = true;
      used.add(asset);
      continue;
    }
    targets.forEach(({ node }, i) => checkTarget(card, asset, node, i));
  }
  assert.equal(millennium, card instanceof YugiohCard && card.data.parallel === 'millennium');
  if (card instanceof FieldCenterCard) {
    const mask = card.artworkNode.parent.children[0];
    assert.equal(mask.mask, 'path');
    assert.equal(mask.path, manifest.standard.fieldCenterPSD.opening, '场地中心卡开口');
  }
  if (card.artworkNode) {
    const frame = card.data.cardLayout === 'pendulum' ? '灵摆'
      : card instanceof YugiohCard ? '现代 OCG' : card instanceof RushDuelCard ? 'Rush Duel'
      : card instanceof FieldCenterCard ? '场地中心卡' : '第 2 期';
    const { x, y, width, height } = card.artworkNode;
    const box = manifest.artwork.find(a => a.name === '插画底图' && a.layout === frame);
    assert.deepEqual([x, y, width, height], box.new, frame + '插画取景');
  }
}

assert.deepEqual(fieldCenterBackgrounds, manifest.standard.fieldCenterPSD.backgrounds.map(b => b.key));
for (const [Card, steps] of cases) {
  const card = new Card({ skia, resourcePath, data: { renderScale: 0.15 } });
  let count = 0;
  try {
    await card.ready;
    for (const patch of steps) {
      card.setData(patch);
      await card.ready;
      checkCard(card);
      count++;
    }
    console.log(card.tag, count, '次布局');
  } finally {
    card.leafer.destroy(true);
  }
}
assert.deepEqual([...assets.values()].filter(row => !used.has(row)).map(row => row.path), []);
assert.deepEqual(manifest.variants.filter(v => !positioned.has(v)).map(v => [v.id, v.variant]), []);
console.log('实际绘制覆盖', used.size, '件素材、', positioned.size, '组条件位置');
