import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import skia from 'skia-canvas';
import { resolveNameFinish, RushDuelCard, YugiohCard, YugiohSeries2Card } from '../../../index.ts';
import { prepareFoil } from '../foil.ts';
import { lightFrame, lightProgress } from '../light.ts';
import { cycle, front, lightLane } from '../rarity-math.ts';
import { ocgRarities, parallelFilms, rushRarities } from '../rarity-light.ts';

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
const metals = ['silver', 'gold', 'blue', 'red'];
const prismDensity = {
  'silver-prism': 0.10, 'gold-prism': 0.21, 'blue-prism': 0.53, 'red-prism': 0.49,
};
const finishes = [...metals, ...Object.keys(prismDensity)];

test('only an explicit foil finish selects a material, independently of rarity and name color', () => {
  const bases = new Set(['', ...ocgRarities, ...rushRarities]);
  const surfaces = [...Array.from(bases, rarity => ({ rarity })), ...parallelFilms.map(parallel => ({ parallel }))];
  for (const surface of surfaces) {
    assert.equal(resolveNameFinish(surface), '');
    assert.equal(resolveNameFinish({ ...surface, nameFinish: '', nameColor: '#123' }), '');
    for (const nameFinish of finishes) {
      assert.equal(resolveNameFinish({ ...surface, nameFinish, nameColor: '#123' }), nameFinish);
    }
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

const cycleSeconds = 5;
const cycleMs = cycleSeconds * 1000;

test('the shared light advances uniformly through consecutive cycles', () => {
  for (const elapsed of [0, cycleMs, 2 * cycleMs]) {
    assert.deepEqual([0, 1250, 2500, 3750].map(ms => lightProgress(elapsed + ms)), [0, 0.25, 0.5, 0.75]);
  }
});

test('light follows browser frames up to 120 fps without changing the five-second period', () => {
  for (const hz of [30, 60, 75, 90, 120, 144, 165, 240]) {
    let paints = 0, last = 0;
    for (let i = 1; i <= cycleSeconds * hz; i++) {
      const now = Math.round(i * 10000 / hz) / 10;
      if (lightFrame(now) === lightFrame(last)) continue;
      paints++;
      last = now;
      if (i % hz === 0) assert.equal(lightProgress(now), (i / hz % cycleSeconds) / cycleSeconds);
    }
    assert.equal(paints, cycleSeconds * Math.min(120, hz), `${hz} Hz`);
    assert.equal(last, cycleMs);
  }
});

function foilSample(left = 40, top = 4, width = 220, height = 120) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 8; y < height - 8; y++) {
    for (let x = 8; x < width - 8; x++) data[(y * width + x) * 4 + 3] = 255;
  }
  const paint = prepareFoil({ data, width, height }, 1, left, top, false);
  return { paint, data, width, height };
}

test('red and blue foils keep their dominant stroke color with and without prism facets', async t => {
  const card = create(t, YugiohCard, { name: '青眼白龙' });
  await card.ready;
  for (const nameFinish of ['blue', 'blue-prism', 'red', 'red-prism']) {
    card.setData({ nameFinish });
    await card.ready;
    const foil = layer(card.nameNode);
    assert.ok(foil, nameFinish);
    const { context } = foil;
    const { data } = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
    // 只统计完全不透明的母字笔画，排除深色压边和投影。
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < data.length; k += 4) {
      if (data[k + 3] !== 255) continue;
      r += data[k];
      g += data[k + 1];
      b += data[k + 2];
    }
    if (nameFinish.startsWith('blue')) assert.ok(b > g && g > 0.6 * b && g > 1.5 * r, nameFinish);
    else assert.ok(r > 1.5 * Math.max(g, b), nameFinish);
  }
});

test('smooth foils retain their color at the peak and shift hue across the shoulders', () => {
  // 同一笔画像素在主光到达前后各 0.04 周期取样。比较色道差，排除单纯的明暗变化。
  const { paint, data, width, height } = foilSample(520 - 70 - 14, 112 - 78 - 14, 28, 28);
  const k = (height / 2 * width + width / 2) * 4;
  const peak = lightLane(520.5 / 1394, 112.5 / 2031) - front;
  for (const mode of metals) {
    const sample = offset => {
      paint(mode, (1 + peak + offset) % 1);
      return data.slice(k, k + 3);
    };
    const tint = ([r, g, b]) => {
      if (mode === 'red') return g - b; // 朱红转玫红
      if (mode === 'blue') return b - g; // 冰蓝转青色
      return r - b; // 银箔与金箔由暖转冷
    };
    const shift = tint(sample(-0.04)) - tint(sample(0.04));
    assert.ok(shift > 40 && shift < 95, `${mode} shoulder color shift: ${shift}`);

    paint(mode, 0, 0);
    const green = data[k + 1];
    const [r, g, b] = sample(0);
    assert.ok(g > green, mode);
    if (mode === 'silver') assert.ok(r > 200 && r < g && g < b && b - r > 8 && b - r < 30);
    if (mode === 'gold') assert.ok(r > g && g > 210 && g - b > 30);
    if (mode === 'red') assert.ok(r > 230 && r - Math.max(g, b) > 75);
    if (mode === 'blue') assert.ok(g > 210 && b > 210 && r < 0.7 * g);
  }
});

test('static prism fills have no dark band across the strokes', () => {
  const { paint, data, width, height } = foilSample();
  for (const mode of Object.keys(prismDensity)) {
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

test('prism facets change color under the beam, preserve the off-axis stock and loop cleanly', () => {
  const { paint, data, width, height } = foilSample();
  const peak = lightLane(220 / 1394, 142 / 2031) - front;
  for (const [mode, density] of Object.entries(prismDensity)) {
    // 每四个像素采样，跟踪同一位置在不同光位的色差与亮度。
    const samples = [];
    for (let y = 12; y < height - 10; y += 4) {
      for (let x = 12; x < width - 10; x += 4) {
        samples.push({ k: (y * width + x) * 4, strip: Math.floor(y * 4 / height), lit: false, green: false, blue: false });
      }
    }
    paint(mode, 0, 0);
    const still = data.slice();
    paint(mode, 0);
    const first = data.slice();
    let litSamples = 0, flashes = 0, paleHighlights = 0;
    let nearSamples = 0, nearLit = 0, farSamples = 0, farChange = 0;
    const frames = cycleMs / 50;
    for (let frame = 0; frame <= frames; frame++) {
      paint(mode, frame / frames);
      const strips = [0, 0, 0, 0];
      const offset = Math.abs(cycle(frame / frames - peak));
      for (const sample of samples) {
        const { k, strip } = sample;
        const r = data[k] - still[k], g = data[k + 1] - still[k + 1], b = data[k + 2] - still[k + 2];
        assert.equal(data[k + 3], still[k + 3]);
        if (offset < .07) {
          // 扣除底色后，绿、蓝色峰应随角度先后经过同一笔画，单纯的白光增强不会交换色序。
          if (g - b > 20) sample.green = true;
          if (b - g > 20) sample.blue = true;
        } else if (offset > .3) {
          farChange += Math.abs(r) + Math.abs(g) + Math.abs(b);
          farSamples++;
        }
        const lit = 0.2126 * r + 0.7152 * g + 0.0722 * b > 35;
        if (lit) strips[strip]++;
        // 以第 0 帧为初始状态，最后一帧计入跨周期的闪光。
        if (frame && lit) {
          litSamples++;
          if (data[k] > 190 && data[k + 1] > 230 && data[k + 2] > 230) paleHighlights++;
          if (!sample.lit) flashes++;
        }
        sample.lit = lit;
      }
      if (offset < .07) {
        assert.ok(strips.every(count => count > 0), `${mode} must sparkle across all four strips`);
        nearSamples += samples.length;
        nearLit += strips.reduce((sum, n) => sum + n);
      }
    }
    const fraction = nearLit / nearSamples, drift = farChange / (3 * farSamples);
    const shifted = samples.filter(sample => sample.green && sample.blue).length / samples.length;
    const duration = litSamples / flashes * (cycleMs / frames);
    assert.ok(Math.abs(fraction - density) < 0.025, `${mode} lit fraction: ${fraction}`);
    assert.ok(shifted > 0.7, `${mode} color shift fraction: ${shifted}`);
    assert.ok(drift > 0 && drift < 4, `${mode} off-axis channel drift: ${drift}`);
    if (mode === 'blue-prism') {
      // 只有少数受光切面的中心接近白色，大部分闪点仍保留青蓝色。
      const ratio = paleHighlights / litSamples;
      assert.ok(ratio > 0.05 && ratio < 0.25, `blue prism highlight ratio: ${ratio}`);
    }
    assert.ok(duration > 120 && duration < 275, `${mode} average flash: ${duration} ms`);
    assert.deepEqual(data, first);
    paint(mode, 0, 0.5);
    assert.ok(data.every((value, i) => Math.abs(value - (still[i] + first[i]) / 2) <= 1));
    paint(mode, 0, 0);
    assert.deepEqual(data, still);
  }
});

test('switching finishes and seeking within a loop never accumulates highlights or changes the pattern', () => {
  const { paint, data } = foilSample();
  // 普通箔先受光，首次切到碎光时处于静态底色。切面应与直接创建碎光相同。
  paint('gold', .37);
  for (const mode of [
    'red-prism', 'gold', 'red-prism', 'red', 'blue', 'blue-prism', 'blue',
    'silver-prism', 'gold-prism', 'silver', 'gold', 'silver', 'silver-prism',
  ]) {
    const fresh = foilSample();
    paint(mode, 0, 0);
    fresh.paint(mode, 0, 0);
    assert.deepEqual(data, fresh.data);
    paint(mode, 0.37);
    fresh.paint(mode, 0.37);
    assert.deepEqual(data, fresh.data);
    paint(mode, 0.9);
    paint(mode, 0, 0);
  }
});

test('metal sweeps only add light to the static finish and leave the outline and shadow intact', () => {
  // 将笔画放在循环起点的主光下，区分静态正面光和进度为零的全强度高光。
  const { paint, data } = foilSample(705, 18, 56, 60);
  for (const mode of metals) {
    paint(mode, 0, 0);
    const still = data.slice();
    paint(mode, 0);
    const lit = data.slice();
    paint(mode, 0, 0.5);
    assert.ok(data.some((v, i) => still[i] < v && v < lit[i]));
    assert.ok(data.every((v, i) => Math.abs(v - (still[i] + lit[i]) / 2) <= 1), mode);
    for (let ms = 0; ms <= cycleMs; ms += 50) {
      paint(mode, ms / cycleMs);
      // 样片只有实心笔画完全不透明。压边、投影和所有像素的 alpha 都应保持原值。
      assert.ok(data.every((v, i) => {
        const stroke = still[i - i % 4 + 3] === 255;
        return stroke && i % 4 !== 3 ? v >= still[i] : v === still[i];
      }), `${mode} at ${ms} ms`);
    }
    assert.deepEqual(data, lit);
    paint(mode, 0.5);
    assert.deepEqual(data, still);
    paint(mode, 0);
    paint(mode, 0, 0);
    assert.deepEqual(data, still);
  }
});

test('metal highlights cross the title from upper left to lower right through the loop boundary', () => {
  // 在不同卡面位置放同样的笔画，取中心 6 × 6 像素的峰值时刻，避开压边。
  const peakTime = (mode, x, y) => {
    const { paint, data, width } = foilSample(x - 70 - 14, y - 78 - 14, 28, 28);
    let maximum = 0, peak = 0;
    for (let time = 0; time < cycleMs; time += 20) {
      paint(mode, lightProgress(time));
      let sum = 0;
      for (let row = 11; row < 17; row++) {
        for (let col = 11; col < 17; col++) {
          const i = (row * width + col) * 4;
          sum += data[i] + data[i + 1] + data[i + 2];
        }
      }
      if (sum > maximum) {
        maximum = sum;
        peak = time;
      }
    }
    return peak;
  };
  for (const mode of metals) {
    // 卡名和卡面沿同一光轴跨周期移动。下移 82 个设计单位约晚 44 毫秒受光。
    const positions = [150, 520, 800, 1120];
    const times = positions.map(x => peakTime(mode, x, 112));
    for (const [i, x] of positions.entries()) {
      const expected = lightLane(x / 1394, 112 / 2031) - front;
      assert.ok(Math.abs(cycle(times[i] / cycleMs - expected)) * cycleMs <= 100, `${mode} peak ${i} at ${times[i]} ms`);
    }
    const delay = peakTime(mode, 520, 194) - times[1];
    assert.ok(Math.abs(delay - 44) <= 30, `${mode} vertical delay ${delay} ms`);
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
  for (const nameFinish of finishes) {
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
