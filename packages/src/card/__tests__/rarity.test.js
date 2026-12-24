import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import skia from 'skia-canvas';
import { RushDuelCard, YugiohCard } from '../../../index.ts';
import { setRarity } from '../rarity.ts';
import { prepareIconLight } from '../rarity-icons.ts';
import { makeFilm } from '../rarity-light.ts';
import { front, lightLane } from '../rarity-math.ts';
import { polishedFrame } from '../rarity-metal.ts';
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
  const ocg = ['ur', 'ser', 'gr', 'gser', 'hr', 'npr', 'dt-dot', 'dt-shard', 'dt-square', 'pser'];
  for (const [Card, modes] of [[YugiohCard, ocg], [RushDuelCard, ['rr', 'sr', 'pser']]]) {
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
});

test('PSER, GSER and GR use neutral highlights on stars and attributes while GR retains its warm base', async t => {
  const card = create(t, YugiohCard, { attribute: 'light', renderScale: 0.27 });
  for (const rarity of ['pser', 'gser', 'gr']) {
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
    surface.paint(0.16, 0);
    assert.ok(mean(1203, 291, 2) > mean(559, 291, 2) + 40);
    assert.ok(mean(1227, 160, 1) > dim + 10);
    assert.ok(pixels(1227, 150, 1).every(channel => channel >= 250));
    // 更换框色不影响十字膜与白光的混合。GR 的暖金底色降低了蓝色分量，主光经过时仍接近白色。
    const matchesHighlight = (x, y, rgb) => rgb.every((value, channel) => Math.abs(mean(x, y, channel) - value) < 5);
    assert.ok(matchesHighlight(1203, 291, rarity === 'gr' ? [233, 180, 111] : [226, 181, 146]), `${rarity} star`);
    assert.ok(matchesHighlight(1227, 160, rarity === 'gr' ? [208, 194, 168] : [209, 189, 180]), `${rarity} attribute`);
    if (rarity === 'gr') {
      surface.paint(.531, 0);
      assert.ok(matchesHighlight(1203, 291, [217, 128, 32]));
      assert.ok(matchesHighlight(1227, 160, [170, 151, 119]));
    }
    surface.paint(1, 0);
    assert.deepEqual(pixels(1163, 96, 128), still);
  }
});

test('SER and Rush Duel PSER use the NPR pattern at the same coordinates with their own masks', async t => {
  // 留空卡图，排除原画明暗对覆盖率的影响。在横竖两道亮带相交处采样。
  const ser = create(t, YugiohCard, { rarity: 'ser', artwork: '' });
  const rush = create(t, RushDuelCard, { rarity: 'pser', artwork: '' });
  await Promise.all([ser.ready, rush.ready]);
  const film = makeFilm('npr', 1394, 2031);
  const indices = Array.from({ length: 120 * 90 }, (_, i) =>
    film.index(798.5 + i % 120, 807.5 + Math.floor(i / 120), false, 0));
  for (const phase of [.13, .62, .99]) {
    film.illuminate(phase);
    for (const card of [ser, rush]) {
      setRarity(card).paint(phase, 0);
      const data = plate(card).context.getImageData(798, 807, 120, 90).data;
      assert.ok(indices.every((j, i) => data[4 * i + 3] === film.table[4 * j + 3]), card.data.rarity);
    }
    for (const [x, y] of [[43, 820], [162, 820], [720, 144], [684, 1512], [700, 1740]]) {
      assert.equal(alpha(ser, x, y), 0);
    }
    assert.equal(alpha(rush, 43, 820), 255);
    const paper = plate(rush).context.getImageData(600, 1720, 160, 32).data;
    const opacity = paper.filter((_, i) => i % 4 === 3);
    assert.ok(opacity.some(a => a > 0) && opacity.every(a => a <= 80));
  }
});

test('cross film stays registered on the attribute and star when their specular light has passed', () => {
  const w = 1394, h = 2031;
  const box = { x: 734, y: 52, width: 120, height: 120 };
  const size = w * (box.y + box.height);
  const icons = new Uint8ClampedArray(size * 4);
  const samples = [];
  for (let y = 100; y < 110; y++) {
    for (let x = 774; x < 818; x++) {
      const pixel = y * w + x;
      icons[pixel * 4 + 3] = 255;
      samples.push(pixel);
    }
  }
  const reference = makeFilm('npr', w, h);
  const at = (film, pixel) => film.index(pixel % w + .5, Math.floor(pixel / w) + .5, false, 0);
  const indices = samples.map(p => at(reference, p));
  reference.illuminate(.5);
  const cases = [
    ['pser', 'attribute'], ['gser', 'star'], ['ser', 'attribute'], ['ser', 'star'],
    ['pser', 'rush-attribute'], ['pser', 'rush-star'],
  ];
  for (const [mode, kind] of cases) {
    const film = makeFilm(mode, w, h, box.width * box.height);
    const map = new Uint32Array(size), coverage = new Uint8ClampedArray(size).fill(255);
    for (const p of samples) map[p] = at(film, p);
    const paint = prepareIconLight([{ ...box, kind }], {
      mode, width: w, height: h, map, coverage, icons, ground: icons, tone: null, table: film.table, extraOffset: film.extraOffset,
    });
    film.illuminate(.5);
    paint(.5);
    let glints = 0;
    for (const [i, p] of samples.entries()) {
      const k = indices[i] * 4;
      // 取远离白字和球缘的纯黑底，反光等于同坐标膜色乘透明度。
      const expected = Math.round(reference.table[k] * reference.table[k + 3] / 255);
      const value = film.table[4 * map[p]];
      if (kind.endsWith('attribute')) assert.equal(value, expected);
      else assert.ok(value <= expected && value >= Math.floor(.88 * expected), '星尖只减弱同位置的膜色');
      if (expected > 20) glints++;
    }
    assert.ok(glints > 0, mode);
  }
});

test('the star and attribute rims light up where the main beam crosses, then stay quiet', () => {
  // 光线在循环起点经过 (810, 130)。使用均匀底色，隔离整卡闪膜自身的色彩变化。
  const width = 1394, height = 2031;
  const box = { x: 760, y: 80, width: 100, height: 100 };
  const size = width * (box.y + box.height);
  const icons = new Uint8ClampedArray(4 * size).fill(64);
  for (let i = 3; i < icons.length; i += 4) icons[i] = 255;
  for (const kind of ['star', 'attribute']) {
    const map = new Uint32Array(size);
    const table = new Uint8ClampedArray(4 * (1 + box.width * box.height));
    const paint = prepareIconLight([{ ...box, kind }], {
      mode: 'pser', width, height, map, table, icons, ground: icons, extraOffset: 1,
      coverage: new Uint8ClampedArray(size), tone: null,
    });
    const left = 4 * map[111 * width + 768], right = 4 * map[148 * width + 851];
    paint(.96);
    assert.ok(table[left] > table[right] + 60, kind);
    paint(.03);
    assert.ok(table[right] > table[left] + 60, kind);
    for (const t of [.25, .4, .5, .6, .75]) {
      paint(t);
      assert.ok(table.subarray(4).every((v, i) => v === (i % 4 === 3 ? 255 : 64)), `${kind} at ${t}`);
    }
  }
});

test('icon light follows visible rank stars and leaves gaps, Rush Duel labels and numbers on the normal film', async t => {
  const card = create(t, YugiohCard, { rarity: 'gser', attribute: 'light' });
  await card.ready;
  assert.equal(alpha(card, 559, 291), 255);
  // GSER 的空位只保留半透明底膜，不得出现图标专用的不透明高光。
  const body = (x, y) => assert.ok(alpha(card, x, y) > 0 && alpha(card, x, y) < 255);
  body(605, 291);
  card.setData({ monsterFrame: 'xyz', rank: 2, attribute: '' });
  await card.ready;
  assert.equal(alpha(card, 191, 291), 255);
  body(559, 291);
  body(1227, 160);
  card.setData({ rank: 13 });
  await card.ready;
  assert.equal(alpha(card, 145, 291), 255);
  assert.equal(alpha(card, 1249, 291), 255);
  card.setData({ rank: 0 });
  await card.ready;
  body(145, 291);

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
      for (const y of [1518, 1910]) clear(700, y);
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

test('OCG metal presets keep warm standard text trim, silver pendulum trim and uncovered effect paper', async t => {
  const card = create(t, YugiohCard, { rarity: 'pser', pendulumScale: 8 });
  function goldAt(x, y, width, height) {
    const data = plate(card).context.getImageData(x, y, width, height).data;
    let warmth = 0;
    for (let i = 0; i < data.length; i += 4) warmth += data[i] - data[i + 2];
    return warmth / (width * height) > 65;
  }
  for (const rarity of ['pser', 'gser']) {
    for (const cardLayout of ['monster', 'pendulum']) {
      card.setData({ rarity, cardLayout });
      await card.ready;
      const gold = rarity === 'gser';
      const pendulum = cardLayout === 'pendulum';
      for (const phase of [0, .35, .72]) {
        setRarity(card).paint(phase, 0);
        assert.equal(goldAt(100, 8, 1194, 30), gold);
        assert.equal(goldAt(200, 355, 994, 8), gold);
        assert.equal(goldAt(200, 1507, 994, 9), gold || !pendulum);
        assert.ok(alpha(card, 102, 1523) >= 210 && alpha(card, 1290, 1902) >= 210);
        assert.equal(alpha(card, 120, 1550), 0);
        assert.equal(alpha(card, 1100, 1880), 0);
        if (pendulum) {
          assert.equal(goldAt(200, 1267, 994, 8), gold);
          for (const x of [200, 1190]) {
            assert.ok(alpha(card, x, 1350) >= 210);
            assert.equal(goldAt(x - 3, 1300, 7, 180), gold);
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
  card.setData({ rarity: 'npr' });
  await card.ready;
  assert.ok(alpha(card, 700, 1700) > 0 && alpha(card, 620, 1450) > 0);
  assert.ok(alpha(card, 695, 1511) < 255);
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

test('UR and HR light the same diagonal together while keeping their own spectra', () => {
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
    const before = sample(.91), after = sample(.137);
    const [left, upper, lower, right] = sample(.024);
    assert.ok(before[0] > left + 25 && after[3] > right + 25, mode);
    assert.ok(Math.abs(upper - lower) <= 2 && Math.min(upper, lower) > Math.max(left, right) + 25, mode);
    if (mode === 'hr') {
      const tint = i => film.table.subarray(i, i + 3);
      assert.notDeepEqual(tint(indices[1]), tint(indices[2]));
    }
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

test('NPR and all three DT patterns are repeatable films with no metal frame or separate symbol highlights', async t => {
  const card = create(t, YugiohCard, { attribute: 'light', nameColor: '#114477', rarity: 'dt' });
  await card.ready;
  assert.equal(plate(card), undefined, 'the unsuffixed DT value is unsupported');
  const area = (x, y, width = 55, height = width) => plate(card).context.getImageData(x, y, width, height).data;
  for (const rarity of ['npr', 'dt-dot', 'dt-shard', 'dt-square']) {
    card.setData({ rarity });
    await card.ready;
    const surface = setRarity(card);
    const still = area(390, 560, 410, 313);
    for (const [x, y] of [[0, 500], [1170, 264], [1198, 130]]) {
      const data = area(x, y, 40);
      assert.ok(data.some((v, i) => i % 4 === 3 && v < 100), rarity);
    }
    assert.equal(card.nameNode.color, '#114477');
    assert.equal(card.data.nameFinish, '');
    surface.paint(.45, 0);
    assert.notDeepEqual(area(390, 560, 410, 313), still, rarity);
    surface.paint(1, 0);
    assert.deepEqual(area(390, 560, 410, 313), still, rarity);
    assert.equal(alpha(card, 0, 0), 0);
  }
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
      if (lit[k + 3] > 120 && lit[k + 2] > dim[k + 2] + 15) count++;
    }
    assert.ok(count > 30, `reflection missing at ${x},${y}`);
  };
  const icon = card.spellTrapLabelNode.children[1];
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
    const lit = difference(.12);
    assert.ok(Math.max(...lit) - Math.min(...lit) > 45);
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
