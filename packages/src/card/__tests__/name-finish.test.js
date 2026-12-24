import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import skia from 'skia-canvas';
import { resolveNameFinish, RushDuelCard, YugiohCard, YugiohSeries2Card } from '../../../index.ts';
import { prepareFoil } from '../foil.ts';
import { lightFrame, lightProgress } from '../light.ts';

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

test('light follows browser frames up to 120 fps without changing the four-second period', () => {
  for (const hz of [30, 60, 75, 90, 120, 144, 165, 240]) {
    let paints = 0, last = 0;
    for (let i = 1; i <= 4 * hz; i++) {
      const now = Math.round(i * 10000 / hz) / 10;
      if (lightFrame(now) === lightFrame(last)) continue;
      paints++;
      last = now;
      if (i % hz === 0) assert.equal(lightProgress(now), (i / hz % 4) / 4);
    }
    assert.equal(paints, 4 * Math.min(120, hz), `${hz} Hz`);
    assert.equal(last, 4000);
  }
});

function foilSample() {
  const width = 220, height = 120;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 8; y < height - 8; y++) {
    for (let x = 8; x < width - 8; x++) data[(y * width + x) * 4 + 3] = 255;
  }
  const paint = prepareFoil({ data, width, height }, 1, 40, 4, false);
  return { paint, data, width, height };
}

test('static prism fills have no dark band across the strokes', () => {
  const { paint, data, width, height } = foilSample();
  for (const mode of ['silver-prism', 'gold-prism', 'red-prism']) {
    paint(mode, 0, 0);
    // 避开压边，每 8 行汇总亮度，保留单个切面之间的明暗差异。
    const strips = new Float64Array((height - 24) / 8);
    for (let y = 12; y < height - 12; y++) {
      const strip = Math.floor((y - 12) / 8);
      for (let x = 12; x < width - 12; x++) {
        const k = (y * width + x) * 4;
        strips[strip] += 0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2];
      }
    }
    const mean = strips.reduce((sum, value) => sum + value, 0) / strips.length;
    assert.ok(Math.min(...strips) >= 0.9 * mean, `${mode} has a dark band`);
  }
});

test('prism highlights brighten scattered facets, linger briefly and loop without a travelling band', () => {
  const { paint, data, width, height } = foilSample();
  // 每四个像素采样，统计相对静态底色亮度增加超过 35 的切面。
  const samples = [];
  for (let y = 12; y < height - 10; y += 4) {
    for (let x = 12; x < width - 10; x += 4) {
      samples.push({ k: (y * width + x) * 4, strip: Math.floor(y * 4 / height), lit: false });
    }
  }
  for (const [mode, density] of [['silver-prism', 0.085], ['gold-prism', 0.15], ['red-prism', 0.17]]) {
    paint(mode, 0, 0);
    const still = data.slice();
    paint(mode, 0);
    const front = data.slice();
    let litSamples = 0, flashes = 0;
    const frames = 80;
    for (let frame = 0; frame <= frames; frame++) {
      paint(mode, frame / frames);
      const strips = [0, 0, 0, 0];
      for (const sample of samples) {
        const { k, strip } = sample;
        const r = data[k] - still[k], g = data[k + 1] - still[k + 1], b = data[k + 2] - still[k + 2];
        assert.ok(r >= 0 && g >= 0 && b >= 0 && data[k + 3] === still[k + 3]);
        const lit = 0.2126 * r + 0.7152 * g + 0.0722 * b > 35;
        if (lit) strips[strip]++;
        // 以第 0 帧为初始状态，最后一帧计入跨周期的闪光。
        if (frame && lit) {
          litSamples++;
          if (!sample.lit) flashes++;
        }
        sample.lit = lit;
      }
      assert.ok(strips.every(count => count > 0), `${mode} must sparkle across all four strips`);
    }
    const fraction = litSamples / (frames * samples.length);
    const duration = litSamples / flashes * (4000 / frames);
    assert.ok(Math.abs(fraction - density) < 0.025, `${mode} lit fraction: ${fraction}`);
    assert.ok(duration > 340 && duration < 425, `${mode} average flash: ${duration} ms`);
    assert.deepEqual(data, front);
    paint(mode, 0, 0.5);
    assert.ok(data.every((value, i) => Math.abs(value - (still[i] + front[i]) / 2) <= 1));
    paint(mode, 0, 0);
    assert.deepEqual(data, still);
  }
});

test('switching finishes and seeking within a loop never accumulates highlights or changes the pattern', () => {
  const { paint, data } = foilSample();
  for (const mode of ['red-prism', 'gold', 'red-prism', 'silver-prism', 'gold-prism', 'silver', 'silver-prism']) {
    const fresh = foilSample();
    paint(mode, 0.37);
    fresh.paint(mode, 0.37);
    assert.deepEqual(data, fresh.data);
    paint(mode, 0.9);
    paint(mode, 0, 0);
  }
});

test('the reflected band on plain silver and gold travels in one direction across the loop boundary', () => {
  const { paint, data, width } = foilSample();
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
  for (const mode of ['silver', 'gold']) {
    paint(mode, 0, 0);
    const still = data.slice();
    paint(mode, 0);
    const front = data.slice();
    assert.deepEqual(front, still);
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
