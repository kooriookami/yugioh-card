import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { Leafer, useCanvas } from '#leafer';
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
  const text = new CompressText({ text: '日', fontFamily: 'ygo-jp', fontSize: 38, width: 1000, textAlign: 'left', sideBearingMode: 'title', ...data });
  t.after(() => text.destroy());
  return text;
};
const children = ruby => ruby.bodyRun ? ruby.rubyNode.children : [ruby.rubyNode];
const optical = (t, text, options) => make(t, { text, sideBearingMode: 'optical', ...options });
const origins = text => text.rubyList.flatMap(ruby => ruby.bodyRun
  ? children(ruby).map(node => ruby.rubyNode.x + node.x * ruby.rubyNode.scaleX)
  : [ruby.rubyNode.x]);
const step = text => {
  const [first, second] = origins(text);
  return (second - first) * 1000 / text.fontSize;
};

test('loaded font metadata and native widths come from the actual file', t => {
  const entry = fonts.fonts.get('ygo-jp');
  const font = getFontInfo(entry);
  assert.equal(getFontInfo(entry), font, 'one parse per loaded font entry');
  assert.equal(font.unitsPerEm, 1000);
  assert.equal(font.hasGlyphForCodePoint('日'.codePointAt(0)), true);
  assert.equal(font.hasGlyphForCodePoint('𠮷'.codePointAt(0)), false);
  for (const text of '０１日あ。、・：「」【】') {
    close(make(t, { text, sideBearingMode: 'native' }).bounds.width, 38);
  }
});

test('Han and kana script letters trim margins without scaling the glyph', t => {
  close(make(t).bounds.width, 816 * 38 / 1000);
  close(make(t, { text: 'あ' }).bounds.width, 841 * 38 / 1000);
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

test('optical long marks respond to the neighboring outlines on each side of the bar', () => {
  const body = getGlyphMetrics('ygo-jp', 'optical', fonts.fonts);
  const title = getGlyphMetrics('ygo-jp', 'title', fonts.fonts);
  for (const [pair, expected] of [['カー', 14], ['ード', 14], ['ター', 10.22], ['ーン', -15.87], ['ーを', 3.61], ['ー１', -6.54]]) {
    const [a, b] = pair;
    const gap = body.pair(a, b);
    assert.ok(Math.abs(body.pairMetrics(a, b).longMark - expected) < 0.005, pair);
    close(body.pair(a, b), gap);
    close(title.pairMetrics(a, b).longMark, 0);
  }
  for (const [a, b] of ['カド', 'ーー', 'ー。', 'Aー', 'ー1', 'ー①']) {
    close(body.pairMetrics(a, b).longMark, 0);
  }
});

test('title spacing restores Kanji metrics and uses the current character classes', t => {
  const title = getGlyphMetrics('ygo-jp', 'title', fonts.fonts);
  for (const [glyph, width, offset] of [['日', 816, -95], ['三', 1004, 1], ['\uf929', 952, -24]]) {
    close(title(glyph).width, width / 1000);
    close(title(glyph).offset, offset / 1000);
  }
  close(title('々').width, 783 / 1000);
  close(title('ー').width, 886 / 1000);
  for (const glyph of 'あア々〆ゝゞーｰﾞﾟヽヾｱ') assert.ok(title(glyph), glyph);
  for (const glyph of ['0', 'Ａ', '.', '゛', '゜', ' ', '𠮷', 'か\u3099']) {
    assert.equal(title(glyph), null, glyph);
  }
  const text = make(t);
  close(text.bounds.width, 816 * 38 / 1000);
  close(children(text.rubyList[0])[0].x, -95 * 38 / 1000);
  text.set({ sideBearingMode: undefined });
  close(text.bounds.width, 38);
  assert.equal(text.rubyList[0].bodyRun, null);
});

test('title applies separate spacing rules to fullwidth digits and circled numbers', t => {
  for (const char of '０１２３４５６７８９①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳') {
    assert.equal(isSpacingCharacter(char), true, char);
  }
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const title = getGlyphMetrics('ygo-jp', 'title', fonts.fonts);
  for (const [char, padding] of [['０', 30], ['１', 30], ['①', 0], ['⑳', 0]]) {
    const { advanceWidth, bbox } = font.glyphForCodePoint(char.codePointAt(0));
    const left = Math.round(bbox.minX);
    const right = Math.round(advanceWidth - bbox.maxX);
    const adjustedLeft = Math.ceil(left * 0.5 + padding);
    const adjustedRight = Math.ceil(right * 0.5 + padding);
    const offset = adjustedLeft - left;
    const width = advanceWidth + offset + adjustedRight - right;
    close(title(char).width, width / 1000);
    close(title(char).offset, offset / 1000);
    const text = make(t, { text: char });
    close(text.bounds.width, width * 38 / 1000);
    close(children(text.rubyList[0])[0].x, offset * 38 / 1000);
  }
});

test('title spacing adjusts proportional Han and kana advances from the loaded font', t => {
  const entry = { status: 'loaded', fontData: fonts.fonts.get('ygo-jp').fontData };
  const loadedFonts = new Map([['ygo-jp', entry]]);
  const font = getFontInfo(entry);
  const glyphForCodePoint = font.glyphForCodePoint.bind(font);
  const proportionalGlyphs = new Map([
    ['日'.codePointAt(0), { advanceWidth: 834, bbox: { minX: 158, maxX: 681 } }],
    ['あ'.codePointAt(0), { advanceWidth: 779, bbox: { minX: 40, maxX: 738 } }],
  ]);
  t.mock.method(font, 'glyphForCodePoint', code => proportionalGlyphs.get(code) ?? glyphForCodePoint(code));

  const title = getGlyphMetrics('ygo-jp', 'title', loadedFonts);
  for (const char of '日あ') {
    const text = withTextLayoutContext({ fontVersion: 0, loadedFonts }, () => make(t, { text: char }));
    assert.ok(text.rubyList[0].bodyRun, char);
    const metrics = title(char);
    close(text.bounds.width, metrics.width * 38);
    close(children(text.rubyList[0])[0].x, metrics.offset * 38);
  }
});

test('title spacing supplies finite metrics for every eligible glyph', () => {
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const title = getGlyphMetrics('ygo-jp', 'title');
  let count = 0;
  for (const code of font.characterSet) {
    const char = String.fromCodePoint(code);
    if (!isSpacingCharacter(char)) continue;
    count++;
    const restored = title(char);
    assert.ok(restored && restored.width > 0 && Number.isFinite(restored.width) && Number.isFinite(restored.offset), char);
  }
  assert.ok(count >= 6901, `covered ${count} eligible glyphs`);
});

test('Japanese title fitting anchors the first origin and the last ink independently of ruby grouping', async t => {
  const card = new YugiohCard({ skia, resourcePath, data: {
    language: 'jp', cardLayout: 'monster', attribute: 'dark', name: '日あー', renderScale: 0.15,
  } });
  t.after(() => card.leafer.destroy(true));
  await card.ready;
  const title = card.nameNode;
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const edge = (ch, side) => font.glyphForCodePoint(ch.codePointAt(0)).bbox[side] * title.fontSize * title.lastSegmentScaleX / font.unitsPerEm;
  const update = async data => {
    card.setData(data);
    await card.ready;
  };
  close(title.x, 112);
  close(title.fontSize, 13 * 600 / 72);
  close(title.y + title.getLineHeight() / 2 + 0.35 * title.fontSize, 198.5);
  close(title.lastSegmentScaleX, 1);
  close(origins(title)[0], 0);
  close(title.bounds.width, origins(title).at(-1) + edge('ー', 'maxX'));
  const name = '「' + '日あー'.repeat(6) + '」';
  await update({ name });
  const expected = origins(title);
  const scale = title.lastSegmentScaleX;
  assert.ok(scale < 1);
  close(title.x + expected[0] + edge('「', 'minX'), 112);
  close(title.x + expected.at(-1) + edge('」', 'maxX'), 1144);
  close(title.bounds.width, 1032);
  await update({ name: `[${name}(テスト)]`, nameFinish: 'silver-prism' });
  close(title.lastSegmentScaleX, scale);
  close(title.getLineRemainWidth(title.rubyList), 0);
  origins(title).forEach((x, i) => close(x, expected[i]));
  await update({ name: '日', nameTextAlign: 'right', nameFinish: '' });
  close(title.x, 116);
  close(title.width, 1033);
  close(title.rubyList[0].rubyNode.x + title.rubyList[0].width, title.width);
  await update({ nameTextAlign: 'left', attribute: '' });
  close(title.x, 116);
  close(title.width, 1161);
  await update({ attribute: 'dark' });
  close(title.x, 112);
  close(origins(title)[0], 0);
});

test('modern Japanese name positions follow short, mixed and compressed Series 13 prints', async t => {
  const card = new YugiohCard({ skia, resourcePath, data: {
    language: 'jp', cardLayout: 'monster', attribute: 'earth', renderScale: 0.15,
  } });
  t.after(() => card.leafer.destroy(true));
  await card.ready;
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  // 扫描图按卡框对齐到 1394 × 2031。比较所有非空字符的墨框中心，不对单字二次对齐。
  const samples = [
    {
      code: 'WPP7-JP073', cardLayout: 'spell', name: '[魔(ま)][術(じゅつ)][師(し)]の[空(くう)][華(げ)]',
      centers: [164.7, 274.7, 384.9, 484.5, 583.7, 689.6], tolerance: 1.5,
    },
    {
      code: 'TH03-JP011', cardLayout: 'monster', name: '[H(ヒロイック)]・[C(チャレンジャー)] エクストラ・ソード',
      centers: [150.5, 218.2, 281.6, 392.2, 485.7, 571.2, 662.6, 741.1, 808.6, 881.8, 968.9, 1062.7], tolerance: 4,
    },
    {
      code: 'DOOD-JP075', cardLayout: 'trap', name: 'アルトメギア・ペリペティア－[激(げき)][動(どう)]－',
      centers: [145.5, 204.7, 267.7, 317, 384.9, 441.4, 489.2, 547, 607.9, 665.1, 726.5, 782.1, 841.2, 904.5, 976.3, 1047, 1117.9],
      tolerance: 4,
    },
  ];
  for (const { code, cardLayout, name, centers, tolerance } of samples) {
    card.setData({ cardLayout, name });
    await card.ready;
    const title = card.nameNode;
    const offsets = origins(title);
    const chars = Array.from(title.rubyList.map(item => item.text).join(''));
    assert.equal(offsets.length, chars.length, code);
    const actual = chars.flatMap((ch, i) => {
      if (ch === ' ') return [];
      const { minX, maxX } = font.glyphForCodePoint(ch.codePointAt(0)).bbox;
      const center = (minX + maxX) * title.fontSize * title.lastSegmentScaleX / (2 * font.unitsPerEm);
      return [title.x + offsets[i] + center];
    });
    assert.equal(actual.length, centers.length, code);
    const error = actual.reduce((sum, x, i) => sum + Math.abs(x - centers[i]), 0) / actual.length;
    assert.ok(error < tolerance, `${code} mean error ${error}px`);
  }
});

test('title digit strings keep native shaping and their two boundary gaps across ruby splits', t => {
  const options = { jpTitle: 'ink', fontSize: 108, width: 280, height: 200 };
  const plain = make(t, { ...options, text: '日1234の' });
  assert.ok(plain.lastSegmentScaleX < 1);
  const expected = origins(plain);
  assert.equal(expected.length, 3);
  for (const text of ['[日1234の(テスト)]', '[日(ひ)][1234(テスト)]の']) {
    const result = make(t, { ...options, text });
    close(result.lastSegmentScaleX, plain.lastSegmentScaleX);
    close(result.bounds.width, 280);
    origins(result).forEach((x, i) => close(x, expected[i]));
  }
});

test('name spacing follows the native length of the whole line without affecting base pairs', t => {
  const value = make(t, { text: 'スト', jpTitle: 'ink', rtFontSize: 12 });
  const short = step(value);
  for (const [length, reduction] of [[6, 0], [9, 5], [12, 10], [16, 10], [6, 0]]) {
    const tail = 'カ'.repeat(length - 2);
    for (const prefix of ['スト', '[スト(テスト)]', '[ス(す)][ト(と)]']) {
      value.set({ text: prefix + tail });
      close(step(value), short - reduction);
    }
  }
  value.set({ text: 'ストカカカカカカか\u3099' });
  close(step(value), short - 5);
  value.set({ text: 'ストカカカカカカ\u200bカ' });
  close(step(value), short - 5);
  value.set({ text: '魔法' });
  close(step(value), 1000);
  value.set({ jpTitle: false });
  assert.ok(step(value) > 1000);
  for (const [text, space] of [['日カ', 30], ['盟－', 60], ['－ス', 30], ['日の', 0]]) {
    value.set({ text, jpTitle: false });
    const fixed = step(value);
    value.set({ jpTitle: 'ink' });
    close(step(value), fixed + space);
  }
});

test('name spaces retain their width inside a reading group and after a number', t => {
  const value = make(t, { text: '日 日', jpTitle: 'ink', rtFontSize: 12 });
  const em = value.fontSize;
  // 「日」的分类字框是 816u。半角空格为 270u，全角空格保留整个字身。
  close(origins(value).at(-1), (0.816 + 0.27) * em);
  value.set({ text: '日　日' });
  close(origins(value).at(-1), (0.816 + 1) * em);
  value.set({ text: '日123 日' });
  const expected = origins(value);
  const digits = value.rubyList.find(item => item.text === '123');
  close(expected.at(-1) - expected[1], digits.width + (0.33 - 0.095) * em);
  for (const text of ['[日123 日(テスト)]', '日[123(に)] 日']) {
    value.set({ text });
    const actual = origins(value);
    assert.equal(actual.length, expected.length);
    actual.forEach((x, i) => close(x, expected[i]));
  }
});

test('compressed Japanese titles tuck small katakana under the preceding strokes', t => {
  const name = 'エヴォルテクター シュバリエ';
  const text = make(t, { text: name, fontSize: 13 * 600 / 72, width: 1032, height: 200, jpTitle: 'ink' });
  assert.equal(text.currentLine, 0);
  assert.ok(text.lastSegmentScaleX < 1 && text.bounds.width <= text.width);
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const x = origins(text);
  const em = text.fontSize * text.lastSegmentScaleX;
  const center = i => {
    const { minX, maxX } = font.glyphForCodePoint(name.codePointAt(i)).bbox;
    return x[i] + (minX + maxX) * em / (2 * font.unitsPerEm);
  };
  // SR09-JP006 扫描图的相邻墨框中心距，包含整行横压。
  for (const [pair, expected] of [['ヴォ', 62.8], ['シュ', 67.8]]) {
    const i = name.indexOf(pair);
    assert.ok(Math.abs(center(i + 1) - center(i) - expected) < 2, pair);
  }
});

test('title contours preserve clearance and apply once across reading boundaries', t => {
  const title = getGlyphMetrics('ygo-jp', 'title', fonts.fonts);
  assert.ok(title.pair('ヴ', 'ォ') < 0);
  for (const [a, b] of ['キャ', 'ヴオ', 'ヴッ', 'ッォ', 'ァィ', 'ーォ', '漢ォ', 'しゅ', '日あ', 'A日', '日1', 'S・', '－A']) {
    assert.notEqual(title.pair(a, b), 0, a + b);
    assert.ok(title.pairMetrics(a, b).clearance >= 64, a + b);
  }
  for (const [a, b] of ['D-', '-H', '日 ', ' A', '日「', '１日', '日①']) close(title.pair(a, b), 0);
  const plain = make(t, { text: 'ヴォ', jpTitle: true });
  for (const text of ['[ヴォ(ヴォ)]', '[ヴ(ヴ)][ォ(ォ)]']) {
    const annotated = make(t, { text, jpTitle: true, rtFontSize: 12 });
    close(step(annotated), step(plain));
    close(annotated.bounds.width, plain.bounds.width);
  }
  assert.ok(step(plain) < step(optical(t, 'ヴォ')));
  const native = make(t, { text: 'ヴォ', sideBearingMode: 'native' });
  close(native.bounds.width, 2 * native.fontSize);
});

test('optical spacing follows the outline gaps measured on uncompressed OCG effect lines', t => {
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  // 实卡墨框间距，已归一到 1000 UPM。两组假名的原生间距只差 6u。
  const scans = [
    ['SD42-JP033', 'フィ', 257], ['SD42-JP033', 'ルド', 307],
    ['SD42-JP003', '。そ', 272], ['SD42-JP008', '①：', 296],
    ['DP27-JP020', '、戻', 159], ['DP27-JP020', '５０', 307], ['DP27-JP012', '００', 287],
  ];
  for (const [card, pair, expected] of scans) {
    const [a, b] = Array.from(pair, c => font.glyphForCodePoint(c.codePointAt(0)).bbox);
    const actual = step(optical(t, pair)) + b.minX - a.maxX;
    assert.ok(Math.abs(actual - expected) < 6, card + ' ' + pair + ' ' + actual);
  }
});

test('Japanese punctuation keeps its outline and trims each side only once', t => {
  for (const mark of '。、「」・：【】（）『』') {
    close(make(t, { text: mark }).bounds.width, 19);
    close(optical(t, mark).bounds.width, 19);
  }
  for (const pair of ['。そ', '、戻', '」を', 'の「']) close(step(optical(t, pair)), 400);
  close(step(optical(t, '。①')), 592);
  close(step(optical(t, '。⑳')), 592);
  const line = optical(t, '【日】', { punctuationTrim: 'both' });
  const positions = origins(line);
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const edge = (char, side) => font.glyphForCodePoint(char.codePointAt(0)).bbox[side] * 38 / 1000;
  close(positions[0] + edge('【', 'minX'), 0);
  close(positions.at(-1) + edge('】', 'maxX'), line.bounds.width);
});

test('body pairs survive ruby boundaries, tracking and small-size layout without double adjustment', t => {
  const plain = optical(t, 'フィルド');
  const positions = origins(plain);
  for (const input of ['[フィルド(ふ)]', '[フ(ふ)]ィ[ル(る)]ド', 'フィ[ルド(る)]']) {
    const text = optical(t, input, { letterSpacing: 2 });
    close(text.bounds.width, plain.bounds.width + 8);
    origins(text).forEach((x, i) => close(x, positions[i] + i * 2));
  }
  const small = optical(t, 'フィルド', { width: 100, height: 24, autoSmallSize: true, smallFontSize: 19 });
  assert.ok(small.isSmallSize);
  close(small.bounds.width, plain.bounds.width / 2);
  origins(small).forEach((x, i) => close(x, positions[i] / 2));
});

test('optical pairs affect wrapping and segment fitting only while both glyphs share a line', t => {
  const text = optical(t, 'ルド', { width: 65 });
  assert.equal(text.currentLine, 1);
  close(text.rubyList[1].rubyNode.x, 0);
  text.set({ width: 66 });
  assert.equal(text.currentLine, 0);
  assert.ok(text.rubyList[1].gapBefore > 0);
  text.set({ width: 65, compressSegments: [1] });
  close(text.segmentScaleX.get(0), 0.988);
  close(text.bounds.width, optical(t, 'ルド').bounds.width * 0.988);
  const negative = optical(t, '対象', { width: 75, compressSegments: [1] });
  close(negative.segmentScaleX.get(0), 1);
  assert.ok(negative.rubyList[1].gapBefore < 0 && negative.bounds.width < 75);
  for (const separator of [' ', '\n', '\u200b', '　', '𠮷', 'か\u3099']) {
    const spaced = optical(t, 'ル' + separator + 'ド');
    close(spaced.rubyList.at(-1).gapBefore ?? 0, 0);
    if (separator === '\n') close(spaced.rubyList.at(-1).rubyNode.x, 0);
  }
});

test('long adjacent readings limit negative optical spacing at the point of contact', t => {
  const short = optical(t, '[対(たい)][象(しょう)]');
  close(short.bounds.width, optical(t, '対象').bounds.width);
  const long = optical(t, '[対(たいたいたい)][象(しょうしょう)]');
  const [a, b] = long.flatItemList.map(item => item.rt.rtNode.getBounds('content', 'local'));
  close(a.x + a.width, b.x);
  close(b.x + b.width, long.bounds.width);
});

test('line trials reuse measured pairs and only commit the gap on the same line', t => {
  const resolver = getGlyphMetrics('ygo-jp', 'optical', fonts.fonts);
  const pair = t.mock.method(resolver, 'pair');
  const text = optical(t, 'ルド', { width: 65 });
  const count = pair.mock.callCount();
  assert.ok(count > 0);
  const second = text.rubyList[1];
  const gap = second.pairGapEm * text.fontSize;
  assert.ok(gap > 0);
  for (const scale of [0.8, 1, 0.9, 1]) {
    const before = second.gapBefore;
    const height = text.measureLayoutHeight(scale);
    close(second.gapBefore, before);
    text.lastSegmentScaleX = scale;
    text.relayoutBody();
    close(text.getLayoutHeight(), height);
    close(second.gapBefore, scale === 1 ? 0 : gap * scale);
  }
  assert.equal(pair.mock.callCount(), count);
});

test('Latin pairs keep proportional widths, with title tightening only when contours interlock', t => {
  const font = getFontInfo(fonts.fonts.get('ygo-jp'));
  const width = char => font.glyphForCodePoint(char.codePointAt(0)).advanceWidth;
  assert.ok(step(make(t, { text: 'AV' })) < width('A') - 50);
  close(step(make(t, { text: 'LP' })), width('L'));
  assert.ok(step(optical(t, 'LP')) > width('L'));
  close(optical(t, 'ＡＶ').bounds.width, 76);
  assert.ok(optical(t, 'ＡＶ').rubyList.every(ruby => !ruby.bodyRun));
});

test('optical spacing measures centered punctuation on either side of Latin letters', t => {
  const title = getGlyphMetrics('ygo-jp', 'title', fonts.fonts);
  const body = getGlyphMetrics('ygo-jp', 'optical', fonts.fonts);
  for (const mark of '・：；') {
    for (const [a, b] of ['S' + mark, mark + 'X']) {
      assert.notEqual(title.pair(a, b), 0);
      assert.notEqual(body.pair(a, b), 0);
    }
  }
  // 实卡扣去行内统一字距后，相对半角标点框多出的间距中位数，单位为 1000 UPM。
  for (const [text, gap] of [['S・', 127], ['・X', 68], ['：S', 113]]) {
    const actual = step(optical(t, text)) - step(make(t, { text })) + title.pair(...text) * 1000;
    assert.ok(Math.abs(actual - gap) < 6, text + ' ' + actual);
  }
  for (const [a, b] of ['、S', 'X「', 'A日', 'のP', 'X！', '？Y']) close(body.pair(a, b), 0);
});

test('unreadable paths fall back to base metrics and do not affect other loaded font entries', t => {
  const entry = { status: 'loaded', fontData: fonts.fonts.get('ygo-jp').fontData };
  const font = getFontInfo(entry);
  const original = font.glyphForCodePoint.bind(font);
  let attempts = 0;
  t.mock.method(font, 'glyphForCodePoint', code => {
    const { advanceWidth, bbox } = original(code);
    return { advanceWidth, bbox, get path() { attempts++; throw new Error('no outline'); } };
  });
  const loadedFonts = new Map([['ygo-jp', entry]]);
  const text = withTextLayoutContext({ fontVersion: 0, loadedFonts }, () => optical(t, 'ルドルド'));
  close(text.bounds.width, 2 * (make(t, { text: 'ル' }).bounds.width + make(t, { text: 'ド' }).bounds.width));
  assert.equal(attempts, 2);
  assert.ok(optical(t, 'ルドルド').bounds.width > text.bounds.width);
  const title = getGlyphMetrics('ygo-jp', 'title', loadedFonts);
  close(title.pair('ヴ', 'ォ'), 0);
});

test('halfwidth digits, ASCII punctuation, other scripts, whitespace and missing glyphs keep native metrics', t => {
  for (const char of ['0', 'Ａ', 'Ω', 'Ж', '.', ',', '-', '゛', '゜', ' ', '　', '𠮷']) {
    assert.equal(getGlyphMetrics('ygo-jp', 'title')(char), null, char);
    const text = make(t, { text: `${char}0` });
    close(text.bounds.width, make(t, { text: `${char}0`, sideBearingMode: 'native' }).bounds.width);
    assert.ok(text.rubyList.every(ruby => !ruby.bodyRun), char);
  }
  for (const char of '⑴⒈Ⓐ⓪㉑⓵❶㊀\u{1F10B}') assert.equal(isSpacingCharacter(char), false, char);
});

test('native and invalid spacing modes use native layout; mode changes replace old nodes', t => {
  const text = make(t);
  for (const mode of ['native', undefined, null, 0.5, 'unexpected']) {
    text.set({ sideBearingMode: 'title' });
    text.set({ sideBearingMode: mode });
    close(text.bounds.width, 38);
    assert.equal(text.rubyList[0].rubyNode.tag, 'Text');
  }
  text.set({ sideBearingMode: 'title' });
  const previous = text.rubyList[0].rubyNode;
  close(text.bounds.width, 816 * 38 / 1000);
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
  assert.equal(getGlyphMetrics('ygo-jp', 'title', new Map([['ygo-jp', { status: 'loaded' }]])), null);
  assert.equal(getFontInfo({ fontData: new Uint8Array([0, 1, 2]) }), null);
  const entry = { status: 'loaded', fontData: fonts.fonts.get('ygo-jp').fontData };
  t.mock.method(getFontInfo(entry), 'glyphForCodePoint', () => ({ advanceWidth: NaN, bbox: {} }));
  assert.equal(getGlyphMetrics('ygo-jp', 'title', new Map([['ygo-jp', entry]]))('日'), null);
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
  const first = getGlyphMetrics('ygo-jp', 'title', loadedFonts);
  assert.deepEqual(measurements, [], 'creating the resolver does not measure any glyph');
  first('日'); first('日');
  assert.deepEqual(measurements, ['日'], 'title spacing measures only requested glyphs');
  for (const fontVersion of [0, 1, 7]) {
    withTextLayoutContext({ fontVersion, loadedFonts }, () => make(t, { text: '[日(X)]', fontSize: 20 + fontVersion }));
  }
  assert.equal(measurements.filter(char => char === '日').length, 1, 'another instance, size or card version does not remeasure the glyph');
  const second = getGlyphMetrics('ygo-jp', 'optical', loadedFonts);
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
  close(text.bounds.width, 816 * 38 / 1000);
  const tc = make(t, { fontFamily: 'ygo-tc' });
  const tcOriginal = make(t, { fontFamily: 'ygo-tc', sideBearingMode: 'native' });
  assert.equal(getFontInfo(fonts.fonts.get('ygo-tc')).unitsPerEm, 1024);
  assert.ok(tc.rubyList[0].bodyRun && tc.bounds.width < tcOriginal.bounds.width);
});

test('mixed native runs retain shaping, letter spacing and full-width spaces', t => {
  const text = make(t, { text: '[日12,.　あ(X)]', letterSpacing: 2 });
  const ruby = text.rubyList[0];
  const nodes = children(ruby);
  assert.deepEqual(nodes.map(node => node.text), ['日', '12,.　', 'あ']);
  const gap = getGlyphMetrics('ygo-jp', 'title').pair('日', '1');
  close(ruby.width, ((816 + 841) / 1000 + gap) * 38 + 4 + nodes[1].getBounds('content', 'inner').width);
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
  close(item.ruby.width, (816 / 1000 * 2 + getGlyphMetrics('ygo-jp', 'title').pair('日', '日')) * 38);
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
  const text = make(t, { text: 'の[X(ながながながなが)]・[X(ながながながなが)]モ', sideBearingMode: 'title' });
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
  text.set({ height: 200, color: '#f00', strokeWidth: 1 });
  const nodes = children(text.rubyList[0]);
  assert.ok(nodes.every(node => node.fontSize === 38 && node.fill === '#f00' && node.stroke === '#f00'));
  close(text.rubyList[0].width, text.rubyList[0].bodyRun.width * text.rubyList[0].rubyNode.scaleX);
});

test('trimmed and native single-glyph renders have identical ink pixels', async () => {
  const crop = async mode => {
    const view = new Leafer({ width: 130, height: 110 });
    try {
      // Align the glyph to the same pixel phase before comparing its rasterized outline.
      const x = 20 + (mode === 'title' ? 95 * 64 / 1000 : 0);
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
  assert.deepEqual(await crop('title'), await crop('native'));
});

test('OCG separates Japanese title and optical effect spacing while Series 2 uses native advances', async t => {
  for (const Card of [YugiohCard, YugiohSeries2Card]) {
    const modern = Card === YugiohCard;
    const titleAdvance = modern ? make(t, { text: '日あー', jpTitle: true }).bounds.width / 38 : 3;
    const bodyAdvance = modern ? make(t, { text: '日あー', sideBearingMode: 'optical' }).bounds.width / 38 : 3;
    const card = new Card({ resourcePath, skia, data: { language: 'jp', renderScale: 0.15, name: '[日あー(にち)]', monsterTypeLine: 'ドラゴン族／通常', cardText: '[日あー(にち)] ０１２３４５６７８９', cardLayout: 'spell', artwork: path.resolve('src/assets/image/blue-eyes.jpg') } });
    t.after(() => card.leafer.destroy(true));
    await card.ready;
    for (const [text, advance] of [[card.nameNode, titleAdvance], [card.cardTextNode, bodyAdvance]]) {
      assert.equal(text.rubyList.some(ruby => ruby.bodyRun), modern);
      close(text.rubyList[0].normalWidth, advance * text.fontSize);
    }
    assert.match((await card.leafer.export('png', { screenshot: true })).data, /^data:image\/png;base64,/);
    if (modern) {
      card.setData({ language: 'en', name: 'Normal English', cardText: 'Normal English' });
      await card.ready;
      assert.ok(card.nameNode.rubyList.every(ruby => !ruby.bodyRun));
      card.setData({ language: 'jp', cardLayout: 'pendulum', pendulumEffect: '日あー' });
      await card.ready;
      assert.ok(card.monsterTypeLineNode.rubyList.every(ruby => !ruby.bodyRun));
      assert.ok(card.pendulumEffectNode.rubyList.some(ruby => ruby.bodyRun));
      close(card.pendulumEffectNode.bounds.width, bodyAdvance * card.pendulumEffectNode.fontSize);
    } else {
      assert.ok(card.spellTrapLabelNode.children.at(-1).rubyList.every(ruby => !ruby.bodyRun));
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
