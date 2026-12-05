import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { Leafer, useCanvas } from 'leafer-unified';
import skia from 'skia-canvas';
import { YugiohCard, YugiohSeries2Card } from '../../../index.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';
import { getFontInfo } from '../../utils/font-info.ts';
import { CompressText } from '../compress-text.ts';
import { getGlyphMetrics, isSpacingCharacter } from '../glyph-metrics.ts';
import { withTextLayoutContext } from '../layout-context.ts';

useCanvas('skia', skia);
const resourcePath = path.resolve('src/assets/yugioh-card');
const fonts = getNodeFontResource(`${resourcePath}/yugioh/font`, skia);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const make = (t, data = {}) => {
  const text = new CompressText({ text: '日', fontFamily: 'ygo-jp', fontSize: 38, width: 1000, textAlign: 'left', sideBearingMode: 'legacy', ...data });
  t.after(() => text.destroy());
  return text;
};
const children = ruby => ruby.bodyRun ? ruby.rubyNode.children : [ruby.rubyNode];

test('loaded font metadata and restored digit widths come from the actual file', t => {
  const entry = fonts.fonts.get('ygo-jp');
  const font = getFontInfo(entry);
  assert.equal(getFontInfo(entry), font, 'one parse per loaded font entry');
  assert.equal(font.unitsPerEm, 1024);
  assert.equal(font.hasGlyphForCodePoint('日'.codePointAt(0)), true);
  assert.equal(font.hasGlyphForCodePoint('𠮷'.codePointAt(0)), false);
  close(make(t, { text: '０', sideBearingMode: 'native' }).bounds.width, 819 * 38 / 1024);
  close(make(t, { text: '１', sideBearingMode: 'native' }).bounds.width, 660 * 38 / 1024);
  close(make(t, { text: '日', sideBearingMode: 'native' }).bounds.width, 38);
  close(make(t, { text: 'あ', sideBearingMode: 'native' }).bounds.width, 38);
});

test('Han and kana script letters trim margins without scaling the glyph', t => {
  close(make(t).bounds.width, 834 * 38 / 1024);
  close(make(t, { text: 'あ' }).bounds.width, 861 * 38 / 1024);
  for (const char of '々〆ゝゞーｰﾞﾟ') {
    const text = make(t, { text: char });
    const original = make(t, { text: char, sideBearingMode: 'native' });
    assert.equal(isSpacingCharacter(char), true, char);
    assert.ok(text.bounds.width > 0 && text.bounds.width <= original.bounds.width, char);
    assert.ok(text.rubyList[0].bodyRun, char);
    assert.ok(children(text.rubyList[0]).every(node => node.scaleX === 1), char);
  }
  for (const content of ['コーヒー', 'スーパー', 'ーー']) {
    const text = make(t, { text: content });
    assert.ok(text.bounds.width < make(t, { text: content, sideBearingMode: 'native' }).bounds.width);
  }
});

test('legacy spacing restores Kanji metrics and uses the current character classes', t => {
  const legacy = getGlyphMetrics('ygo-jp', 'legacy', fonts.fonts);
  for (const [glyph, width, offset] of [['日', 834, -98], ['三', 1027, 1], ['\uf929', 982, -26]]) {
    close(legacy(glyph).width, width / 1024);
    close(legacy(glyph).offset, offset / 1024);
  }
  close(legacy('々').width, 802 / 1024);
  close(legacy('ー').width, 907 / 1024);
  for (const glyph of 'あア々〆ゝゞーｰﾞﾟヽヾｱ') assert.ok(legacy(glyph), glyph);
  for (const glyph of ['0', 'A', '。', '゛', '゜', ' ', '𠮷', 'か\u3099']) {
    assert.equal(legacy(glyph), null, glyph);
  }
  const text = make(t);
  close(text.bounds.width, 834 * 38 / 1024);
  close(children(text.rubyList[0])[0].x, -98 * 38 / 1024);
  text.set({ sideBearingMode: undefined });
  close(text.bounds.width, 38);
  assert.equal(text.rubyList[0].bodyRun, null);
});

test('legacy applies separate spacing rules to fullwidth digits and circled numbers', t => {
  for (const char of '０１２３４５６７８９①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳') {
    assert.equal(isSpacingCharacter(char), true, char);
  }
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const legacy = getGlyphMetrics('ygo-jp', 'legacy', fonts.fonts);
  for (const [char, padding] of [['０', 30], ['１', 30], ['①', 0], ['⑳', 0]]) {
    const { advanceWidth, bbox } = font.glyphForCodePoint(char.codePointAt(0));
    const left = Math.round(bbox.minX);
    const right = Math.round(advanceWidth - bbox.maxX);
    const adjustedLeft = Math.ceil(left * 0.5 + padding);
    const adjustedRight = Math.ceil(right * 0.5 + padding);
    const offset = adjustedLeft - left;
    const width = advanceWidth + offset + adjustedRight - right;
    close(legacy(char).width, width / 1024);
    close(legacy(char).offset, offset / 1024);
    const text = make(t, { text: char });
    close(text.bounds.width, width * 38 / 1024);
    close(children(text.rubyList[0])[0].x, offset * 38 / 1024);
  }
});

test('legacy spacing adjusts proportional Han and kana advances from the loaded font', t => {
  const entry = { status: 'loaded', fontData: fonts.fonts.get('ygo-jp').fontData };
  const loadedFonts = new Map([['ygo-jp', entry]]);
  const font = getFontInfo(entry);
  const glyphForCodePoint = font.glyphForCodePoint.bind(font);
  const proportionalGlyphs = new Map([
    ['日'.codePointAt(0), { advanceWidth: 834, bbox: { minX: 158, maxX: 681 } }],
    ['あ'.codePointAt(0), { advanceWidth: 779, bbox: { minX: 40, maxX: 738 } }],
  ]);
  t.mock.method(font, 'glyphForCodePoint', code => proportionalGlyphs.get(code) ?? glyphForCodePoint(code));

  const legacy = getGlyphMetrics('ygo-jp', 'legacy', loadedFonts);
  for (const char of '日あ') {
    const text = withTextLayoutContext({ fontVersion: 0, loadedFonts }, () => make(t, { text: char }));
    assert.ok(text.rubyList[0].bodyRun, char);
    const metrics = legacy(char);
    close(text.bounds.width, metrics.width * 38);
    close(children(text.rubyList[0])[0].x, metrics.offset * 38);
  }
});

test('legacy spacing supplies finite metrics for every eligible glyph', () => {
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const legacy = getGlyphMetrics('ygo-jp', 'legacy');
  let count = 0;
  for (const code of font.characterSet) {
    const char = String.fromCodePoint(code);
    if (!isSpacingCharacter(char)) continue;
    count++;
    const restored = legacy(char);
    assert.ok(restored && restored.width > 0 && Number.isFinite(restored.width) && Number.isFinite(restored.offset), char);
  }
  assert.ok(count >= 6901, `covered ${count} eligible glyphs`);
});

test('halfwidth digits, other scripts, punctuation, symbols, whitespace and uncovered characters keep native metrics', t => {
  for (const char of ['0', 'Ａ', 'A', 'Ω', 'Ж', '。', '、', '【', '】', '・', '゛', '゜', ' ', '　', '𠮷']) {
    assert.equal(getGlyphMetrics('ygo-jp', 'legacy')(char), null, char);
    const text = make(t, { text: `${char}X` });
    close(text.bounds.width, make(t, { text: `${char}X`, sideBearingMode: 'native' }).bounds.width);
    assert.ok(text.rubyList.every(ruby => !ruby.bodyRun), char);
  }
  for (const char of '⑴⒈Ⓐ⓪㉑⓵❶㊀\u{1F10B}') assert.equal(isSpacingCharacter(char), false, char);
});

test('native and invalid spacing modes use native layout; mode changes replace old nodes', t => {
  const text = make(t);
  for (const mode of ['native', undefined, null, 0.5, 'unexpected']) {
    text.set({ sideBearingMode: 'legacy' });
    text.set({ sideBearingMode: mode });
    close(text.bounds.width, 38);
    assert.equal(text.rubyList[0].rubyNode.tag, 'Text');
  }
  text.set({ sideBearingMode: 'legacy' });
  const previous = text.rubyList[0].rubyNode;
  close(text.bounds.width, 834 * 38 / 1024);
  assert.equal(Object.hasOwn(text, 'sideBearingMode'), false, 'internal parameter is not an instance API');
  text.set({ fontFamily: 'ygo-en', text: 'AV', sideBearingMode: undefined });
  assert.equal(previous.destroyed, true);
  assert.ok(text.rubyList.every(ruby => !ruby.bodyRun));
});

test('fallback, unavailable metadata and invalid metrics do not trim margins', t => {
  const fallback = withTextLayoutContext({ fontVersion: 0, loadedFonts: new Map() }, () => make(t));
  assert.ok(fallback.rubyList.every(ruby => !ruby.bodyRun));
  withTextLayoutContext({ fontVersion: 1, loadedFonts: fonts.fonts }, () => fallback.set({}));
  assert.ok(fallback.rubyList[0].bodyRun);
  assert.equal(getGlyphMetrics('ygo-jp', 'legacy', new Map([['ygo-jp', { status: 'loaded' }]])), null);
  assert.equal(getFontInfo({ fontData: new Uint8Array([0, 1, 2]) }), null);
  const entry = { status: 'loaded', fontData: fonts.fonts.get('ygo-jp').fontData };
  t.mock.method(getFontInfo(entry), 'glyphForCodePoint', () => ({ advanceWidth: NaN, bbox: {} }));
  assert.equal(getGlyphMetrics('ygo-jp', 'legacy', new Map([['ygo-jp', entry]]))('日'), null);
});

test('glyph measurement is shared across text instances and remains demand-driven', t => {
  const entry = { status: 'loaded', fontData: fonts.fonts.get('ygo-jp').fontData };
  const loadedFonts = new Map([['ygo-jp', entry]]);
  const font = getFontInfo(entry);
  const measure = font.glyphForCodePoint.bind(font);
  const measurements = [];
  t.mock.method(font, 'glyphForCodePoint', code => { measurements.push(String.fromCodePoint(code)); return measure(code); });
  assert.equal(getGlyphMetrics('ygo-jp', 'native', loadedFonts), null);
  assert.deepEqual(measurements, [], 'native layout does not measure any glyph');
  const first = getGlyphMetrics('ygo-jp', 'legacy', loadedFonts);
  assert.deepEqual(measurements, [], 'creating the resolver does not measure any glyph');
  first('日'); first('日');
  assert.deepEqual(measurements, ['日'], 'legacy spacing measures only requested glyphs');
  for (const fontVersion of [0, 1, 7]) {
    withTextLayoutContext({ fontVersion, loadedFonts }, () => make(t, { text: '[日(X)]', fontSize: 20 + fontVersion }));
  }
  assert.equal(measurements.filter(char => char === '日').length, 1, 'another instance, size or card version does not remeasure the glyph');
  const second = getGlyphMetrics('ygo-jp', 'legacy', loadedFonts);
  second('日');
  assert.deepEqual(measurements, ['日'], 'a new resolver reuses the baseline metrics');
  second('ア'); second('ア');
  assert.deepEqual(measurements, ['日', 'ア']);
});

test('spacing supports another family and another font unit grid without a generated profile', t => {
  const alias = 'runtime-spacing-font';
  const file = `${resourcePath}/yugioh/font/ygo-jp.woff2`;
  skia.FontLibrary.use(alias, [file]);
  const entry = { status: 'loaded', fontData: new Uint8Array(fs.readFileSync(file)) };
  const context = { fontVersion: 0, loadedFonts: new Map([[alias, entry]]) };
  const text = withTextLayoutContext(context, () => make(t, { fontFamily: alias }));
  close(text.bounds.width, 834 * 38 / 1024);
  const sc = make(t, { fontFamily: 'ygo-sc' });
  const scOriginal = make(t, { fontFamily: 'ygo-sc', sideBearingMode: 'native' });
  assert.equal(getFontInfo(fonts.fonts.get('ygo-sc')).unitsPerEm, 1000);
  assert.ok(sc.rubyList[0].bodyRun && sc.bounds.width < scOriginal.bounds.width);
});

test('mixed native runs retain shaping, letter spacing and full-width spaces', t => {
  const text = make(t, { text: '[日AV。　あ(X)]', letterSpacing: 2 });
  const ruby = text.rubyList[0];
  const nodes = children(ruby);
  assert.deepEqual(nodes.map(node => node.text), ['日', 'AV。　', 'あ']);
  close(ruby.width, (834 + 861) * 38 / 1024 + 4 + nodes[1].getBounds('content', 'inner').width);
  assert.equal(nodes[0].letterSpacing, 0);
  assert.equal(nodes[1].letterSpacing, 2);
  const spaces = make(t, { text: '日  日', letterSpacing: 2, wordSpacing: 3 });
  close(spaces.bounds.width, make(t, { letterSpacing: 2 }).bounds.width * 2 + make(t, { text: '  X', letterSpacing: 2, wordSpacing: 3 }).rubyList.slice(0, 2).reduce((sum, ruby) => sum + ruby.width, 0));
});

test('grapheme clusters and IVS survive normal parsing and overflow fallback', t => {
  const content = '葛\u{E0100}か\u3099A\u0301';
  const text = make(t, { text: content, width: 1 });
  assert.equal(text.rubyList.map(ruby => ruby.text).join(''), content);
  assert.deepEqual(text.getTextCharList(content), ['葛\u{E0100}', 'か\u3099', 'A\u0301']);
  assert.ok(text.rubyList.every(ruby => !ruby.bodyRun));
});

test('wrapping uses the trimmed advance; ruby remains atomic and aligns to logical bounds', t => {
  const text = make(t, { text: '[日日(にちにち)]', width: 65 });
  assert.equal(text.rubyList.length, 1);
  const item = text.flatItemList[0];
  close(item.ruby.width, 834 * 38 / 1024 * 2);
  close(item.rt.rtNode.x, item.ruby.rubyNode.x + (item.ruby.width + item.rt.rtNode.letterSpacing) / 2);
  const trimmed = make(t, { text: '日日', width: 65 });
  assert.equal(trimmed.currentLine, 0);
  assert.equal(make(t, { text: '日日', width: 65, sideBearingMode: 'native' }).currentLine, 1);
});

test('short title annotations stretch to the final width of the body glyphs', t => {
  const reading = 'ブルーアイズ・ホワイト・ドラゴン';
  const text = make(t, { text: `[青眼の白龍(${reading})]`, fontSize: 108, rtFontSize: 20 });
  for (const width of [1000, 420]) {
    text.set({ width, compressSegments: [1] });
    const { ruby, rt } = text.flatItemList[0];
    const spacing = (ruby.width * 0.9 - rt.width) / (reading.length - 1);
    assert.ok(spacing > 0);
    assert.equal(ruby.rubyNode.scaleX < 1, width === 420);
    close(rt.rtNode.letterSpacing, spacing);
    assert.equal(rt.rtNode.scaleX, 1);
    close(rt.rtNode.x, ruby.rubyNode.x + (ruby.width + spacing) / 2);
  }
});

test('fitting single-character pairs keep native letter spacing', t => {
  for (const input of ['[日(にち)]', '[日日(に)]']) {
    const { ruby, rt } = make(t, { text: input }).flatItemList[0];
    assert.equal(rt.rtNode.letterSpacing, 0);
    assert.equal(rt.rtNode.scaleX, 1);
    close(rt.rtNode.getBounds('content', 'inner').width, rt.width);
    close(rt.rtNode.x, ruby.rubyNode.x + ruby.width / 2);
  }
});

test('TG ruby can borrow bracket space at 60 percent and still pads an isolated base', t => {
  const text = make(t, { text: '[TG(テックジーナス)]' });
  const { ruby, rt } = text.flatItemList.find(item => item.rt.text);
  close(rt.rtNode.scaleX, 0.6);
  assert.ok(ruby.paddingLeft > 0 && ruby.paddingLeft < 5);
  close(ruby.paddingLeft, ruby.paddingRight);
  close(ruby.width + ruby.paddingLeft + ruby.paddingRight, rt.width * 0.6);
  close(rt.rtNode.x, ruby.rubyNode.x + ruby.width / 2);

  text.set({ text: '「[TG(テックジーナス)]」' });
  const bracketed = text.flatItemList.find(item => item.rt.text);
  close(bracketed.rt.rtNode.scaleX, 0.6);
  close(text.getPaddingWidth(bracketed.ruby), 0);
});

test('ruby overhang can keep a break unit on the line and is reset when the neighbor wraps', t => {
  const content = 'の[X(エクシーズ)]モ';
  const text = make(t, { text: content, width: 92, punctuationTrim: 'both', compressSegments: [1] });
  const wide = () => text.flatItemList.find(item => item.ruby.text === 'X');
  assert.equal(text.segmentScaleX.get(0), 1);
  assert.equal(text.currentLine, 0);
  close(wide().rt.rtNode.scaleX, 0.6);
  close(text.getPaddingWidth(wide().ruby), 0);

  text.set({ width: 80, compressSegments: [] });
  const { ruby, rt } = wide();
  const bounds = rt.rtNode.getBounds('content', 'local');
  assert.equal(ruby.line, 0);
  assert.equal(text.rubyList.at(-1).line, 1);
  assert.ok(ruby.paddingRight > 0);
  close(ruby.paddingLeft, ruby.paddingRight);
  close(ruby.width + text.getPaddingWidth(ruby), bounds.width);
  assert.ok(bounds.x + bounds.width <= text.width);

  text.set({ width: 65 });
  assert.equal(wide().ruby.line, 1);
  close(wide().ruby.paddingLeft, ruby.paddingLeft);
  close(wide().ruby.paddingRight, ruby.paddingRight);

  text.set({ text: 'の[X(エクシーズ)] \nモ', width: 92 });
  assert.equal(text.rubyList.at(-1).line, 1);
  close(wide().ruby.paddingRight, ruby.paddingRight);
  assert.equal(text.rubyList.find(item => item.text === ' ').rubyNode.visible, false);
});

test('ruby overhang shares a narrow gap and allows neighboring readings to touch', t => {
  const text = make(t, { text: 'の[X(ながながながなが)]・[X(ながながながなが)]モ' });
  const [left, right] = text.flatItemList.filter(item => item.rt.text);
  const leftBounds = left.rt.rtNode.getBounds('content', 'local');
  const rightBounds = right.rt.rtNode.getBounds('content', 'local');
  assert.ok(left.ruby.paddingLeft > 0);
  close(left.ruby.paddingLeft, left.ruby.paddingRight);
  close(right.ruby.paddingLeft, right.ruby.paddingRight);
  close(left.ruby.paddingRight, right.ruby.paddingLeft);
  close(rightBounds.x, leftBounds.x + leftBounds.width);

  text.set({ text: 'の[X(エクシーズ)][素(そ)]', width: 75, compressSegments: [1] });
  const [long, short] = text.flatItemList.filter(item => item.rt.text);
  const longBounds = long.rt.rtNode.getBounds('content', 'local');
  const shortBounds = short.rt.rtNode.getBounds('content', 'local');
  assert.ok(long.ruby.paddingRight > 0);
  close(long.ruby.paddingLeft, long.ruby.paddingRight);
  close(shortBounds.x, longBounds.x + longBounds.width);
});

test('long TG ruby reserves enough space for the surrounding text across wrapping', t => {
  const reading = 'テックジーナス'.repeat(3);
  const text = make(t, { text: `の「[TG(${reading})]」モンスター` });
  for (const width of [1175, 205]) {
    text.set({ width });
    const index = text.flatItemList.findIndex(item => item.rt.text);
    const { ruby, rt } = text.flatItemList[index];
    const before = text.flatItemList[index - 1].ruby;
    const after = text.flatItemList[index + 1].ruby;
    const annotation = rt.rtNode.getBounds('content', 'local');
    assert.equal(ruby.line, 0);
    assert.equal(before.line, ruby.line);
    assert.equal(after.line, ruby.line);
    assert.equal(text.rubyList.find(item => item.text === 'モ').line, width === 1175 ? 0 : 1);
    close(rt.rtNode.scaleX, 0.6);
    assert.ok(ruby.paddingLeft > 5);
    close(annotation.x, before.rubyNode.x + before.width - text.rtFontSize);
    close(annotation.x + annotation.width, after.rubyNode.x + text.rtFontSize);
  }
});

test('multiple oversized annotations share the line width with surrounding punctuation', t => {
  const reading = 'テックジーナス';
  const text = make(t, { text: `は「[TG(${reading.repeat(28)})][TG(${reading.repeat(10)})]」を加える。`, width: 600 });
  const annotations = () => text.flatItemList.filter(item => item.rt.text);
  const [first, second] = annotations();
  const ranges = [first, second].map(({ ruby, rt }) => {
    assert.equal(ruby.line, 1);
    assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX < 0.6);
    const bounds = rt.rtNode.getBounds('content', 'local');
    return bounds;
  });
  assert.ok(ranges[0].x > 0);
  close(ranges[0].x + ranges[0].width, ranges[1].x);
  assert.ok(ranges[1].x + ranges[1].width < text.width);
  assert.ok(text.bounds.width <= text.width && text.width - text.bounds.width < 1e-5);

  text.set({ width: 2300 });
  for (const { rt } of annotations()) close(rt.rtNode.scaleX, 0.6);
});

test('segment compression and height fitting use the compressed annotation widths', t => {
  const input = '[日(にちにち)][日(にちにち)][日日(にちにち)]';
  for (const limits of [{ compressSegments: [1] }, { height: 45 }]) {
    const text = make(t, { text: input, width: 110, ...limits });
    let right = 0;
    for (const { ruby, rt } of text.flatItemList) {
      assert.equal(ruby.line, 0);
      assert.ok(ruby.rubyNode.scaleX < 1);
      assert.ok(rt.rtNode.scaleX >= 0.6 - 1e-7 && rt.rtNode.scaleX < 1);
      const bounds = rt.rtNode.getBounds('content', 'local');
      assert.ok(bounds.x >= right - 1e-7);
      right = bounds.x + bounds.width;
    }
    assert.ok(right <= text.width);
  }
});

test('small font fallback and external scale update both logical and drawn positions', t => {
  const data = { text: '[日あー(X)]\n[日あー(X)]', width: 300, height: 30, autoSmallSize: true, smallFontSize: 10, lineHeight: 1.1, letterSpacing: 2 };
  const text = make(t, data);
  assert.equal(text.isSmallSize, true);
  for (const ruby of text.rubyList.filter(ruby => ruby.bodyRun)) {
    close(ruby.width, ruby.bodyRun.width * ruby.rubyNode.scaleX);
    assert.ok(children(ruby).every(node => node.fontSize === 10));
  }
  const scaled = make(t, { ...data, scaleX: 1.5, scaleY: 2 });
  close(scaled.bounds.width, text.bounds.width * 1.5);
  close(scaled.bounds.height, text.bounds.height * 2);
  text.set({ height: 200, gradient: true, color: '#f00', strokeWidth: 1 });
  const nodes = children(text.rubyList[0]);
  assert.ok(nodes.every(node => node.fontSize === 38 && node.fill.type === 'linear' && node.stroke));
  close(nodes[0].x + nodes[0].fill.from.x, nodes[1].x + nodes[1].fill.from.x);
});

test('trimmed and native single-glyph renders have identical ink pixels', async () => {
  const crop = async mode => {
    const view = new Leafer({ width: 130, height: 110 });
    try {
      // Align the glyph to the same pixel phase before comparing its rasterized outline.
      const x = 20 + (mode === 'legacy' ? 98 * 64 / 1024 : 0);
      view.add(new CompressText({ text: '日', fontFamily: 'ygo-jp', fontSize: 64, sideBearingMode: mode, x, y: 10, textAlign: 'left' }));
      const image = await skia.loadImage((await view.export('png', { screenshot: true })).data);
      const canvas = new skia.Canvas(image.width, image.height);
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, image.width, image.height).data;
      let left = image.width, right = 0, top = image.height, bottom = 0;
      for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
        if (pixels[(y * image.width + x) * 4 + 3]) {
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
      return { width: right - left + 1, height: bottom - top + 1, pixels: context.getImageData(left, top, right - left + 1, bottom - top + 1).data };
    } finally { view.destroy(true); }
  };
  assert.deepEqual(await crop('legacy'), await crop('native'));
});

test('OCG applies legacy Japanese spacing while Series 2 uses native advances', async t => {
  for (const Card of [YugiohCard, YugiohSeries2Card]) {
    const legacy = Card === YugiohCard;
    const advance = legacy ? (834 + 861 + 907) / 1024 : 3;
    const card = new Card({ resourcePath, skia, data: { language: 'jp', renderScale: 0.15, name: '[日あー(にち)]', monsterTypeLine: 'ドラゴン族／通常', cardText: '[日あー(にち)] ０１２３４５６７８９', cardLayout: 'spell', artwork: path.resolve('src/assets/image/blue-eyes.jpg') } });
    t.after(() => card.leafer.destroy(true));
    await card.ready;
    for (const text of [card.nameNode, card.cardTextNode]) {
      assert.equal(text.rubyList.some(ruby => ruby.bodyRun), legacy);
      close(text.rubyList[0].normalWidth, advance * text.fontSize);
    }
    assert.equal(card.spellTrapLabelNode.children[2].rubyList.some(ruby => ruby.bodyRun), legacy);
    assert.match((await card.leafer.export('png', { screenshot: true })).data, /^data:image\/png;base64,/);
    if (legacy) {
      card.setData({ language: 'en', name: 'Normal English', cardText: 'Normal English' });
      await card.ready;
      assert.ok(card.nameNode.rubyList.every(ruby => !ruby.bodyRun));
      card.setData({ language: 'jp', cardLayout: 'pendulum', pendulumEffect: '日あー' });
      await card.ready;
      assert.ok(card.monsterTypeLineNode.rubyList.every(ruby => !ruby.bodyRun));
      assert.ok(card.pendulumEffectNode.rubyList.some(ruby => ruby.bodyRun));
      close(card.pendulumEffectNode.rubyList[0].normalWidth, 834 * card.pendulumEffectNode.fontSize / 1024);
    } else {
      card.setData({ cardLayout: 'monster', atk: 3000, def: 2500 });
      await card.ready;
      assert.ok(card.monsterTypeLineNode.rubyList.every(ruby => !ruby.bodyRun));
      assert.ok(card.battleStatsNode.children.every(text => text.rubyList.every(ruby => !ruby.bodyRun)));
    }
  }
});

test('Series 2 attack and defense labels use native Japanese advances across font presets', async t => {
  const card = new YugiohSeries2Card({ resourcePath, skia, data: { language: 'jp', cardLayout: 'monster', renderScale: 0.1, name: '日あー', cardText: '日あー', atk: 3000, def: 2500 } });
  t.after(() => card.leafer.destroy(true));
  await card.ready;
  const labels = () => card.battleStatsNode.children.map(text => text.rubyList.find(ruby => ruby.text === '攻' || ruby.text === '守'));
  const normalWidths = labels().map(ruby => ruby.normalWidth);
  for (const font of ['custom1', 'custom2', '']) {
    card.setData({ textStylePreset: font });
    await card.ready;
    labels().forEach((ruby, index) => {
      assert.equal(ruby.bodyRun, null);
      close(ruby.normalWidth, normalWidths[index]);
    });
    assert.equal(card.nameNode.fontFamily, font || 'ygo-jp');
    assert.ok(card.nameNode.rubyList.every(ruby => !ruby.bodyRun));
    for (const text of card.battleStatsNode.children) {
      assert.equal(text.fontFamily, 'ygo-jp');
      assert.ok(text.rubyList.filter(ruby => /^\d+$/.test(ruby.text)).every(ruby => !ruby.bodyRun));
    }
  }
});
