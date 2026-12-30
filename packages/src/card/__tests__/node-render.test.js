import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Canvas, Platform, Resource, useCanvas } from 'leafer-unified';
import skia from 'skia-canvas';
import { YugiohCard, RushDuelCard, YugiohBackCard, FieldCenterCard, YugiohSeries2Card } from '../../../index.ts';
import { collectResources } from '../resources.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';

const resourcePath = path.resolve('src/assets/yugioh-card');
const photo = path.resolve('src/assets/image/blue-eyes.jpg');
useCanvas('skia', skia);
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };

const makeCard = (t, Card, data = {}, images) => {
  const card = new Card({ resourcePath, skia, data: { renderScale: 0.12, ...data } });
  images?.install();
  t.after(() => card.leafer.destroy(true));
  return card;
};

const controlImages = t => {
  const load = Platform.origin.loadImage;
  const requests = new Map();
  const controlled = async (url, ...args) => {
    if (!url.startsWith('ready-test:')) return load(url, ...args);
    let request = requests.get(url);
    if (!request) requests.set(url, request = { started: deferred(), gate: deferred(), calls: 0 });
    request.calls++;
    request.started.resolve();
    await request.gate.promise;
    return load(photo, ...args);
  };
  const requestFor = url => {
    let request = requests.get(url);
    if (!request) requests.set(url, request = { started: deferred(), gate: deferred(), calls: 0 });
    return request;
  };
  requestFor.install = () => t.mock.method(Platform.origin, 'loadImage', controlled);
  return requestFor;
};

test('all five card classes complete unchanged updates and export real assets', async t => {
  for (const Card of [YugiohCard, RushDuelCard, YugiohBackCard, FieldCenterCard, YugiohSeries2Card]) {
    await t.test(Card.name, async t => {
      const card = makeCard(t, Card, { name: '[青眼(ブルーアイズ)]', cardText: 'A real font measurement and image export.', artwork: photo });
      assert.equal(card.ready instanceof Promise, true);
      await card.ready;
      for (const data of [{}, { ...card.data }]) {
        const previous = card.ready;
        card.setData(data);
        assert.notEqual(card.ready, previous, 'unchanged updates create a new readiness promise');
        await card.ready;
      }
      assert.equal(card.leafer.imageReady, true);
      const result = await card.leafer.export('png', { screenshot: true });
      assert.match(result.data, /^data:image\/png;base64,/);
      const image = await skia.loadImage(result.data);
      assert.ok(image.width > 100 && image.height > 100);
      if (Card === YugiohBackCard || Card === FieldCenterCard) assert.equal(card._readiness.fonts, null);
    });
  }
});

function inkReader(t) {
  const sheet = new Canvas({ width: 1394, height: 2031, pixelRatio: 1 });
  t.after(() => sheet.destroy());

  // Measure the ink independently. Nominal line boxes exclude the readings above them.
  return node => {
    const ctx = sheet.context;
    ctx.clearRect(0, 0, 1394, 2031);
    ctx.save();
    sheet.draw(node, { x: node.x, y: node.y });
    ctx.restore();
    const pixels = ctx.getImageData(0, 1200, 1394, 760).data;
    let first = 1960, last = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 36) continue;
      const y = 1200 + Math.floor(i / (1394 * 4));
      first = Math.min(first, y);
      last = y;
    }
    assert.ok(first < last);
    return { first, last };
  };
}

test('custom ruby stays inside the pendulum and series 2 text fields at full line count', async t => {
  const ink = inkReader(t);
  const line = 'このカード[名(めい)]の[効(こう)][果(か)]は１ターンに１[度(ど)]しか[使(し)][用(よう)]できない。';
  for (const Card of [YugiohCard, YugiohSeries2Card]) {
    const modern = Card === YugiohCard;
    const card = makeCard(t, Card, {
      language: 'jp', renderScale: 1, monsterTypeLine: 'ドラゴン[族(ぞく)]／[効(こう)][果(か)]',
      cardText: line.repeat(modern ? 8 : 3),
      ...(modern ? { cardLayout: 'pendulum', pendulumEffect: line.repeat(8) } : {}),
    });
    await card.ready;
    for (const textStylePreset of modern ? ['', 'custom1', 'custom2'] : ['custom1', 'custom2']) {
      card.setData({ textStylePreset });
      await card.ready;
      const type = ink(card.monsterTypeLineNode);
      const body = ink(card.cardTextNode);
      assert.ok(type.first >= (modern ? 1517 : 1676));
      assert.ok(body.first > type.last);
      assert.ok(body.last >= (modern ? 1810 : 1870) && body.last < (modern ? 1845 : 1910));
      if (modern) {
        const upper = ink(card.pendulumEffectNode);
        assert.ok(upper.first >= 1277 && upper.last >= 1470 && upper.last < 1505);
      }
    }
  }
});

test('deep final glyphs use the leading without moving the first row or separating readings', async t => {
  const ink = inkReader(t);
  const six = Array(6).fill('[高(たか)]').join('\n');
  const card = makeCard(t, YugiohCard, { language: 'jp', renderScale: 1, monsterTypeLine: 'ドラゴン族', cardText: six });
  await card.ready;
  const body = card.cardTextNode;
  const step = body.getLineHeight();
  const readings = () => body.flatItemList.filter(item => item.rt.rtNode);
  assert.equal(readings().at(-1).ruby.rubyNode.y, 5 * step);
  card.setData({ cardText: six + '_|' });
  await card.ready;
  assert.equal(body.currentLine, 5);
  const adjusted = readings()[1].ruby.rubyNode.y;
  assert.ok(adjusted < step && adjusted > body.fontSize);
  for (const [i, { ruby, rt }] of readings().entries()) {
    assert.ok(Math.abs(ruby.rubyNode.y - i * adjusted) < 1e-6);
    assert.equal(rt.rtNode.y, ruby.rubyNode.y + body.rtOffsetY);
  }
  assert.ok(ink(body).last < 1845 - 1);
  card.setData({ cardText: six });
  await card.ready;
  assert.equal(readings().at(-1).ruby.rubyNode.y, 5 * step);
});

test('modern text areas retain their default line counts across languages and presets', async t => {
  const card = makeCard(t, YugiohCard, { monsterFrame: 'effect', monsterTypeLine: 'A', cardText: '9', pendulumEffect: '9' });
  const capacity = node => Math.floor(node.getHeightLimit() / node.getLineHeight());
  for (const style of ['jp', 'en', 'sc', 'tc', 'kr', 'astral', 'custom1', 'custom2']) {
    const custom = style.startsWith('custom');
    card.setData({ language: custom ? 'jp' : style, textStylePreset: custom ? style : '', cardLayout: 'pendulum' });
    await card.ready;
    assert.equal(capacity(card.cardTextNode), 6, style);
    assert.equal(capacity(card.pendulumEffectNode), 5, style);
    card.setData({ cardLayout: 'spell' });
    await card.ready;
    assert.equal(capacity(card.cardTextNode), 8, style);
  }
});

test('field center clips artwork to the notched opening and switches only the active SVG layers', async t => {
  const swatch = new skia.Canvas(20, 24);
  const paint = swatch.getContext('2d');
  paint.fillStyle = '#ff00ff';
  paint.fillRect(0, 0, 20, 24);
  const artwork = await swatch.toDataURL('png');
  const card = makeCard(t, FieldCenterCard, { artwork, renderScale: 0.25 });
  const active = () => [...collectResources(card).images.keys()].map(url => url === artwork ? 'artwork' : path.basename(url)).sort();
  const capture = async () => {
    await card.ready;
    const result = await card.leafer.export('png', { screenshot: true, blob: true });
    assert.ifError(result.error);
    const img = await skia.loadImage(result.data);
    const ctx = new skia.Canvas(img.width, img.height).getContext('2d');
    ctx.drawImage(img, 0, 0);
    return (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
  };
  const face = await capture();
  assert.deepEqual(active(), ['artwork', 'card-background.svg', 'card-mask-sc.svg']);
  const pink = [255, 0, 255, 255];
  assert.deepEqual(face(187, 56), pink);
  assert.deepEqual(face(188, 200), pink);
  assert.notDeepEqual(face(187, 29), pink, 'top notch');
  assert.notDeepEqual(face(28, 234), pink, 'side lettering');

  card.setData({ renderBackSide: true, background: 'egypt-purple' });
  const normal = await capture();
  assert.deepEqual(active(), ['card-background-egypt-orange.svg', 'card-background-egypt-purple.svg', 'crest.svg', 'frame-edge.svg', 'medallion.svg']);
  card.setData({ backLogo: '20th', centerBackground: 'line-red' });
  const anniversary = await capture();
  assert.deepEqual(active(), ['card-background-egypt-purple.svg', 'card-background-line-red.svg', 'crest-20th.svg', 'frame-edge.svg', 'medallion.svg']);
  assert.deepEqual(normal(187, 29), anniversary(187, 29));
  assert.notDeepEqual(normal(187, 56), anniversary(187, 56));
  assert.notDeepEqual(normal(186, 259), anniversary(186, 259));

  for (const language of ['tc', 'jp', 'en']) {
    card.setData({ renderBackSide: false, language });
    await card.ready;
    assert.deepEqual(active(), ['artwork', 'card-background-egypt-purple.svg', `card-mask-${language}.svg`]);
  }
  assert.deepEqual((await capture())(188, 200), pink);
});

test('only modern Japanese copyright artwork uses the extended right edge in both colors', async t => {
  const card = makeCard(t, YugiohCard, { language: 'sc' });
  for (const [copyrightLanguage, monsterFrame, color, right, top] of [
    ['jp', 'normal', 'black', 1259, 1939],
    ['jp', 'xyz', 'white', 1259, 1939],
    ['sc', 'xyz', 'white', 1256, 1938],
    ['en', 'normal', 'black', 1256, 1941],
  ]) {
    card.setData({ copyrightLanguage, monsterFrame });
    await card.ready;
    const mark = card.copyrightMarkNode;
    assert.equal(path.basename(mark.url), `copyright-${copyrightLanguage}-${color}.svg`);
    const { x, y, width } = mark.getBounds('box', 'local');
    assert.deepEqual([x + width, y], [right, top]);
  }

  const series2 = makeCard(t, YugiohSeries2Card, { copyrightLanguage: 'jp' });
  await series2.ready;
  const { x, y, width } = series2.copyrightMarkNode.getBounds('box', 'local');
  assert.deepEqual([x + width, y], [1242, 1942]);
});

test('Rush Duel copyright is opt-in and independent of card language', async t => {
  const card = makeCard(t, RushDuelCard, { language: 'jp', renderScale: 1 });
  const area = [76, 1915, 449, 32];
  const check = async visible => {
    await card.ready;
    const { images } = collectResources(card);
    assert.equal(images.has(`${card.baseImage}/copyright-jp-white.svg`), visible);
    if (visible) {
      const { x, y, width, height } = card.copyrightMarkNode.getBounds('box', 'local');
      assert.deepEqual([x, y, width, height], area);
    }
    const pixels = card.leafer.canvas.context.getImageData(...area).data;
    assert.equal(pixels.some((v, i) => i % 4 !== 3 && v > 128), visible);
  };
  assert.equal(card.data.copyrightLanguage, '');
  await check(false);
  card.setData({ copyrightLanguage: 'jp' });
  await check(true);
  card.setData({ language: 'sc', cardLayout: 'trap' });
  await check(true);
  card.setData({ copyrightLanguage: '' });
  await check(false);
  card.setData({ language: 'jp' });
  await check(false);
});

test('Series 2 equip spells share the standard spell and trap icon layout', async t => {
  const card = makeCard(t, YugiohSeries2Card, { cardLayout: 'spell', spellTrapIcon: 'equip' });
  await card.ready;
  const [bracket, icon, label] = card.spellTrapLabelNode.children;
  const checkIcon = () => {
    assert.equal(icon.visible, true);
    assert.deepEqual([icon.x, icon.y], [1118, 314]);
    assert.ok(label.x + label.bounds.width <= icon.x + 0.5);
    assert.ok(icon.x + icon.width <= bracket.x);
  };
  checkIcon();
  const bracketX = bracket.x;
  card.setData({ spellTrapIcon: '' });
  await card.ready;
  assert.equal(icon.visible, false);
  assert.equal(bracket.x, bracketX - 6);
  card.setData({ cardLayout: 'trap', spellTrapIcon: 'continuous' });
  await card.ready;
  checkIcon();
  assert.equal(bracket.x, bracketX);
});

test('partial updates keep unset fields and accept explicit falsy values', async t => {
  const card = makeCard(t, YugiohCard, { language: 'en', cardText: 'Previous text', atk: 2500, showBattleStats: true });
  await card.ready;
  card.setData({ language: undefined, renderScale: undefined, atk: 0, showBattleStats: false, cardText: '' });
  await card.ready;
  assert.equal(card.data.language, 'en');
  assert.equal(card.data.renderScale, 0.12);
  assert.equal(card.data.atk, 0);
  assert.equal(card.data.showBattleStats, false);
  assert.equal(card.cardTextNode.text, '');
});

test('the four straight Link Arrows share the one-pixel inner frame line in both states', async t => {
  const card = makeCard(t, YugiohCard, { monsterFrame: 'link', renderScale: 1, artwork: '' });
  await card.ready;
  for (const linkArrows of [[], [1, 3, 5, 7]]) {
    card.setData({ linkArrows });
    await card.ready;
    const ctx = card.leafer.canvas.context;
    const blue = (x, y) => ctx.getImageData(x, y, 1, 1).data[2];
    // 在底边中点、两端内侧和三角形外分别沿法线穿过 1052 × 1052 的可见开口。
    for (const [x, y, dx, dy] of [[697, 375, 0, 1], [1223, 902, -1, 0], [697, 1428, 0, -1], [170, 902, 1, 0]]) {
      for (const offset of [-160, -91, 0, 91, 160]) {
        const u = x + offset * dy, v = y - offset * dx;
        assert.ok(blue(u, v) < 40, 'inner frame line');
        assert.ok(blue(u - dx, v - dy) > 80, 'no second dark line');
        assert.equal(blue(u + dx, v + dy), 255, 'artwork remains unobstructed');
      }
    }
  }
});

test('the displayed link rating counts exactly the rendered arrows', async t => {
  const card = makeCard(t, YugiohCard, { cardLayout: 'monster', monsterFrame: 'link', linkArrows: [1, 3, 5] });
  const arrows = () => card.linkArrowsNode.children.filter(arrow => arrow.url.endsWith('-on.svg'));
  await card.ready;
  assert.equal(arrows().length, 3);
  assert.equal(Number(card.battleStatsNode.children[3].text), 3);

  card.setData({ linkArrows: [1, 1, 9, 2.5, 0, '3'] });
  await card.ready;
  assert.equal(arrows().length, 1);
  assert.match(arrows()[0].url, /arrow-up-on\.svg$/);
  assert.equal(Number(card.battleStatsNode.children[3].text), 1);
});

test('Astral cards render numeric stats and link ratings as full-width digits', async t => {
  const card = makeCard(t, YugiohCard, { language: 'astral', atk: 3000, def: 2500 });
  await card.ready;
  assert.equal(card.battleStatsNode.children[1].text, '３０００');
  assert.equal(card.battleStatsNode.children[2].text, '２５００');

  card.setData({ monsterFrame: 'link', linkArrows: [1, 3, 5] });
  await card.ready;
  assert.equal(card.battleStatsNode.children[3].text, '３');
});

test('all three front card classes support the four main text alignments', async t => {
  for (const Card of [YugiohCard, RushDuelCard, YugiohSeries2Card]) {
    await t.test(Card.name, async t => {
      const card = makeCard(t, Card, { language: 'jp', cardText: '[魔(ま)]法\n日' });
      await card.ready;
      assert.equal(card.cardTextNode.textAlign, 'justify');
      const finalLineX = [];
      for (const cardTextAlign of ['left', 'center', 'right']) {
        card.setData({ cardTextAlign, compressCardTextSegments: [2] });
        await card.ready;
        assert.equal(card.cardTextNode.textAlign, cardTextAlign);
        assert.deepEqual(card.cardTextNode.compressSegments, [2]);
        finalLineX.push(card.cardTextNode.rubyList.at(-1).rubyNode.x);
      }
      assert.ok(finalLineX[0] < finalLineX[1] && finalLineX[1] < finalLineX[2]);
      card.setData({ cardTextAlign: 'justify', compressCardTextSegments: [] });
      await card.ready;
      assert.equal(card.cardTextNode.textAlign, 'justify');
      assert.deepEqual(card.cardTextNode.compressSegments, []);
    });
  }
});

test('initial draw failures release their font subscription and Leafer without affecting another card', async t => {
  const fonts = getNodeFontResource(`${resourcePath}/yugioh/font`, skia);
  const subscribe = fonts.subscribe;
  let subscriptions = 0;
  t.mock.method(fonts, 'subscribe', callback => {
    subscriptions++;
    const unsubscribe = subscribe(callback);
    return () => { subscriptions--; unsubscribe(); };
  });
  const sibling = makeCard(t, YugiohCard, { artwork: photo });
  await sibling.ready;
  assert.equal(subscriptions, 1);
  let partial;
  class InvalidCard extends YugiohCard {
    initLeafer() { super.initLeafer(); partial = this; }
  }
  t.after(() => partial?.leafer.destroy(true));
  let originalError;
  assert.throws(() => new InvalidCard({ resourcePath, skia, data: { language: 'unsupported-language' } }), error => {
    originalError = error;
    return error instanceof TypeError;
  });
  await assert.rejects(partial.ready, error => error === originalError);
  assert.equal(partial._readiness.disposed, true);
  assert.equal(partial.leafer.destroyed, true);
  assert.equal(partial.leafer.children?.length ?? 0, 0);
  assert.equal(partial._readiness.images.records.size, 0);
  assert.equal(subscriptions, 1, 'only the surviving card retains a font subscription');
  assert.equal(getNodeFontResource(`${resourcePath}/yugioh/font`, skia), fonts);
  sibling.setData({ name: 'Still usable' });
  await sibling.ready;
  assert.equal(sibling.nameNode.text, 'Still usable');
});

test('initial resource tracking failures release acquired image references even after draw succeeds', async t => {
  const background = `${resourcePath}/field-center/image/card-background.svg`;
  const previousUse = Resource.get(background)?.use ?? 0;
  const originalError = new Error('Initial resource tracking failed');
  let partial;
  let acquired;
  class InvalidCard extends FieldCenterCard {
    initLeafer() {
      super.initLeafer();
      partial = this;
      const images = this._readiness.images;
      const sync = images.sync.bind(images);
      images.sync = (...args) => {
        sync(...args);
        acquired = images.records.get(background).image;
        throw originalError;
      };
    }
  }
  t.after(() => partial?.leafer.destroy(true));
  assert.throws(() => new InvalidCard({ resourcePath, skia, data: { artwork: photo } }), error => error === originalError);
  await assert.rejects(partial.ready, error => error === originalError);
  assert.equal(partial._readiness.hasDrawn, true);
  assert.equal(partial._readiness.disposed, true);
  assert.equal(partial.leafer.destroyed, true);
  assert.equal(partial._readiness.images.records.size, 0);
  assert.equal(acquired.use, previousUse);
});

test('later draw failures keep the existing card and resources available for retry', async t => {
  const card = makeCard(t, YugiohCard, { artwork: photo });
  await card.ready;
  const leafer = card.leafer;
  const image = card._readiness.images.records.get(photo);
  let originalError;
  assert.throws(() => card.setData({ language: 'unsupported-language' }), error => {
    originalError = error;
    return error instanceof TypeError;
  });
  await assert.rejects(card.ready, error => error === originalError);
  assert.equal(card._readiness.disposed, false);
  assert.notEqual(leafer.destroyed, true);
  assert.equal(card._readiness.images.records.get(photo), image);
  const failed = card.ready;
  card.setData({ language: 'sc', name: 'Recovered after draw failure' });
  assert.notEqual(card.ready, failed);
  await card.ready;
  assert.equal(card.leafer, leafer);
  assert.equal(card.nameNode.text, 'Recovered after draw failure');
});

test('delayed images keep readiness pending and obsolete A cannot replace image B', async t => {
  const request = controlImages(t);
  const a = request('ready-test:obsolete-a');
  const b = request('ready-test:current-b');
  const card = makeCard(t, FieldCenterCard, { artwork: 'ready-test:obsolete-a' }, request);
  const ready = card.ready;
  await a.started.promise;
  card.setData({ artwork: 'ready-test:current-b' });
  // 引擎可能先结束唯一运行中的 A 才启动 B；A 此时已失效，其失败不能影响新画面。
  a.gate.reject(new Error('obsolete A failed'));
  await b.started.promise;
  assert.equal(card.artworkNode.fill.url, 'ready-test:current-b');
  assert.equal(card.ready, ready);
  let completed = false;
  ready.then(() => { completed = true; });
  await flush();
  assert.equal(completed, false);
  b.gate.resolve();
  await ready;
  assert.equal(card.artworkNode.fill.url, 'ready-test:current-b');
  assert.equal(a.calls, 1);
  assert.equal(b.calls, 1);
  const result = await card.leafer.export('png', { screenshot: true });
  assert.ok(result.data.length > 1000);
});

test('required image errors reject readiness and the same URL can be retried by setData', async t => {
  const request = controlImages(t);
  const failed = request('ready-test:retry-image');
  const card = makeCard(t, FieldCenterCard, { artwork: 'ready-test:retry-image' }, request);
  const first = card.ready;
  await failed.started.promise;
  failed.gate.reject(new Error('first request failed'));
  await assert.rejects(first, { code: 'RESOURCE_FAILED', resourceType: 'image', resource: 'ready-test:retry-image' });
  failed.gate = deferred();
  card.setData({});
  assert.notEqual(card.ready, first);
  failed.gate.resolve();
  await card.ready;
  assert.equal(failed.calls, 2);
  const result = await card.leafer.export('png', { screenshot: true });
  assert.ok(result.data.length > 1000);
});

test('destroying one card nodes shared loading alive for another and does not leak rejection', async t => {
  const request = controlImages(t);
  const image = request('ready-test:shared-destroy');
  const a = makeCard(t, FieldCenterCard, { artwork: 'ready-test:shared-destroy' }, request);
  const b = makeCard(t, FieldCenterCard, { artwork: 'ready-test:shared-destroy' }, request);
  await image.started.promise;
  const destroyed = a.ready;
  a.leafer.destroy(true);
  await assert.rejects(destroyed, { code: 'CARD_DESTROYED' });
  image.gate.resolve();
  await b.ready;
  assert.equal(image.calls, 1);
  assert.throws(() => a.setData({}), { code: 'CARD_DESTROYED' });
  // 故意不读取这个实例的 ready：Node 测试运行器会把未处理拒绝视为失败。
  const ignored = makeCard(t, FieldCenterCard);
  ignored.leafer.destroy(true);
  await flush();
});

test('a different card failure in the global resource queue does not poison this card', async t => {
  const request = controlImages(t);
  const bad = request('ready-test:other-card-fails');
  const a = makeCard(t, FieldCenterCard, { artwork: photo });
  const b = makeCard(t, FieldCenterCard, { artwork: 'ready-test:other-card-fails' }, request);
  await bad.started.promise;
  bad.gate.reject(new Error('other card failed'));
  await assert.rejects(b.ready, { code: 'RESOURCE_FAILED' });
  await a.ready;
  assert.equal(a.leafer.imageReady, true);
});

test('cleaning up a previously failed card cannot remove another card retry callback', async t => {
  const request = controlImages(t);
  const image = request('ready-test:shared-retry-cleanup');
  const a = makeCard(t, FieldCenterCard, { artwork: 'ready-test:shared-retry-cleanup' }, request);
  await image.started.promise;
  image.gate.reject(new Error('shared image failed'));
  await assert.rejects(a.ready, { code: 'RESOURCE_FAILED' });
  image.gate = deferred();
  image.started = deferred();
  const b = makeCard(t, FieldCenterCard, { artwork: 'ready-test:shared-retry-cleanup' }, request);
  await image.started.promise;
  a.leafer.destroy(true);
  image.gate.resolve();
  await b.ready;
  assert.equal(image.calls, 2);
});
