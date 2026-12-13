import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { useCanvas } from 'leafer-unified';
import skia from 'skia-canvas';
import { YugiohCard } from '../../../index.ts';
import { CompressText } from '../compress-text.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';
import { withTextLayoutContext } from '../layout-context.ts';
import { distributeJpGaps, jpParagraph } from '../layout/jp-paragraph.ts';

useCanvas('skia', skia);
const resourcePath = path.resolve('src/assets/yugioh-card');
const fonts = getNodeFontResource(path.join(resourcePath, 'yugioh/font'), skia);
const [field, continuous, link] = JSON.parse(fs.readFileSync(new URL('../../../../play/jp-paragraphs.json', import.meta.url), 'utf8'));

const rows = text => [...text.rubyLineMap.values()].map(line => line.map(r => r.text).join('').replace(/\n$/u, ''));
const ends = (text, skip = 0) => {
  let count = 0;
  return rows(text).slice(skip).map(line => count += Array.from(line).length);
};
const close = (v, w) => assert.ok(Math.abs(v - w) < 1e-6, [v, w].join(' ≠ '));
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
  fontSize: 38, rtFontSize: 13, rtOffsetY: -6, lineHeight: 1.17, width: 1172, height: 385,
  text: field.cardText, jpParagraph: {},
};
const make = (t, overrides = {}) => {
  const text = new CompressText({ ...config, ...overrides });
  t.after(() => text.destroy());
  return text;
};

test('Japanese effects plan the entire paragraph and apply tracking inside unbreakable groups', async t => {
  const card = await readyCard(t, field);
  const text = card.cardTextNode;
  assert.deepEqual(ends(text), [33, 70, 107, 144, 179, 215, 245]);
  assert.ok(rows(text)[1].endsWith('できる。その'));
  assert.ok(rows(text)[2].endsWith('「アシュトラ」'));
  close(text.bounds.width, 1172);
  close(text.bounds.height, 7 * 38 * 1.17);
  close(text.lastSegmentScaleX, 1);
  // 同一个不可断的「カー」在第一行放宽，第二行收紧。末行保留自然宽度。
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

test('reducing a short final line is opt-in and reversible', async t => {
  const card = await readyCard(t, continuous);
  const text = card.cardTextNode;
  const baseline = [33, 70, 108, 142, 176, 183];
  assert.deepEqual(ends(text), baseline);
  card.setData({ preferFewerCardTextLines: true });
  await card.ready;
  assert.deepEqual(ends(text), [37, 74, 111, 146, 183]);
  close(text.lastSegmentScaleX, 1);
  close(text.getLineRemainWidth(text.rubyLineMap.get(4)), 0);
  card.setData({ preferFewerCardTextLines: false });
  await card.ready;
  assert.deepEqual(ends(text), baseline);
});

test('the material line and circled numbers stay at full scale, adjacent ruby does not overlap', async t => {
  const card = await readyCard(t, link);
  const text = card.cardTextNode;
  assert.equal(rows(text)[0], '恐竜族モンスターを含むモンスター２体');
  assert.deepEqual(ends(text, 1), [43, 85, 129, 172, 216]);
  close(text.lastSegmentScaleX, 0.82);
  assert.ok(text.bounds.height <= text.height);
  close(text.bounds.width, text.width);
  let count = 0;
  let prev;
  for (const { ruby, rt } of text.flatItemList) {
    if (ruby.text === '\n') continue;
    const fixed = ruby.line === 0 || /[①②]/u.test(ruby.text);
    close(ruby.rubyNode.scaleX, fixed ? 1 : 0.82);
    if (!rt.rtNode) continue;
    const rect = rt.rtNode.getBounds('content', 'local');
    if (prev?.line === ruby.line) assert.ok(rect.x >= prev.right - 1e-5, ruby.text);
    assert.ok(rect.x >= -1e-5 && rect.x + rect.width <= text.width + 1e-5);
    assert.ok(rt.rtNode.scaleX >= 0.6 - 1e-6);
    prev = { line: ruby.line, right: rect.x + rect.width };
    count++;
  }
  assert.equal(count, 80);
  card.setData({ cardLayout: 'spell', cardText: field.cardText });
  await card.ready;
  assert.equal(text.currentLine, 6);
  close(text.lastSegmentScaleX, 1);
});

test('font arrival recomposes once, and explicit spacing controls keep their own layout', t => {
  const text = withTextLayoutContext({ fontVersion: 0, loadedFonts: new Map() }, () => make(t));
  assert.ok(text.rubyList.every(r => !r.bodyRun));
  withTextLayoutContext({ fontVersion: 1, loadedFonts: fonts.fonts }, () => text.set({}));
  assert.deepEqual(ends(text), [33, 70, 107, 144, 179, 215, 245]);
  text.set({ jpParagraph: { shrink: 0 } });
  assert.deepEqual(ends(text), [33, 68, 102, 139, 175, 210, 245]);
  for (const extra of [
    { textAlign: 'left' }, { compressSegments: [1] }, { letterSpacing: 1 }, { strokeWidth: 1 },
    { sideBearingMode: 'title' }, { sideBearingMode: 'native' }, { text: 'す'.repeat(500) },
    { text: field.cardText + '葛\u{E0100}' },
  ]) {
    const actual = make(t, extra);
    const generic = make(t, { ...extra, jpParagraph: undefined });
    assert.deepEqual(rows(actual), rows(generic));
    close(actual.bounds.width, generic.bounds.width);
    close(actual.lastSegmentScaleX, generic.lastSegmentScaleX);
  }
});

test('paragraph boundaries preserve explicit empty lines and font size changes', t => {
  const text = make(t, { text: '素材\n\n' + field.cardText, height: 410 });
  assert.deepEqual(rows(text).slice(0, 2), ['素材', '']);
  assert.deepEqual(ends(text, 2), [33, 70, 107, 144, 179, 215, 245]);
  text.set({ fontSizeScale: 0.8 });
  assert.ok(text.currentLine < 8);
  text.set({ fontSizeScale: 1 });
  assert.deepEqual(ends(text, 2), [33, 70, 107, 144, 179, 215, 245]);
});

test('each gap is limited by its available clearance before sharing the remaining adjustment', () => {
  const glyphs = [0, 1, jpParagraph.shrink, 0, jpParagraph.shrink].map(room => ({ room }));
  assert.deepEqual(distributeJpGaps(glyphs, 0, glyphs.length, -51, 1).map(Math.abs), [1, 25, 0, 25]);
  assert.deepEqual(distributeJpGaps(glyphs, 1, 4, -20, 0.8).map(Math.abs), [20, 0]);
});
