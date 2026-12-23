import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import skia from 'skia-canvas';
import { resolveNameFinish, RushDuelCard, YugiohCard, YugiohSeries2Card } from '../../../index.ts';
import { foilFinishes, prepareFoil } from '../foil.ts';
import { lightProgress } from '../light.ts';

const resourcePath = path.resolve('src/assets/yugioh-card');
const create = (t, Card, data) => {
  const card = new Card({ skia, resourcePath, data });
  t.after(() => card.leafer.destroy(true));
  return card;
};
const capture = async card => {
  const { data, error } = await card.leafer.export('png', {
    screenshot: { x: 50, y: 48, width: 1290, height: 250 }, blob: true,
  });
  assert.ifError(error);
  return data;
};
const geometry = title => title.flatItemList.map(({ ruby, rt }) => ({
  line: ruby.line,
  width: ruby.width,
  main: ruby.rubyNode.getBounds('box', 'world'),
  reading: rt.rtNode?.getBounds('box', 'world'),
}));
const layer = title => title.group.children.find(child => child.tag === 'Canvas');

test('only an explicit foil finish selects a material, independently of rarity and name color', () => {
  for (const rarity of ['', 'sr', 'dt', 'hr', 'ur', 'gr', 'rr', 'ser', 'pser', 'gser']) {
    assert.equal(resolveNameFinish({ rarity }), '');
    assert.equal(resolveNameFinish({ rarity, nameFinish: '', nameColor: '#123' }), '');
    assert.equal(resolveNameFinish({ rarity, nameFinish: 'silver-prism', nameColor: '#123' }), 'silver-prism');
  }
  assert.equal(resolveNameFinish({ nameFinish: 'unknown' }), '');
});

test('clearing the finish restores the custom color or the current frame color regardless of rarity', async t => {
  const card = create(t, YugiohCard, { name: '青眼白龙', rarity: 'pser' });
  await card.ready;
  assert.equal(card.data.nameFinish, '');
  assert.equal(card.nameNode.color, 'black');
  assert.equal(layer(card.nameNode), undefined);
  const update = async patch => {
    card.setData(patch);
    await card.ready;
  };
  await update({ nameColor: '#314159' });
  const colored = await capture(card);
  await update({ nameFinish: 'silver-prism' });
  const silver = await capture(card);
  assert.ok(layer(card.nameNode));
  assert.ok(!silver.equals(colored));
  await update({ nameColor: '#112233' });
  assert.ok((await capture(card)).equals(silver));
  await update({ nameFinish: '' });
  assert.equal(layer(card.nameNode), undefined);
  assert.equal(card.nameNode.color, '#112233');
  await update({ nameColor: '#314159' });
  assert.ok((await capture(card)).equals(colored));
  await update({ rarity: 'ur', nameColor: '', monsterFrame: 'xyz' });
  assert.equal(card.nameNode.color, 'white');
  assert.equal(layer(card.nameNode), undefined);
  await update({ nameFinish: 'gold' });
  const foil = layer(card.nameNode);
  assert.ok(foil);
  await update({ rarity: '' });
  assert.equal(layer(card.nameNode), foil);
  await update({ nameFinish: '' });
  assert.equal(card.nameNode.color, 'white');
  assert.equal(layer(card.nameNode), undefined);
});

test('the shared light advances uniformly through consecutive cycles', () => {
  for (const elapsed of [0, 4000, 8000]) {
    assert.deepEqual([0, 1000, 2000, 3000].map(ms => lightProgress(elapsed + ms)), [0, 0.25, 0.5, 0.75]);
  }
});

test('prism facets peak at staggered times as the continuous highlight passes', () => {
  const width = 192, height = 34;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 8; y < height - 8; y++) {
    for (let x = 8; x < width - 8; x++) data[(y * width + x) * 4 + 3] = 255;
  }
  const paint = prepareFoil({ data, width, height }, 1, 0, 40, false);
  for (const mode of ['silver-prism', 'gold-prism', 'red-prism']) {
    // 在同一条横笔画上每隔 4 个像素采样，区分整行亮度和单个切面的峰值。
    const peaks = Array.from({ length: 40 }, () => ({ value: -1, frame: 0 }));
    const frames = 32;
    const levels = Array.from({ length: frames }, (_, frame) => {
      paint(mode, frame / frames, 1);
      let sum = 0;
      peaks.forEach((peak, i) => {
        const k = (17 * width + 16 + 4 * i) * 4;
        const value = (data[k] + data[k + 1] + data[k + 2]) / 3;
        if (value > peak.value) {
          peak.value = value;
          peak.frame = frame;
        }
        sum += value;
      });
      return sum / peaks.length;
    });
    const crest = levels.indexOf(Math.max(...levels));
    assert.ok(levels[crest] - Math.min(...levels) > 80, `${mode} needs a visible light and dark band`);
    const nearby = peaks.filter(({ frame }) => {
      const gap = Math.abs(frame - crest);
      return Math.min(gap, frames - gap) <= frames / 8;
    });
    assert.ok(nearby.length >= peaks.length * 0.9, `${mode} sparkles should follow the band`);
    assert.ok(new Set(nearby.map(peak => peak.frame)).size >= 4, `${mode} facets should flash separately`);
  }
});

test('the reflected band travels in one direction across the loop boundary on every foil', () => {
  const width = 220, height = 120;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 8; y < height - 8; y++) {
    for (let x = 8; x < width - 8; x++) data[(y * width + x) * 4 + 3] = 255;
  }
  const paint = prepareFoil({ data, width, height }, 1, 40, 4, false);
  // 在一个光带间距内按行累加亮度。用圆周均值跟踪主高光，避免单个切面的闪烁影响方向。
  const bandAngle = () => {
    let cos = 0, sin = 0;
    for (let y = 0; y < 97; y++) {
      let brightness = 0;
      for (let x = 12; x < width - 12; x++) {
        const i = ((y + 12) * width + x) * 4;
        brightness += data[i] + data[i + 1] + data[i + 2];
      }
      const angle = 2 * Math.PI * y / 97;
      cos += brightness * Math.cos(angle);
      sin += brightness * Math.sin(angle);
    }
    return Math.atan2(sin, cos);
  };
  for (const mode of foilFinishes) {
    paint(mode, 0, 0);
    const still = data.slice();
    paint(mode, 0);
    const front = data.slice();
    assert.equal(front.every((value, i) => value === still[i]), !mode.endsWith('-prism'));
    let previous = bandAngle();
    for (let time = 250; time <= 4250; time += 250) {
      paint(mode, lightProgress(time));
      const next = bandAngle();
      const advance = (next - previous + 2 * Math.PI) % (2 * Math.PI);
      assert.ok(advance > 0 && advance < Math.PI / 2, `${mode} at ${time} ms`);
      previous = next;
    }
    // 直接比较材质函数在周期两端的像素，绕过时钟的取模。
    paint(mode, 1);
    assert.deepEqual(data, front);
  }
});

test('the solid stroke inside a translucent fringe supplies the entire outline on both sides of 眼', () => {
  const width = 72, height = 64;
  for (const fringe of [0, 1, 45, 128, 254]) {
    const data = new Uint8ClampedArray(width * height * 4);
    const pixel = (x, y) => (y * width + x) * 4;
    for (let y = 12; y < 52; y++) {
      for (let x = 30; x <= 40; x++) data[pixel(x, y) + 3] = 255;
      for (const x of [29, 41]) data[pixel(x, y) + 3] = fringe;
    }
    const render = prepareFoil({ data, width, height }, 2, 0, 0, false);
    render('silver-prism', 0);
    const front = data.slice();
    for (const progress of [0.25, 0.5, 0.75, 0]) {
      render('silver-prism', progress);
      assert.equal(data.every((value, i) => value === front[i]), progress === 0);
      for (const x of [27, 28, 42, 43]) {
        const start = pixel(x, 30);
        assert.deepEqual([...data.slice(start, start + 4)], [13, 16, 19, 207]);
      }
      assert.equal(data[pixel(20, 30) + 3], 0);
    }
  }
});

test('all finishes share the positioned Japanese base glyphs and preserve readings and surrounding pixels', async t => {
  const card = create(t, YugiohCard, {
    language: 'jp', name: '[白(しろ)]き[幻(げん)][獣(じゅう)]－[青眼の白龍(ブルーアイズ・ホワイト・ドラゴン)]',
    nameTextAlign: 'right', nameColor: '#482913', attribute: 'light',
  });
  await card.ready;
  const title = card.nameNode;
  const before = geometry(title);
  const group = title.group;
  const ink = await capture(card);
  const rgba = async png => {
    const image = await skia.loadImage(png);
    const ctx = new skia.Canvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height).data;
  };
  const original = await rgba(ink);
  const versions = [ink];
  let surface;
  for (const nameFinish of ['silver', 'gold', 'silver-prism', 'gold-prism', 'red-prism']) {
    card.setData({ nameFinish, animateLight: true });
    await card.ready;
    surface ??= layer(title);
    assert.ok(surface);
    assert.equal(title.group, group);
    assert.equal(layer(title), surface);
    assert.deepEqual(geometry(title), before);
    const png = await capture(card);
    assert.ok(versions.every(previous => !previous.equals(png)));
    versions.push(png);
    const pixels = await rgba(png);
    // Up to y = 112 the strip includes the reading, with no base glyphs.
    assert.deepEqual(pixels.subarray(0, 64 * 1290 * 4), original.subarray(0, 64 * 1290 * 4));
    card.setData({ animateLight: false });
    await card.ready;
    assert.equal(layer(title), surface);
    assert.ok((await capture(card)).equals(png), 'Node uses the same static light with animation enabled or disabled');
  }
  card.setData({ nameFinish: '' });
  await card.ready;
  assert.equal(layer(title), undefined);
  assert.ok(surface.destroyed);
  assert.ok((await capture(card)).equals(ink));
});

test('real Skia exports update across all front layouts and discard stale masks', async t => {
  for (const Card of [YugiohCard, YugiohSeries2Card, RushDuelCard]) {
    const card = create(t, Card, { language: 'jp', name: '[青眼の白龍(ブルーアイズ・ホワイト・ドラゴン)]', nameFinish: 'silver-prism' });
    await card.ready;
    const title = card.nameNode;
    const first = layer(title);
    const prism = await capture(card);
    card.setData({ nameFinish: '' });
    await card.ready;
    assert.ok(first.destroyed);
    assert.ok(!(await capture(card)).equals(prism));
    card.setData({ nameFinish: 'silver-prism' });
    await card.ready;
    assert.ok((await capture(card)).equals(prism));
    const second = layer(title);
    card.setData({ name: '黒魔術師', attribute: '' });
    await card.ready;
    assert.ok(second.destroyed && layer(title));
    card.setData({ name: '' });
    await card.ready;
    assert.equal(layer(title), undefined);
    card.setData({ name: '眼', nameFinish: '' });
    await card.ready;
    assert.equal(title.rubyList[0].text, '眼');
    assert.equal(layer(title), undefined);
  }
});
