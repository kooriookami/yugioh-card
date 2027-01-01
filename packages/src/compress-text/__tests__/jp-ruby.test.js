import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { useCanvas } from '#leafer';
import skia from 'skia-canvas';
import { YugiohCard } from '../../../index.ts';
import { CompressText } from '../compress-text.ts';
import { getGlyphMeasurements } from '../glyph-metrics.ts';
import { getContourDistance } from '../glyph-profile.ts';
import { withTextLayoutContext } from '../layout-context.ts';
import { jpParagraph } from '../layout/jp-paragraph.ts';
import { planJpReadings } from '../layout/jp-readings.ts';
import { createJpRubyResolver } from '../layout/jp-ruby.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';

useCanvas('skia', skia);
const resourcePath = path.resolve('src/assets/yugioh-card');
const { fonts } = getNodeFontResource(path.join(resourcePath, 'yugioh/font'), skia);
const close = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≠ ${expected} ± ${tolerance}`);
const cardWith = async (t, data) => {
  const card = new YugiohCard({
    resourcePath, skia,
    data: { language: 'jp', cardLayout: 'spell', renderScale: 0.2, artwork: path.resolve('src/assets/image/blue-eyes.jpg'), ...data },
  });
  t.after(() => card.leafer.destroy(true));
  await card.ready;
  return card;
};
const body = (t, text, options = {}) => {
  const value = new CompressText({
    fontFamily: 'ygo-jp', sideBearingMode: 'optical', jpParagraph: {}, fontSize: 38, rtFontSize: 13,
    width: 1172, height: 385, text, ...options,
  });
  t.after(() => value.destroy());
  return value;
};
const find = (text, base) => text.flatItemList.find(({ ruby }) => ruby.text === base);
const span = ({ rt: { rtNode: node } }) => (node.children.at(-1).x - node.children[0].x) * node.scaleX;
const displacement = ({ ruby, rt }) => rt.rtNode.x - ruby.rubyNode.x - ruby.width / 2;
const nativeCenter = ({ ruby }, em) => ruby.rubyNode.x + (ruby.bodyRun.segments[0].node.x + em / 2) * ruby.rubyNode.scaleX;
const positions = text => text.rubyList.map(r => [r.line, r.rubyNode.x, r.width, r.rubyNode.scaleX]);
const checkLine = (text, overhang = 0) => {
  let last;
  for (const { ruby, rt } of text.flatItemList) {
    if (!rt.rtNode) continue;
    const { x, width } = rt.rtNode.getBounds('content', 'local');
    assert.ok(x >= -overhang - 1e-5 && x + width <= text.width + overhang + 1e-5, rt.text);
    if (last?.line === ruby.line) assert.ok(x >= last.end + 0.5 * text.fontSizeScale - 1e-5, rt.text);
    last = { line: ruby.line, end: x + width };
  }
};

test('indivisible Japanese names fit the attribute frame before distributing readings', async t => {
  const card = await cardWith(t, { name: '[予幻なき世界に託す約束(エフェメ・ラル・テオリアライズ)]' });
  const title = card.nameNode;
  const check = () => {
    assert.equal(title.currentLine, 0);
    assert.ok(title.lastSegmentScaleX < 1);
    assert.ok(title.bounds.width > 1025 && title.bounds.width <= title.width);
    assert.ok(title.x + title.bounds.width < card.attributeNode.x);
    checkLine(title);
  };
  check();
  // 整组等分，首尾至少各留 0.3 个横压后的母字字身。
  const group = title.flatItemList[0];
  const count = group.rt.text.length;
  close(span(group), group.ruby.width * (count - 1) / count);
  assert.ok(group.ruby.width - span(group) >= 0.6 * title.fontSize * title.lastSegmentScaleX);
  card.setData({ name: '[鉄獣式撃滅兵装(トライブリゲード・アームズ)]“[Mouser(マウザー)]”', nameFinish: 'silver-prism', nameTextAlign: 'right' });
  await card.ready;
  check();
  assert.equal(find(title, 'Mouser').rt.rtNode.scaleX, 1);
  assert.match((await card.leafer.export('png', { screenshot: true })).data, /^data:image\/png;base64,/);
  card.setData({ name: '[世(せ)]', nameTextAlign: 'center', nameFinish: '' });
  await card.ready;
  close(title.lastSegmentScaleX, 1);
  const world = find(title, '世');
  close(world.ruby.rubyNode.x + world.ruby.width / 2, title.width / 2);
  close(world.rt.rtNode.x, nativeCenter(world, title.fontSize));
});

test('XG narrows progressively past 60% without shifting the title or changing its width', async t => {
  const card = await cardWith(t, { name: 'ギアギアギア XG' });
  const title = card.nameNode;
  const original = positions(title);
  let previous = { scale: 1, width: 0 };
  for (let n = 7; n <= 23; n++) {
    card.setData({ name: `ギアギアギア [XG(クロスギガント${'ト'.repeat(n - 7)})]` });
    await card.ready;
    const item = find(title, 'XG');
    const { ruby, rt: { rtNode } } = item;
    const scale = rtNode.scaleX;
    const width = rtNode.getBounds('content', 'local').width;
    assert.ok(scale > 0 && scale <= previous.scale + 1e-6 && previous.scale - scale < 0.1);
    assert.ok(width >= previous.width - 1e-6);
    if (n === 7) close(scale, 1);
    if (n >= 18) {
      assert.ok(scale < 0.6);
      close(width, ruby.width + title.rtFontSize * 2);
    }
    close(ruby.paddingLeft, 0);
    close(ruby.paddingRight, 0);
    close(displacement(item), 0);
    close(title.lastSegmentScaleX, 1);
    assert.deepEqual(positions(title), original);
    checkLine(title);
    previous = { scale, width };
  }
  card.setData({ name: 'ギアギアギア [XG(クロスギガント)]' });
  await card.ready;
  close(find(title, 'XG').ruby.paddingLeft, 0);
  close(find(title, 'XG').rt.rtNode.scaleX, 1);
});

test('title readings spread across standalone initials and separately annotated words', async t => {
  const card = await cardWith(t, { name: '[R.B.(リボルボット)]バルカンロケット' });
  const title = card.nameNode;
  const initials = find(title, 'R.B.');
  const node = initials.rt.rtNode;
  const first = node.children[0];
  close(title.y + node.y + first.lineHeight / 2 + first.fontSize * 0.35, 115.1);
  close(node.scaleX, 1);
  // WPP7-JP014「リ」至「ト」实卡墨框中心距约 142.8px。
  const tip = getGlyphMeasurements('ygo-tip', fonts);
  const center = char => {
    const glyph = tip.getMeasurement(char);
    return (glyph.left + glyph.advance - glyph.right) * title.rtFontSize / (2 * tip.units);
  };
  close(span(initials) + center('ト') - center('リ'), 142.8, 2);
  checkLine(title);

  card.setData({ name: '[P.U.N.K.(パンク)][JAM(ジャム)]ドラゴン・ドライブ' });
  await card.ready;
  assert.ok(title.lastSegmentScaleX < 1);
  for (const word of ['P.U.N.K.', 'JAM']) {
    const item = find(title, word);
    close(span(item), item.ruby.width * 2 / 3);
    close(displacement(item), 0);
  }
  checkLine(title);

  card.setData({ name: '[Yum(ヤム)]' });
  await card.ready;
  const short = find(title, 'Yum');
  close(span(short), (short.ruby.width + title.rtFontSize) / 3);
  checkLine(title);
});

const prefixes = ['[C(カオス)][i(イマジナリー)][No.(ナンバーズ)]', '[CiNo.(カオスイマジナリーナンバーズ)]'];

test('split and grouped CiNo. readings fit the ink of the prefix without moving 1000', async t => {
  const suffix = '1000 [夢(む)][幻(げん)][虚(きょ)][光(こう)][神(しん)]ヌメロニアス・ヌメロニア';
  const card = await cardWith(t, { name: 'CiNo.' + suffix });
  const title = card.nameNode;
  const before = title.lastSegmentScaleX;
  const numberX = find(title, '1000').ruby.rubyNode.x;
  for (const prefix of prefixes) {
    card.setData({ name: prefix + suffix });
    await card.ready;
    const digits = title.flatItemList.findIndex(({ ruby }) => ruby.text === '1000');
    assert.equal(digits, prefix.startsWith('[C(') ? 3 : 1);
    const group = title.flatItemList.slice(0, digits);
    const boxes = group.map(({ rt }) => rt.rtNode.getBounds('content', 'local'));
    const right = boxes.at(-1).x + boxes.at(-1).width;
    assert.ok(right <= title.rubyList[digits].rubyNode.x + 1e-5);
    // 实卡中读音宽约 120px，句点到 1 的空白接近字形本身的留白。
    close(right - boxes[0].x, 120, 2);
    close(title.rubyList[digits].rubyNode.x, numberX);
    for (const { ruby, rt } of group) {
      close(ruby.paddingLeft, 0);
      close(ruby.paddingRight, 0);
      close(rt.rtNode.scaleX, 0.45, 0.02);
      close(rt.rtNode.children[0].fontSize, title.rtFontSize);
    }
    close(title.lastSegmentScaleX, before);
    assert.equal(title.currentLine, 0);
    assert.ok(title.bounds.width <= title.width + 1e-5);
    checkLine(title);
  }
  // DBGV-JP028 的缩写压缩程度较小，后面的 6 同样不分担读音。
  card.setData({ name: '[C(カオス)][No.(ナンバーズ)]6 [先史遺産(オーパーツ)]カオス・アトランタル' });
  await card.ready;
  const last = find(title, 'No.').rt.rtNode;
  const rect = last.getBounds('content', 'local');
  assert.ok(last.scaleX > 0.6 && rect.x + rect.width <= find(title, '6').ruby.rubyNode.x);
  checkLine(title);
});

test('dotted abbreviations stop before digits in compressed effect and pendulum text', t => {
  for (const pendulum of [false, true]) {
    const text = body(t, '', {
      width: pendulum ? 190 : 285, jpParagraph: { pendulum }, rtFontSize: pendulum ? 12 : 13, compressSegments: [1],
    });
    for (const prefix of prefixes) {
      const sample = '「' + prefix + '1000」モンスターを召喚する';
      text.set({ text: sample.replace(/\([^)]+\)/gu, '()') });
      const original = positions(text);
      text.set({ text: sample });
      assert.deepEqual(positions(text), original);
      const group = text.flatItemList.filter(item => item.rt.text);
      const number = text.rubyList.find(r => r.text.startsWith('1000'));
      const right = group.at(-1).rt.rtNode.getBounds('content', 'local');
      assert.ok(right.x + right.width <= number.rubyNode.x);
      for (const { rt } of group) {
        assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX < 0.4);
        close(rt.rtNode.scaleX, group[0].rt.rtNode.scaleX);
      }
      checkLine(text);
    }
  }
});

test('standalone dotted terms keep their natural readings until a number follows', async t => {
  const card = await cardWith(t, { cardText: '「[R.B.(リボルボット)]」と「[No.(ナンバーズ)]」モンスター' });
  const text = card.cardTextNode;
  for (const scale of [1, 0.75]) {
    card.setData({ bodyTextFontSizeScale: scale });
    await card.ready;
    for (const [base, actual] of [['R.B.', 62.85], ['No.', 44.1]]) {
      const term = find(text, base);
      close(term.rt.rtNode.scaleX, 1);
      close(span(term), actual * scale, 0.15);
    }
    checkLine(text);
  }
  for (const number of ['107', '１０７']) {
    card.setData({ cardText: '「[No.(ナンバーズ)]' + number + '」' });
    await card.ready;
    const numberStart = text.rubyList.find(r => r.text.startsWith(number[0])).rubyNode.x;
    const node = find(text, 'No.').rt.rtNode;
    const rect = node.getBounds('content', 'local');
    assert.ok(node.scaleX < 1 && rect.x + rect.width <= numberStart + 1e-5);
    checkLine(text);
  }
});

test('overlong readings keep their font size in both full-width and compressed titles', async t => {
  const left = `[古(${'か'.repeat(60)})]`;
  const right = `[龍(${'り'.repeat(60)})]`;
  const card = await cardWith(t, { name: left + right });
  const title = card.nameNode;
  for (const middle of ['', 'あ'.repeat(16)]) {
    card.setData({ name: left + middle + right });
    await card.ready;
    assert.equal(title.currentLine, 0);
    assert.ok(title.bounds.width <= title.width);
    assert.equal(title.lastSegmentScaleX === 1, !middle);
    let edge = 0;
    for (const base of ['古', '龍']) {
      const { rtNode } = find(title, base).rt;
      assert.ok(rtNode.scaleX > 0 && rtNode.scaleX < 0.2);
      close(rtNode.children[0].fontSize, title.rtFontSize);
      const { x, width } = rtNode.getBounds('content', 'local');
      assert.ok(x >= edge - 1e-5);
      edge = x + width;
    }
    assert.ok(edge <= title.width + 1e-5);
  }
});

test('two growing readings share the gap without a sudden drop or a change to the base text', t => {
  for (const title of [false, true]) {
    const text = body(t, '', title ? {
      jpParagraph: undefined, jpTitle: true, sideBearingMode: 'title', fontSize: 108, rtFontSize: 20, width: 390,
    } : {});
    text.set({ text: '[儀(ぎ)]カ[儀(ぎ)]' });
    const original = positions(text);
    let previous = 0;
    for (let n = 5; n <= 22; n++) {
      const term = `[儀(${'ト'.repeat(n)})]`;
      text.set({ text: term + 'カ' + term });
      const { rtNode } = find(text, '儀').rt;
      const width = rtNode.getBounds('content', 'local').width;
      assert.ok(width >= previous - jpParagraph.rubyGap);
      assert.ok(rtNode.scaleX > 0 && rtNode.scaleX <= 1);
      assert.deepEqual(positions(text), original);
      assert.equal(text.currentLine, 0);
      checkLine(text, title ? 0 : 0.75 * text.rtFontSize);
      previous = width;
    }
    assert.ok(find(text, '儀').rt.rtNode.scaleX < 0.6);
  }
});

test('equal-length readings follow the final parent width, with distinct title and effect spacing', async t => {
  const text = '[異解△(イカイ)]の[竜(りゅう)]';
  const card = await cardWith(t, { name: text, cardText: text });
  for (const line of [card.nameNode, card.cardTextNode]) {
    const short = find(line, '異解△');
    close(span(short), short.ruby.width * 2 / 3);
    close(displacement(short), 0);
    const dragon = find(line, '竜');
    close(dragon.rt.rtNode.scaleX, 1);
    const [a, b, c] = dragon.rt.rtNode.children;
    assert.notEqual(b.x - a.x, c.x - b.x);
    checkLine(line);
  }
  // BETB-JP051 的「りゅう」平均中心距，分别在卡名和正文测量。
  close(span(find(card.nameNode, '竜')) / 2, 19.47, 0.5);
  close(span(find(card.cardTextNode, '竜')) / 2, 11.45, 0.5);
  const original = span(find(card.cardTextNode, '竜'));
  card.setData({ name: 'あ'.repeat(16) + '[竜(りゅう)]', bodyTextFontSizeScale: 0.75 });
  await card.ready;
  assert.ok(find(card.nameNode, '竜').ruby.rubyNode.scaleX < 0.7);
  close(find(card.nameNode, '竜').rt.rtNode.scaleX, 1);
  close(span(find(card.cardTextNode, '竜')), original * 0.75);
});

test('grouped effect readings follow half of the internal tracking on expanded, tightened and scaled lines', t => {
  const text = body(t, 'の[転生炎獣(サラマングレイト)]' + 'の'.repeat(34));
  for (const [width, height, expands] of [[475, 385, true], [485, 385, false], [545, 96, true]]) {
    text.set({ width, height });
    const item = find(text, '転生炎獣');
    const before = item.ruby.originalWidth * text.lastSegmentScaleX;
    const after = item.ruby.width;
    assert.equal(after > before, expands);
    assert.ok(Math.abs(after - before) > 1);
    assert.equal(text.lastSegmentScaleX < 1, height === 96);
    close(span(item), (before + after) / 2 * (0.96 - 1 / 8));
    close(displacement(item), 0);
    close(item.rt.rtNode.scaleX, 1);
    checkLine(text);
  }
});

test('material readings retain their spread when one line would exceed the compression limit', t => {
  const term = '[捕食植物(プレデター・プランツ)]';
  const sample = repeats => term + 'の'.repeat(repeats) + term + '\nこの' + term + 'の'.repeat(24);
  const text = body(t, sample(12), {
    width: 510, jpParagraph: { material: true },
  });
  const [left, right] = text.flatItemList.filter(item => item.rt.text);
  assert.equal(left.ruby.line, right.ruby.line);
  assert.ok(left.ruby.rubyNode.scaleX < 1);
  checkLine(text, jpParagraph.rubyOverhang * text.rtFontSize);

  text.set({ text: sample(19) });
  for (const textAlign of ['justify', 'left']) {
    text.set({ textAlign });
    const [first, second, effect] = text.flatItemList.filter(item => item.rt.text);
    assert.ok(second.ruby.line > first.ruby.line);
    for (const item of [first, second]) close(span(item), item.ruby.width * 0.9 - 13);
    const before = textAlign === 'justify' ? effect.ruby.originalWidth : effect.ruby.width;
    // 「捕食植物」触发整组半个注音字身的补宽上限。
    close(span(effect), (before + effect.ruby.width) / 2 * 0.9 - 13 + 6.5);
    checkLine(text);
  }
});

test('single-line effects respect the spacing cap, original spread and non-Han groups', async t => {
  const card = await cardWith(t, {
    cardText: '[捕食植物(プレデター・プランツ)]の[海晶乙女(マリンセス)]と[アイウエ(サラマングレイト)]',
  });
  const text = card.cardTextNode;
  for (const scale of [1, 0.75]) {
    card.setData({ bodyTextFontSizeScale: scale });
    await card.ready;
    const plant = find(text, '捕食植物');
    const kana = find(text, 'アイウエ');
    const em = text.rtFontSize * scale;
    close(span(plant), plant.ruby.width * 0.9 - em / 2);
    close(span(kana), kana.ruby.width * 0.9 - em);
    // RV02 的「海晶乙女」若直接套用 0.96，会比原来的注音窄约 6px。
    close(span(find(text, '海晶乙女')), 115.42 * scale, 0.01);
    checkLine(text);
  }
});

test('long readings borrow horizontal space and condense independently of the parent', async t => {
  const card = await cardWith(t, {
    name: '[動(どう)][点(てん)]する[P(ペンデュラム)]',
    cardText: 'の[P(ペンデュラム)]モンスターと[EX(エクストラ)]デッキの[罠(トラップ)]カードと[X(エクシーズ)]モンスター',
  });
  const titleP = find(card.nameNode, 'P');
  const bodyP = find(card.cardTextNode, 'P');
  close(titleP.rt.rtNode.scaleX, 1);
  close(bodyP.rt.rtNode.scaleX, 0.785);
  // 第 13 期正文里，分别测量首尾假名中心之间的跨度。
  for (const [base, actual] of [['P', 41.75], ['X', 33.42], ['EX', 43.36], ['罠', 32.92]]) {
    close(span(find(card.cardTextNode, base)), actual, 0.25);
  }
  for (const item of [titleP, bodyP]) {
    assert.ok(span(item) > item.ruby.width);
    close(displacement(item), 0);
  }
  for (const base of ['EX', '罠']) close(find(card.cardTextNode, base).rt.rtNode.scaleX, 1);
  const vs = '[VS(ヴァンキッシュ・ソウル)]';
  card.setData({ name: 'Start for ' + vs + '!', cardText: 'の「' + vs + '」モンスター' });
  await card.ready;
  for (const line of [card.nameNode, card.cardTextNode]) {
    close(find(line, 'VS').rt.rtNode.scaleX, line === card.nameNode ? 0.8 : 0.785);
    checkLine(line);
  }
});

test('tight kana pairs leave room for bold strokes before centering and scaling the group', async t => {
  const card = await cardWith(t, { cardText: 'の[X(エクシーズ)]と[P(ペンデュラム)]と[星(ルタルー)]の' });
  const { getMeasurement, units } = getGlyphMeasurements('ygo-tip', fonts);
  const text = card.cardTextNode;
  for (const scale of [1, 0.75]) {
    card.setData({ bodyTextFontSizeScale: scale });
    await card.ready;
    const protectedPairs = [];
    for (const { rt } of text.flatItemList) {
      if (!rt.rtNode) continue;
      const { children } = rt.rtNode;
      const em = children[0].fontSize;
      close(children[0].x + children.at(-1).x + em, 0);
      for (let i = 1; i < children.length; i++) {
        const prev = children[i - 1];
        const next = children[i];
        const distance = getContourDistance(getMeasurement(prev.text).glyph, getMeasurement(next.text).glyph, units);
        const clearance = distance + ((next.x - prev.x) / em - 1) * 1000;
        assert.ok(clearance >= 64 - 1e-6);
        if (clearance < 64 + 1e-6) protectedPairs.push(prev.text + next.text);
      }
    }
    assert.deepEqual(protectedPairs, ['シー', 'ペン', 'ンデ', 'ルタ', 'ルー']);
    checkLine(text);
  }
});

test('neighboring shaped readings use their drawn widths across native measurement engines', t => {
  // CH03-JP052 中「召喚」处在 82.5% 的行内。两端测得的「かん」原生宽度相差约半个像素。
  const text = body(t, '[召(しょう)][喚(かん)]', { fontSize: 37.5, rtFontSize: 13.25 });
  const items = text.flatItemList.map((item, i) => ({
    ...item, adjacent: i > 0, center: 65.29 + i * 31.4, width: item.ruby.originalWidth * 0.825,
  }));
  const layout = {
    region: 'body', width: 160, fontSize: 37.5, fontSizeScale: 1, rubyEm: 13.25, maxLetterSpacing: 0, edgeOverhang: 0,
    parentMetrics: getGlyphMeasurements('ygo-jp', fonts),
    resolveRuby: createJpRubyResolver(getGlyphMeasurements('ygo-tip', fonts), 'body', 13.25, 37.5),
  };
  const positionsFor = width => {
    items[1].rt.width = width;
    return planJpReadings(items, layout).map(({ center, scale }) => [center, scale]);
  };
  const placed = positionsFor(25.97);
  assert.deepEqual(placed, positionsFor(26.5));
  assert.ok(placed[0][1] > 0.99 && placed[0][1] < 1);
  close(placed[1][1], 1);
});

test('neighboring readings move apart without narrowing independent groups on the same line', t => {
  const text = body(t, 'の[L(リンク)][召(しょう)][喚(かん)]を[竜(りゅう)]');
  const summon = find(text, '召');
  const shift = summon.rt.rtNode.x - nativeCenter(summon, text.fontSize);
  assert.ok(shift > 1 && shift < 1.5);
  close(displacement(find(text, 'L')), -shift);
  close(find(text, 'L').rt.rtNode.scaleX, 1);
  const original = span(find(text, '竜'));
  checkLine(text);
  text.set({ text: 'の[L(リンク)][L(リンク)][L(リンク)][L(リンク)]を[竜(りゅう)]' });
  checkLine(text);
  assert.ok(find(text, 'L').rt.rtNode.scaleX < 1);
  close(span(find(text, '竜')), original);
  close(find(text, '竜').rt.rtNode.x, nativeCenter(find(text, '竜'), text.fontSize));
});

test('isolated letters with long readings use independent Japanese side bearings and weighted avoidance', t => {
  const term = 'て[X(エクシーズ)][召(しょう)][喚(かん)]';
  const text = body(t, term);
  for (const scale of [1, 0.75]) {
    text.set({ fontSizeScale: scale });
    const letter = find(text, 'X');
    const summon = find(text, '召');
    const gap = (a, b) => (b.ruby.rubyNode.x - a.ruby.rubyNode.x - a.ruby.width) / scale;
    // BLZD-JP006 末行，排除整行字距后的实测附加间距约为 7.0 和 4.2 px。
    close(gap(find(text, 'て'), letter), 7, 0.3);
    close(gap(letter, summon), 4.2, 0.3);
    close(letter.ruby.paddingLeft, 0);
    close(letter.ruby.paddingRight, 0);
    assert.ok(displacement(letter) < 0 && displacement(summon) > -displacement(letter));
    close(find(text, '喚').rt.rtNode.x, nativeCenter(find(text, '喚'), text.fontSize * scale));
    checkLine(text);
  }
  text.set({ fontSizeScale: 1, text: 'て[X(エクシーズ)][素(そ)][材(ざい)]' });
  close(displacement(find(text, 'X')), 0);
  for (const base of ['素', '材']) close(find(text, base).rt.rtNode.x, nativeCenter(find(text, base), text.fontSize));
  text.set({ text: 'の[P(ペンデュラム)][召(しょう)][喚(かん)]' });
  assert.ok(displacement(find(text, '召')) > 5);
  assert.ok(Math.abs(displacement(find(text, '喚'))) <= 2.6 + 1e-5);
  checkLine(text);
});

test('isolated letters keep their body positions when the reading size changes on a compressed line', t => {
  const text = body(t, 'この[L(リンク)]モンスターを[手(て)][札(ふだ)]に[加(くわ)]える。', {
    width: 390, height: 45, fontSize: 37.5, lineHeight: 1.2, textAlign: 'justify', punctuationTrim: 'both',
  });
  const base = positions(text);
  for (const rtFontSize of [13.25, 12.4]) {
    text.set({ rtFontSize });
    const link = find(text, 'L');
    assert.deepEqual(positions(text), base);
    assert.ok(link.ruby.rubyNode.scaleX < 0.8);
    close(link.rt.rtNode.scaleX, 1);
    close(span(link), rtFontSize * 1.72, 0.02);
    checkLine(text);
  }
});

test('mixed letter spacing excludes short, grouped and explicit readings and never leaks into titles', t => {
  const value = body(t, 'の[X(エクシーズ)]モ');
  for (const [text, options] of [
    ['の[X(え)]モ', {}], ['の[EX(エクストラ)]モ', {}], ['の[X(エクシーズ)]モ', { rtScaleXOverride: 1 }],
    ['の[X(エクシーズ)]モ', { rtScaleXOverride: null, jpParagraph: undefined }],
  ]) {
    value.set({ text, ...options });
    for (const ruby of value.rubyList) close(ruby.gapBefore ?? 0, 0);
  }
  value.set({ jpTitle: true, sideBearingMode: 'title' });
  const title = positions(value);
  value.set({ text: 'のXモ' });
  assert.deepEqual(positions(value), title);
  value.set({ text: 'の[X(エクシーズ)]モ', jpTitle: false, sideBearingMode: 'optical', jpParagraph: {} });
  assert.ok(find(value, 'X').ruby.gapBefore > 6);
});

test('a very narrow line retains the independent letter spacing while only the readings condense further', t => {
  const sample = 'の[P(ペンデュラム)]モンスター';
  const text = body(t, sample.repeat(5), { width: 160, height: 45 });
  for (const { ruby, rt } of text.flatItemList.filter(item => item.rt.text)) {
    assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX < 0.6);
    close(ruby.gapBefore / ruby.rubyNode.scaleX, 7, 0.2);
    close(ruby.paddingLeft + ruby.paddingRight, 0);
  }
  checkLine(text, 0.75 * text.rtFontSize);
  text.set({ text: sample, width: 500, height: 270 });
  const letter = find(text, 'P');
  close(letter.rt.rtNode.scaleX, 0.785);
  close(letter.ruby.gapBefore, 7, 0.2);
  checkLine(text);
});

test('line-initial X can overhang the effect frame while the following short reading stays close', t => {
  const text = body(t, '[X(エクシーズ)][素(そ)][材(ざい)]としている場合、');
  for (const [rtFontSize, fontSizeScale] of [[13, 1], [12, 1], [13, 0.75]]) {
    text.set({ rtFontSize, fontSizeScale });
    const x = find(text, 'X');
    close(x.ruby.rubyNode.x, 0);
    const start = x.rt.rtNode.getBounds('content', 'local').x;
    const em = rtFontSize * fontSizeScale;
    assert.ok(start < 0 && start >= -0.75 * em - 1e-5);
    assert.ok(Math.abs(displacement(find(text, '素'))) <= 0.2 * em + 1e-5);
    checkLine(text, 0.75 * em);
  }
  text.set({ jpParagraph: undefined });
  checkLine(text);
});

test('effect and pendulum readings borrow available space and continue narrowing at constant body width', t => {
  for (const pendulum of [false, true]) {
    const text = body(t, '', { jpParagraph: { pendulum }, rtFontSize: pendulum ? 12 : 13 });
    for (const [base, suffix] of [['XG', 'の'], ['儀', '[式(しき)]']]) {
      let previous = 0;
      for (let n = 4; n <= 20; n++) {
        text.set({ text: `の[${base}(${'あ'.repeat(n)})]${suffix}` });
        const { ruby, rt: { rtNode } } = find(text, base);
        const width = rtNode.getBounds('content', 'local').width;
        assert.ok(width >= previous - 1e-5);
        assert.ok(rtNode.scaleX > 0 && rtNode.scaleX <= 1);
        close(ruby.paddingLeft, 0);
        close(ruby.paddingRight, 0);
        if (n === 20) assert.ok(rtNode.scaleX < 0.6);
        checkLine(text);
        previous = width;
      }
    }
  }
});

test('long kana and mixed readings leave the original line breaks, parent positions and short neighbors intact', t => {
  const ritual = reading => 'カード１[枚(まい)]で[儀(' + reading + ')][式(しき)][召(しょう)][喚(かん)]の';
  for (const wrap of [false, true]) {
    const sample = reading => wrap ? 'このカードは魔法カードである。' + 'モンスター'.repeat(4) + ritual(reading) + 'モンスター'.repeat(8) : ritual(reading);
    const text = body(t, sample('ぎ'), { textAlign: 'justify' });
    for (const pendulum of [false, true]) {
      text.set({ jpParagraph: { pendulum }, rtFontSize: pendulum ? 12 : 13, width: pendulum ? 950 : 1172 });
      const original = positions(text);
      for (const reading of ['ぎ5666666555666656', 'ぎ' + 'あ'.repeat(16)]) {
        text.set({ text: sample(reading) });
        const item = find(text, '儀');
        const node = item.rt.rtNode;
        assert.ok(node.scaleX > 0 && node.scaleX < 0.4);
        assert.deepEqual(positions(text), original);
        close(item.ruby.paddingLeft + item.ruby.paddingRight, 0);
        close(displacement(item), 0, 0.5);
        for (const base of ['枚', '式', '喚']) {
          const neighbor = find(text, base);
          close(displacement(neighbor), 0, 0.5);
          close(neighbor.rt.rtNode.scaleX, 1);
        }
        assert.ok(text.bounds.width <= text.width + 1e-5);
        checkLine(text, 0.75 * text.rtFontSize);
      }
      text.set({ text: sample('ぎ') });
      assert.deepEqual(positions(text), original);
    }
  }
});

test('a long reading alone cannot force more paragraph compression', t => {
  for (const pendulum of [false, true]) {
    const lineHeight = pendulum ? 1.14 : 1.18;
    const reading = pendulum ? 'あ'.repeat(52) : 'び'.repeat(35);
    const sample = r => 'モンスター'.repeat(3) + `[儀(${r})][式(しき)]` + 'デッキ'.repeat(9);
    const text = body(t, sample('ぎ'), {
      width: 350, height: 4 * 38 * lineHeight, lineHeight, textAlign: 'justify',
      rtFontSize: pendulum ? 12 : 13, jpParagraph: { pendulum },
    });
    const original = positions(text);
    text.set({ text: sample(reading) });
    const { ruby, rt } = find(text, '儀');
    assert.deepEqual(positions(text), original);
    assert.equal(text.currentLine, 3);
    assert.ok(text.lastSegmentScaleX < 1 && text.bounds.width <= text.width + 1e-5);
    assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX < 0.2);
    close(ruby.paddingLeft + ruby.paddingRight, 0);
    close(find(text, '式').rt.rtNode.scaleX, 1);
    checkLine(text, 0.75 * text.rtFontSize);
  }
});

test('a reading wider than an entire effect line only shrinks horizontally', t => {
  const text = body(t, `[儀(${'あ'.repeat(28)})]`, { width: 120 });
  const node = find(text, '儀').rt.rtNode;
  assert.ok(node.scaleX > 0 && node.scaleX < 0.2);
  close(node.children[0].fontSize, text.rtFontSize);
  checkLine(text, 0.75 * text.rtFontSize);
  text.set({ text: '[儀(ぎ)]' });
  close(find(text, '儀').rt.rtNode.fontSize, text.rtFontSize);
});

test('ruby follows font availability and incremental paint, while explicit overrides and clusters stay native', t => {
  const loadedFonts = new Map([['ygo-jp', fonts.get('ygo-jp')]]);
  const text = withTextLayoutContext({ fontVersion: 0, loadedFonts }, () => body(t, '[竜(りゅう)]'));
  const reading = () => text.flatItemList[0].rt.rtNode;
  assert.equal(reading().tag, 'Text');
  withTextLayoutContext({ fontVersion: 1, loadedFonts: fonts }, () => text.set({}));
  const run = reading();
  assert.equal(run.children.length, 3);
  text.set({ rtColor: '#123456' });
  assert.equal(run, reading());
  assert.ok(run.children.every(glyph => glyph.fill === '#123456'));
  text.set({ rtScaleXOverride: 1.2 });
  assert.ok(run.destroyed);
  close(reading().scaleX, 1.2);
  text.set({ rtScaleXOverride: null, rtLetterSpacing: 1 });
  close(reading().letterSpacing, 1);
  text.set({ rtLetterSpacing: 0, text: '[字(か\u3099な)]' });
  assert.equal(reading().text, 'か\u3099な');
  text.set({ text: '[竜(りゅう)]', jpParagraph: undefined });
  assert.equal(reading().tag, 'Text');
});
