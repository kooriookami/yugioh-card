import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { useCanvas } from '#leafer';
import skia from 'skia-canvas';
import { YugiohCard } from '../../../index.ts';
import { CompressText } from '../compress-text.ts';
import { getGlyphMeasurements } from '../glyph-metrics.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';
import { withTextLayoutContext } from '../layout-context.ts';
import { distributeJpGaps, jpParagraph } from '../layout/jp-paragraph.ts';

useCanvas('skia', skia);
const resourcePath = path.resolve('src/assets/yugioh-card');
const fonts = getNodeFontResource(path.join(resourcePath, 'yugioh/font'), skia);
const [field, continuous, link, pendulum, dragon] = JSON.parse(fs.readFileSync(new URL('../../../../play/jp-paragraphs.json', import.meta.url), 'utf8'));

const rows = text => [...text.rubyLineMap.values()].map(line => line.map(r => r.text).join('').replace(/\n$/u, ''));
// 保留母字组和断点，用空读音对照正文布局，避免通用注音的补白参与比较。
const withoutReadings = text => text.replace(/\([^()]*\)\]/gu, '()]');
const placements = text => text.rubyList.map(r => [r.line, r.rubyNode.x, r.width, r.rubyNode.scaleX]);
const ends = (text, skip = 0) => {
  let count = 0;
  return rows(text).slice(skip).map(line => count += Array.from(line).length);
};
const close = (v, w) => assert.ok(Math.abs(v - w) < 1e-6, [v, w].join(' ≠ '));
const firstBaseline = text => text.y + text.getLineHeight() / 2 + text.fontSize * 0.35;
const glyphBaseline = node => {
  const glyph = node.children?.[0] ?? node;
  return node.y + (glyph === node ? 0 : glyph.y) + glyph.lineHeight / 2 + glyph.fontSize * 0.35;
};
const checkReadings = (text, size, rise) => {
  const readings = text.flatItemList.filter(({ rt }) => rt.rtNode);
  assert.ok(readings.length);
  for (const { ruby, rt } of readings) {
    const glyph = rt.rtNode.children?.[0] ?? rt.rtNode;
    close(glyph.fontSize, size * text.fontSizeScale);
    close(glyphBaseline(ruby.rubyNode) - glyphBaseline(rt.rtNode), rise * text.fontSizeScale);
  }
};
const ink = (text, ruby, index) => {
  const { getMeasurement, units } = getGlyphMeasurements(text.fontFamily, fonts.fonts);
  const { node } = ruby.bodyRun.segments.at(index);
  const raw = getMeasurement(node.text);
  const origin = ruby.rubyNode.x + node.x * ruby.rubyNode.scaleX;
  const unit = node.fontSize * node.scaleX * ruby.rubyNode.scaleX / units;
  return { origin, left: origin + raw.left * unit, right: origin + (raw.advance - raw.right) * unit };
};
const effect = 'このカードをデッキに戻して発動できる。';
const fieldEnds = [33, 70, 107, 144, 179, 216, 245];
const readyCard = async (t, data) => {
  const card = new YugiohCard({
    skia, resourcePath, data: { ...data, renderScale: 0.15, artwork: path.resolve('src/assets/image/blue-eyes.jpg') },
  });
  t.after(() => card.leafer.destroy(true));
  await card.ready;
  return card;
};
const config = {
  fontFamily: 'ygo-jp', sideBearingMode: 'optical', punctuationTrim: 'both', textAlign: 'justify',
  fontSize: 37.5, rtFontSize: 13, rtOffsetY: -6, lineHeight: 1.2, width: 1174, height: 370.125, bottomClearance: 2,
  text: field.cardText, jpParagraph: {},
};
const make = (t, overrides = {}) => {
  const text = new CompressText({ ...config, ...overrides });
  t.after(() => text.destroy());
  return text;
};

test('body rows align the first pen and final ink, including signed offsets and partial punctuation space', t => {
  const text = make(t, { width: 350, text: '' });
  for (const first of ['日', '高', 'ア', '１', '●', '①', '「']) {
    text.set({ text: first + 'モンスター' + effect.repeat(2) });
    const row = text.rubyLineMap.get(0);
    const start = ink(text, row[0], 0);
    if (first === '①') close(start.left, 0);
    else if (first === '「') close(start.left, 0.1 * text.fontSize);
    else close(start.origin, 0);
    close(ink(text, row.at(-1), -1).right, text.width);
    close(text.getLineRemainWidth(row), 0);
  }
  for (const mark of ['・', '：', '；', '。']) {
    text.set({ text: 'アモンスター' + mark + '\n' + effect.repeat(2) });
    const row = text.rubyLineMap.get(0);
    const end = ink(text, row.at(-2), -1).right;
    const tail = mark === '。' ? 0 : 0.22 * text.fontSize;
    close(text.width - text.getLineRemainWidth(row), end + tail);
  }
});

test('free endings target 3u per gap after line selection and respect the available clearance', t => {
  const text = make(t, { width: 318, text: '日'.repeat(39) });
  for (const shrink of [undefined, 0, 1, 55]) {
    text.set({ jpParagraph: { shrink } });
    assert.deepEqual(ends(text), [10, 20, 30, 39]);
    const last = text.rubyList.at(-1);
    const target = Math.min(shrink ?? 3, 3);
    close(last.gapBefore, (last.pairGapEm - target / 1000) * text.fontSize);
    close(ink(text, text.rubyLineMap.get(0).at(-1), -1).right, text.width);
  }
  // 第一段不收紧就会超宽，必须保留超过 3u 的收紧量。
  text.set({ text: '日'.repeat(10) + '\n' + '日'.repeat(39), width: 309, jpParagraph: {} });
  const first = text.rubyLineMap.get(0);
  assert.equal(rows(text)[0], '日'.repeat(10));
  close(text.getLineRemainWidth(first), 0);
  const last = first.at(-2);
  assert.ok(last.gapBefore < (last.pairGapEm - 0.003) * text.fontSize);

  // 整段横压时连末行也要填满。行首、行尾的偏移随该行实际倍率换算。
  text.set({ text: '日'.repeat(36), width: 318, height: 3 * text.getLineHeight() });
  assert.ok(text.lastSegmentScaleX < 1);
  for (const row of text.rubyLineMap.values()) {
    close(ink(text, row[0], 0).origin, 0);
    close(ink(text, row.at(-1), -1).right, text.width);
  }
});

test('Japanese effects plan the entire paragraph and apply tracking inside unbreakable groups', async t => {
  const card = await readyCard(t, field);
  const text = card.cardTextNode;
  assert.deepEqual(ends(text), fieldEnds);
  assert.ok(rows(text)[1].endsWith('できる。その'));
  assert.ok(rows(text)[2].endsWith('「アシュトラ」'));
  close(text.bounds.width, 1174);
  close(text.bounds.height, 7 * 45);
  close(text.lastSegmentScaleX, 1);
  // 同一个不可断的「カー」在首行放宽，第二行收紧，末行自然收尾。
  const step = index => {
    const ruby = text.rubyLineMap.get(index).find(r => r.text === 'カー');
    const [a, b] = ruby.rubyNode.children;
    return b.x - a.x;
  };
  assert.ok(step(0) > step(6) && step(6) > step(1));
  assert.ok(text.getLineRemainWidth(text.rubyLineMap.get(6)) > 100);
  assert.match((await card.leafer.export('png', { screenshot: true })).data, /^data:image\/png;base64,/);
  const group = text.group;
  card.setData({ password: '12345678' });
  await card.ready;
  assert.equal(text.group, group);
});

test('a short final line competes on paragraph cost and can still fit a lower line budget', async t => {
  const card = await readyCard(t, continuous);
  const text = card.cardTextNode;
  // BETB-JP060 实卡是五行。统一评分在常规栏宽下保留七字末行。
  const standard = [33, 70, 108, 142, 176, 183];
  assert.deepEqual(ends(text), standard);
  close(text.lastSegmentScaleX, 1);
  assert.ok(text.getLineRemainWidth(text.rubyLineMap.get(5)) > text.width / 2);
  const height = text.height;
  text.set({ height: 5 * text.getLineHeight() });
  assert.deepEqual(ends(text), [37, 74, 113, 148, 183]);
  close(text.lastSegmentScaleX, 0.97);
  text.set({ width: 1180 });
  assert.deepEqual(ends(text), [33, 70, 110, 146, 183]);
  close(text.lastSegmentScaleX, 1);
  text.set({ height });
  assert.deepEqual(ends(text), standard);
  text.set({ width: config.width });
  assert.deepEqual(ends(text), standard);
  card.setData({ cardTextAlign: 'left' });
  await card.ready;
  assert.deepEqual(ends(text), [35, 70, 105, 140, 174, 183]);
  card.setData({ cardTextAlign: 'justify' });
  await card.ready;
  assert.deepEqual(ends(text), standard);
});

test('only a wrapped material paragraph gets its own single-line fit', t => {
  // INFO-JP034 的素材。给效果段留足行数，单独检查首段处理。
  const material = 'ドラゴン[族(ぞく)]・[光(ひかり)][属(ぞく)][性(せい)]・レベル８モンスター＋ドラゴン[族(ぞく)]・[闇(やみ)][属(ぞく)][性(せい)]・レベル８モンスター';
  const body = effect.repeat(5);
  const source = material + '\n' + body;
  const text = make(t, { text: source });
  const natural = rows(text);
  assert.deepEqual(natural.slice(0, 2).map(row => row.length), [34, 5]);
  text.set({ jpParagraph: { material: true } });
  assert.deepEqual(rows(text), [natural[0] + natural[1], ...natural.slice(2)]);
  const firstScale = text.rubyList[0].rubyNode.scaleX;
  assert.ok(firstScale >= jpParagraph.minScale && firstScale < 1);
  close(text.lastSegmentScaleX, 1);
  assert.equal(text.segmentScaleX.size, 0);
  const fitted = placements(text);
  text.set({ compressSegments: [1] });
  assert.ok(text.segmentScaleX.get(0) < 1);
  text.set({ compressSegments: [] });
  assert.deepEqual(placements(text), fitted);

  // 无素材分界，或首段已含效果内容，均不应把整段挤成一行。
  for (const first of [material, material + '。\n' + body, '①：' + source, '●' + source]) {
    text.set({ text: first });
    assert.equal(text.rubyList[0].rubyNode.scaleX, 1);
    assert.ok(rows(text)[0].length < 39);
  }
});

test('Japanese effects retry an infeasible line only when spacing is automatic', t => {
  // LPG1-JP018 的开头。第 32 和第 40 字间的引号与注音组都不能拆开。
  const prefix = '①：このカードが墓地に存在する限り１度だけ、自分はレベル５以上の';
  const text = make(t, { text: prefix + '「[E・HERO(エレメンタルヒーロー)]」' + effect });
  assert.equal(rows(text)[0], prefix + '「E・HERO」');
  close(text.lastSegmentScaleX, 1);
  close(text.getLineRemainWidth(text.rubyLineMap.get(0)), 0);
  const automatic = placements(text);
  for (const shrink of [0, jpParagraph.shrink]) {
    text.set({ jpParagraph: { shrink } });
    assert.equal(rows(text)[0], prefix);
  }
  text.set({ jpParagraph: {} });
  assert.deepEqual(placements(text), automatic);
});

test('INFO-JP057 saves a line in the first list item without squeezing the last item', async t => {
  const card = await readyCard(t, dragon);
  const text = card.cardTextNode;
  const actual = rows(text);
  assert.deepEqual(actual.map(row => row.length), [35, 21, 38, 36, 35, 26, 34, 21]);
  assert.ok(actual[2].endsWith('そのモンスターとは'));
  assert.deepEqual(actual.map(row => row.startsWith('●')), [false, false, true, false, true, false, true, false]);
  close(text.fontSize, 37.5);
  close(text.bounds.width, 1174);
  close(text.bounds.height, 8 * 45);
  close(text.lastSegmentScaleX, 1);
  let previous;
  for (const { ruby, rt } of text.flatItemList) {
    if (ruby.bodyRun) close(ruby.rubyNode.scaleX, 1);
    if (!rt.rtNode) continue;
    const rect = rt.rtNode.getBounds('content', 'local');
    if (previous?.line === ruby.line) assert.ok(rect.x >= previous.right - 1e-5);
    previous = { line: ruby.line, right: rect.x + rect.width };
  }
  const original = placements(text);
  // 较窄时改变首个条目的断点，放宽高度后允许这个条目单独占三行。
  text.set({ width: 1150 });
  assert.deepEqual(rows(text).map(row => row.length), [35, 21, 37, 37, 35, 26, 34, 21]);
  text.set({ width: config.width, height: 9 * text.getLineHeight() });
  assert.deepEqual(rows(text).map(row => row.length), [35, 21, 36, 34, 4, 35, 26, 34, 21]);
  text.set({ height: config.height, jpParagraph: { shrink: 55 } });
  assert.deepEqual(rows(text).slice(2, 4).map(row => row.length), [37, 37]);
  text.set({ jpParagraph: { shrink: 0 } });
  assert.ok(text.lastSegmentScaleX < 0.7);
  text.set({ width: config.width, jpParagraph: {} });
  assert.deepEqual(placements(text), original);
});

test('two paragraphs can each save a line, preserving material and explicit blank lines', t => {
  const [lead, item] = dragon.cardText.split('\n');
  const text = make(t, {
    text: ['素材', item, '', lead, item].join('\n'), jpParagraph: { material: true },
  });
  assert.deepEqual(rows(text).map(row => row.length), [2, 38, 36, 0, 35, 21, 38, 36]);
  assert.equal(rows(text)[0], '素材');
  assert.equal(rows(text)[3], '');
  assert.ok(text.rubyList.filter(r => r.bodyRun).every(r => r.rubyNode.scaleX === 1));

  // A one-line condition leaves only one flexible paragraph, with its usual scale.
  text.set({ text: '説明\n' + item, height: 3 * text.getLineHeight(), jpParagraph: {} });
  const single = make(t, { width: text.width, text: item, height: 2 * text.getLineHeight() });
  assert.deepEqual(rows(text).slice(1), rows(single));
  assert.ok(single.lastSegmentScaleX < 1);
  close(text.lastSegmentScaleX, single.lastSegmentScaleX);
});

test('overflow beyond the spacing limit uses horizontal compression only where needed', t => {
  const items = [42, 42, 35].map(n => '●' + '日'.repeat(n));
  const text = make(t, { text: items.join('\n'), height: 3 * config.fontSize * config.lineHeight });
  assert.deepEqual(rows(text), items);
  close(text.lastSegmentScaleX, 1);
  for (const [index, line] of text.rubyLineMap) {
    close(line[0].rubyNode.scaleX, 1);
    if (index < 2) assert.ok(line[1].rubyNode.scaleX < 1);
    else close(line[1].rubyNode.scaleX, 1);
    assert.ok(text.getLineRemainWidth(line) >= -1e-5);
  }
  const overrides = { text: dragon.cardText, compressSegments: [2] };
  const explicit = make(t, overrides);
  const plain = make(t, { ...overrides, text: withoutReadings(overrides.text), jpParagraph: undefined });
  assert.deepEqual(placements(explicit), placements(plain));
  assert.ok(explicit.segmentScaleX.get(1) < 0.5);
  assert.deepEqual(explicit.segmentScaleX, plain.segmentScaleX);
});

test('the material line and circled numbers stay at full scale, adjacent ruby does not overlap', async t => {
  const card = await readyCard(t, link);
  const text = card.cardTextNode;
  assert.equal(rows(text)[0], '恐竜族モンスターを含むモンスター２体');
  assert.deepEqual(ends(text, 1), [43, 85, 129, 172, 216]);
  close(card.monsterTypeLineNode.y, 1530);
  close(text.x, 109);
  close(firstBaseline(text), 1619.125);
  close(text.y + text.height, 1845);
  close(text.getLineHeight(), 265 / 6);
  close(firstBaseline(text) + 5 * text.getLineHeight(), 1839 + 23 / 24);
  close(text.lastSegmentScaleX, 0.8);
  checkReadings(text, 13.25, 29.125);
  assert.ok(text.bounds.height <= text.getHeightLimit());
  close(text.bounds.width, text.width);
  let count = 0;
  let prev;
  for (const { ruby, rt } of text.flatItemList) {
    if (ruby.text === '\n') continue;
    const fixed = ruby.line === 0 || /[①②]/u.test(ruby.text);
    close(ruby.rubyNode.scaleX, fixed ? 1 : 0.8);
    if (!rt.rtNode) continue;
    const rect = rt.rtNode.getBounds('content', 'local');
    if (prev?.line === ruby.line) assert.ok(rect.x >= prev.right - 1e-5, ruby.text);
    assert.ok(rect.x >= -1e-5 && rect.x + rect.width <= text.width + 1e-5);
    assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX <= 1);
    prev = { line: ruby.line, right: rect.x + rect.width };
    count++;
  }
  assert.equal(count, 80);
  card.setData({ cardLayout: 'spell', cardText: field.cardText });
  await card.ready;
  assert.equal(text.currentLine, 6);
  close(firstBaseline(text), 1579.5);
  close(text.y + text.height, 1914);
  close(text.getLineHeight(), 45);
  close(text.lastSegmentScaleX, 1);
  checkReadings(text, 13.25, 29.125);
});

test('spell text overrides apply separately from monsters without a type line and reset on language changes', async t => {
  const card = await readyCard(t, { language: 'jp', cardLayout: 'monster', monsterTypeLine: '', cardText: effect });
  const text = card.cardTextNode;
  close(text.y, 1545);
  close(text.getLineHeight(), 265 / 6);
  const capacity = () => Math.floor(text.getHeightLimit() / text.getLineHeight());
  assert.equal(capacity(), 6);
  card.setData({ showBattleStats: false, cardLayout: 'pendulum' });
  await card.ready;
  close(text.y + text.height, 1912);
  assert.equal(capacity(), 8);
  card.setData({ monsterTypeLine: 'ドラゴン族／効果' });
  await card.ready;
  assert.equal(capacity(), 7);
  card.setData({ cardLayout: 'spell' });
  await card.ready;
  close(text.y, 1543.875);
  close(text.getLineHeight(), 45);
  assert.equal(capacity(), 8);
  card.setData({ language: 'en', cardText: 'Draw a card.' });
  await card.ready;
  close(text.x, 112.5);
  close(text.width, 1170);
  close(text.y, 1531.5);
  close(text.getLineHeight(), 42.5);
  assert.equal(capacity(), 8);
  card.setData({ language: 'jp', cardText: effect });
  await card.ready;
  close(text.x, 109);
  close(text.width, 1174);
  close(text.y, 1543.875);
  close(text.getLineHeight(), 45);
  assert.equal(capacity(), 8);
});

test('Japanese pendulum effects use their own line height and spacing budget above the monster text', async t => {
  const card = await readyCard(t, { ...pendulum, monsterTypeLine: '魔法使い族／ペンデュラム／効果', cardText: field.cardText });
  const upper = card.pendulumEffectNode;
  const lower = card.cardTextNode;
  const expected = [27, 54, 84, 114, 121];
  assert.deepEqual(ends(upper), expected);
  close(upper.x, 218);
  close(upper.width, 952);
  close(firstBaseline(upper), 1322.5);
  close(upper.y + upper.height, 1505);
  assert.equal(upper.fontSize, 37.5);
  checkReadings(upper, 12.4, 29.925);
  close(upper.bounds.height, 5 * 130 / 3);
  close(lower.x, 109);
  close(lower.width, 1174);
  close(firstBaseline(lower), 1617.875);
  assert.equal(lower.fontSize, 37.5);
  checkReadings(lower, 13.25, 29.125);
  close(lower.getLineHeight(), 265 / 6);
  const { rtNode } = upper.flatItemList.find(({ ruby }) => ruby.text === 'P').rt;
  close(rtNode.scaleX, 0.785);
  assert.ok(Math.abs((rtNode.children.at(-1).x - rtNode.children[0].x) * rtNode.scaleX - 39) < 0.1);

  // 在 965px 的临界宽度下，只有灵摆栏的 90u 扩张额度足以在第一个句号处断行。
  upper.set({ width: 965 });
  assert.equal(ends(upper)[0], 27);
  upper.set({ jpParagraph: {} });
  assert.equal(ends(upper)[0], 30);
  upper.set({ width: 952, jpParagraph: { pendulum: true } });
  assert.deepEqual(ends(upper), expected);

  card.setData({ cardLayout: 'trap' });
  await card.ready;
  close(lower.y, 1543.875);
  close(lower.getLineHeight(), 45);
  checkReadings(lower, 13.25, 29.125);
  assert.deepEqual(ends(lower), fieldEnds);
  card.setData({ cardLayout: 'pendulum', textStylePreset: 'custom1' });
  await card.ready;
  close(upper.x, 222);
  close(upper.width, 950);
  close(lower.x, 111);
  close(lower.width, 1172);
  close(upper.y, 1285);
  close(lower.y, 1581);
  close(upper.getLineHeight(), 38 * 1.15);
  close(lower.getLineHeight(), 38 * 1.15);
  card.setData({ textStylePreset: 'custom2' });
  await card.ready;
  close(upper.y, 1286);
  close(lower.y, 1584);
  close(upper.getLineHeight(), 36 * 1.2);
  close(lower.getLineHeight(), 36 * 1.2);
  card.setData({ textStylePreset: '' });
  await card.ready;
  assert.deepEqual(ends(upper), expected);
  close(upper.x, 218);
  close(firstBaseline(upper), 1322.5);
  close(lower.x, 109);
  close(firstBaseline(lower), 1617.875);
  close(lower.getLineHeight(), 265 / 6);
  card.setData({ bodyTextFontSizeScale: 0.75 });
  await card.ready;
  checkReadings(upper, 12.4, 29.925);
  checkReadings(lower, 13.25, 29.125);
});

test('font arrival recomposes once, and explicit spacing controls keep their own layout', t => {
  const text = withTextLayoutContext({ fontVersion: 0, loadedFonts: new Map() }, () => make(t));
  assert.ok(text.rubyList.every(r => !r.bodyRun));
  withTextLayoutContext({ fontVersion: 1, loadedFonts: fonts.fonts }, () => text.set({}));
  assert.deepEqual(ends(text), fieldEnds);
  text.set({ jpParagraph: { shrink: 0 } });
  assert.deepEqual(ends(text), [33, 66, 100, 137, 173, 207, 242, 245]);
  for (const extra of [
    { textAlign: 'left' }, { compressSegments: [1] }, { letterSpacing: 1 }, { strokeWidth: 1 },
    { sideBearingMode: 'title' }, { sideBearingMode: 'native' }, { text: 'す'.repeat(500) },
    { text: field.cardText + '葛\u{E0100}' },
  ]) {
    const actual = make(t, extra);
    const generic = make(t, { ...extra, text: withoutReadings(extra.text ?? field.cardText), jpParagraph: undefined });
    assert.deepEqual(rows(actual), rows(generic));
    close(actual.bounds.width, generic.bounds.width);
    close(actual.lastSegmentScaleX, generic.lastSegmentScaleX);
  }
});

test('paragraph boundaries preserve explicit empty lines and font size changes', t => {
  const text = make(t, { text: '素材\n\n' + field.cardText, height: 410 });
  assert.deepEqual(rows(text).slice(0, 2), ['素材', '']);
  assert.deepEqual(ends(text, 2), fieldEnds);
  text.set({ fontSizeScale: 0.8 });
  assert.ok(text.currentLine < 8);
  text.set({ fontSizeScale: 1 });
  assert.deepEqual(ends(text, 2), fieldEnds);
});

test('body spacing for long readings stays inside the line while ruby can overhang both edges', t => {
  const p = '[P(ペンデュラム)]';
  const base = 'PモンスターとPモンスターを選ぶ。' + effect;
  const text = make(t, { text: base, width: 240, height: 270 });
  const before = rows(text);
  assert.equal(before[0], 'PモンスターとP');
  const otherLines = () => placements(text).filter(([line]) => line > 0).flat();
  const original = otherLines();
  const firstGap = text.rubyList[1].gapBefore;
  text.set({ text: base.replaceAll('P', p) });
  assert.deepEqual(rows(text), before);
  const current = otherLines();
  assert.equal(current.length, original.length);
  current.forEach((v, i) => close(v, original[i]));
  assert.ok(text.rubyList[1].gapBefore > firstGap);
  for (const scale of [1, 0.85]) {
    text.set({ fontSizeScale: scale, width: 240 * scale, height: 270 * scale });
    const line = text.rubyLineMap.get(0);
    const [left, right] = text.flatItemList.filter(item => item.rt.text);
    const overhang = 0.75 * text.rtFontSize * scale;
    close(left.ruby.rubyNode.x, 0);
    close(ink(text, right.ruby, -1).right, text.width);
    close(text.rubyLineMap.get(1)[0].gapBefore, 0);
    close(left.ruby.paddingLeft, 0);
    close(right.ruby.paddingRight, 0);
    close(text.getLineRemainWidth(line), 0);
    close(text.bounds.width, text.width);
    for (const { ruby, rt } of [left, right]) {
      const box = rt.rtNode.getBounds('content', 'local');
      const distance = rt === left.rt ? -box.x : box.x + box.width - text.width;
      assert.ok(Math.abs(distance - overhang) < 1e-5);
      assert.ok(Math.abs(rt.rtNode.x - ruby.rubyNode.x - ruby.width / 2) <= text.fontSize * scale / 4);
      assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX < 1);
    }
  }
});

test('adjacent readings at either end of the material line cannot shift the base or change the breaks', t => {
  for (const material of ['XXモンスター２体', 'モンスター２体XX']) {
    const sample = reading => material.replaceAll('X', `[X(${reading})]`) + '\n' + effect;
    const text = make(t, { text: sample('え'), width: 285, height: 270, jpParagraph: { material: true } });
    for (const shrink of [undefined, 0]) {
      text.set({ text: sample('え'), jpParagraph: { material: true, shrink } });
      const original = placements(text);
      text.set({ text: sample('エクシーズ') });
      assert.deepEqual(placements(text), original);
      const [first, second] = text.flatItemList.filter(item => item.rt.text);
      const [a, b] = [first, second].map(({ ruby, rt }) => {
        close(ruby.paddingLeft + ruby.paddingRight, 0);
        assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX < 0.8);
        return rt.rtNode.getBounds('content', 'local');
      });
      assert.ok(a.x >= -9.75 && b.x + b.width <= text.width + 9.75);
      assert.ok(a.x + a.width + jpParagraph.rubyGap <= b.x + 1e-5);
    }
  }
});

test('a compressed line can use the edge allowance to keep adjacent readings apart', t => {
  const base = 'X召喚に成功した場合、' + effect + 'カードをデッキに戻す。';
  const text = make(t, { text: base, width: 390, height: 3 * config.fontSize * config.lineHeight });
  const before = rows(text);
  const scale = text.lastSegmentScaleX;
  assert.ok(scale < 1);
  text.set({ text: base.replace('X召喚', '[X(エクシーズ)][召(しょう)][喚(かん)]') });
  // 增加 X 与召之间的间隔后，整段需要多压缩一个步长。
  close(text.lastSegmentScaleX, scale - jpParagraph.scaleStep);
  assert.deepEqual(rows(text), before);
  const first = text.flatItemList[0];
  assert.ok(Math.abs(first.rt.rtNode.x - first.ruby.width / 2) <= text.fontSize / 4);
  close(first.ruby.paddingLeft, 0);
  close(first.rt.rtNode.getBounds('content', 'local').x, -9.75);
  let edge = -9.75;
  for (const { rt } of text.flatItemList.slice(0, 3)) {
    const rect = rt.rtNode.getBounds('content', 'local');
    assert.ok(rect.x >= edge - 1e-5);
    edge = rect.x + rect.width + jpParagraph.rubyGap;
  }
});

test('a native digit inside a mixed reading keeps its measured width and the planned breaks', t => {
  const text = make(t, {
    text: '[K9(ケーナイン)]モンスターを対象として発動できる。' + effect, width: 320, height: 270,
  });
  assert.equal(rows(text)[0], 'K9モンスターを対象');
  assert.equal(rows(text).length, 4);
  const group = text.rubyList[0];
  const digit = group.rubyNode.children.at(-1);
  assert.equal(digit.text, '9');
  close(digit.scaleX, 1);
  close(digit.x + digit.getBounds('content', 'local').width, group.width);
});

test('Japanese paragraphs keep native digits together and only shrink gaps with known contours', t => {
  const text = make(t, { text: '日日日日101' + '星'.repeat(10), width: 219 });
  const [before, digits, after] = text.rubyList.slice(3, 6);
  assert.equal(rows(text)[0], '日日日日101星');
  assert.equal(digits.rubyNode.text, '101');
  close(digits.width, digits.originalWidth);
  assert.ok(before.gapBefore < 0);
  close(digits.gapBefore, 0);
  close(after.gapBefore, 0);

  // 同一组有读音的母字里，101 保持一次塑形，整组跟随段落横压。
  text.set({ text: '日日日日[K101(ケーナイン)]' + '星'.repeat(10), width: 240, height: 2 * text.getLineHeight() });
  const { ruby, rt } = text.flatItemList.find(item => item.rt.text);
  assert.ok(text.lastSegmentScaleX < 1);
  close(ruby.rubyNode.scaleX, text.lastSegmentScaleX);
  const [letter, run] = ruby.rubyNode.children;
  assert.deepEqual([letter.text, run.text], ['K', '101']);
  close(run.scaleX, 1);
  close((run.x + run.getBounds('content', 'local').width) * ruby.rubyNode.scaleX, ruby.width);
  close(rt.rtNode.x, ruby.rubyNode.x + ruby.width / 2);
});

test('plain spaces use their measured width inside a line and trim at either edge without punctuation', t => {
  const text = make(t, { text: '日日日日 ' + '星'.repeat(11), width: 215 });
  const space = text.rubyList[4];
  close(space.width, space.originalWidth);
  assert.ok(space.width > 0 && space.rubyNode.x > 0);
  assert.ok(space.rubyNode.x + space.width < text.width);

  text.set({ text: '日'.repeat(7) + ' ' + '星'.repeat(11) });
  const leading = text.rubyLineMap.get(1)[0];
  assert.equal(leading.text, ' ');
  close(leading.rubyNode.x + leading.width, 0);
  text.set({ width: 225 });
  const line = text.rubyLineMap.get(0);
  assert.equal(line.at(-1).text, ' ');
  close(line.at(-1).rubyNode.x, text.width);
  close(text.getLineRemainWidth(line), 0);
  close(text.bounds.width, text.width);

  // 单独一行的普通空格仅扣一次。连续全角空格和带注音的占位符保留宽度。
  text.set({ text: ' \n　　\n[ (よみ)]\n' + '星'.repeat(10), width: 252, height: 4 * text.getLineHeight() });
  const occupied = line => text.width - text.getLineRemainWidth(text.rubyLineMap.get(line));
  close(occupied(0), 0);
  close(occupied(1), 2 * text.fontSize);
  close(occupied(2), space.width);
});

test('combining marks, join controls and special spaces keep the generic layout intact', t => {
  for (const prefix of ['[あか\u3099(よみ)]', 'A\u2060B', '甲\u200B乙', '１０\u00a0枚']) {
    const options = { text: prefix + 'モンスターを対象として発動できる。' + effect, width: 320, height: 270 };
    const actual = make(t, options);
    const generic = make(t, { ...options, jpParagraph: undefined });
    assert.deepEqual(placements(actual), placements(generic));
  }
});

test('long marks keep the original spacing in an explicit material line only', async t => {
  const prefix = 'ターンカードモンスター２体';
  const cardText = prefix + '\n' + effect.repeat(6);
  const card = await readyCard(t, {
    language: 'jp', cardLayout: 'monster', monsterFrame: 'fusion', monsterTypeLine: '魔法使い族／融合', cardText,
  });
  const text = card.cardTextNode;
  const first = () => text.rubyLineMap.get(0).flatMap(r => r.bodyRun?.segments.map(({ node }) =>
    r.rubyNode.x + node.x * r.rubyNode.scaleX) ?? []);
  const material = first();
  const lines = rows(text);
  const scale = text.lastSegmentScaleX;
  assert.equal(lines[0], prefix);
  assert.equal(material.length, prefix.length);
  card.setData({ cardLayout: 'pendulum', pendulumFrame: 'fusion-pendulum' });
  await card.ready;
  assert.deepEqual(first(), material);
  assert.deepEqual(rows(text), lines);
  card.setData({ cardLayout: 'monster', monsterFrame: 'effect' });
  await card.ready;
  const body = first();
  assert.deepEqual(rows(text), lines);
  close(text.lastSegmentScaleX, scale);
  close(body[0], material[0]);
  close(body.at(-1), material.at(-1));
  assert.ok(body[1] > material[1] && body[2] < material[2]);
  assert.ok(body[5] - body[3] > material[5] - material[3]);

  // 同样的卡框，编号开头的效果段照常调整。无显式换行时不会自动拆出素材行。
  for (const input of ['①：' + cardText, cardText.replace('\n', '')]) {
    card.setData({ cardText: input });
    await card.ready;
    const positions = first();
    card.setData({ monsterFrame: 'fusion' });
    await card.ready;
    assert.deepEqual(first(), positions);
    assert.equal(text.hardBreakSegments.length, input.split('\n').length);
    card.setData({ monsterFrame: 'effect' });
    await card.ready;
  }
});

test('long marks redistribute existing space inside a line without moving boundary spaces or exceeding clearance', () => {
  const glyphs = Array.from(' ターンカー　', (char, i) => ({ char, room: 12, longMark: [0, 0, 10, -16, 0, 14, 0][i] }));
  const plain = glyphs.map(g => ({ ...g, longMark: 0 }));
  for (const scale of [1, 0.8]) {
    for (const adjustment of [-48, 0, 24]) {
      const gaps = distributeJpGaps(glyphs, 0, glyphs.length, adjustment, scale);
      const before = distributeJpGaps(plain, 0, glyphs.length, adjustment, scale);
      close(gaps[0], before[0]);
      close(gaps.at(-1), before.at(-1));
      close(gaps.reduce((a, b) => a + b), adjustment);
      assert.ok(gaps.every(gap => gap >= -12 * scale - 1e-6));
      assert.ok(gaps[1] > gaps[2]);
    }
  }
  // 前一行末尾的「タ」不参与当前行「ーン」的字距分配。
  assert.deepEqual(distributeJpGaps(glyphs, 2, 5, 0, 1), [-6, 6]);
  const locked = glyphs.map(g => ({ ...g, room: 0 }));
  assert.ok(distributeJpGaps(locked, 1, 6, 0, 1).every(gap => gap === 0));
});

test('each gap is limited by its available clearance before sharing the remaining adjustment', () => {
  const glyphs = [0, 1, jpParagraph.shrink, 0, jpParagraph.shrink].map(room => ({ room }));
  assert.deepEqual(distributeJpGaps(glyphs, 0, glyphs.length, -51, 1).map(Math.abs), [1, 25, 0, 25]);
  assert.deepEqual(distributeJpGaps(glyphs, 1, 4, -20, 0.8).map(Math.abs), [20, 0]);
});
