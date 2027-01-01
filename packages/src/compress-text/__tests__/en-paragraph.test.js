import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { useCanvas } from '#leafer';
import skia from 'skia-canvas';
import { CompressText } from '../compress-text.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';
import { pt, textLinePt } from '../../card/style-types.ts';

useCanvas('skia', skia);
getNodeFontResource(path.resolve('src/assets/yugioh-card/yugioh/font'), skia);

function makeText(t, data) {
  const small = textLinePt(4.2, 4.4);
  const text = new CompressText({
    fontFamily: 'ygo-en', enParagraph: 'effect', ...textLinePt(5, 5.1),
    autoSmallSize: true, smallFontSize: small.fontSize, smallLineHeight: small.lineHeight,
    ...data,
  });
  t.after(() => text.destroy());
  return text;
}

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, [actual, expected].join(' != '));
const content = text => [...text.rubyLineMap.values()].map(line => line.map(r => r.text).join(''));

test('a shared scale of exactly 70% keeps regular type, one smaller width retries at the small pitch', t => {
  const text = makeText(t, { text: 'card card card\nend', height: pt(10.2) });
  const boundary = text.rubyLineMap.get(0).reduce((sum, r) => sum + r.originalWidth * 0.7, 0);
  text.set({ width: boundary });
  assert.equal(text.isSmallSize, false);
  assert.equal(text.lastSegmentScaleX, 0.7);
  close(text.getLineHeight(), pt(5.1));
  assert.deepEqual(content(text), ['card card card\n', 'end']);
  text.set({ width: boundary - 0.001 });
  assert.equal(text.isSmallSize, true);
  assert.ok(text.lastSegmentScaleX > 0.83 && text.lastSegmentScaleX < 0.84);
  close(text.getLineHeight(), pt(4.4));
  for (const r of text.rubyList.filter(r => r.text.trim())) {
    close(r.rubyNode.scaleX, text.lastSegmentScaleX);
    close(r.rubyNode.fontSize, pt(4.2));
    close(r.rubyNode.y, r.line * pt(4.4));
  }
  text.set({ fontSizeScale: 1.1, height: pt(10.2) * 1.1 });
  assert.equal(text.isSmallSize, false);
  assert.ok(text.lastSegmentScaleX < 0.7);
  close(text.getLineHeight(), pt(5.1) * 1.1);
});

test('a word space just beyond the edge stays with the preceding line, including with annotations', t => {
  for (const first of ['card', '[card(a)]']) {
    const text = makeText(t, { text: first + ' card card', textAlign: 'left' });
    const space = text.rubyList[1];
    const width = text.rubyList[0].width * 2 + space.width * 1.5;
    text.set({ width });
    assert.deepEqual(content(text), ['card card', 'card']);
    assert.equal(text.rubyLineMap.get(1)[0].rubyNode.x, 0);
    text.set({ width: width * 2 });
    assert.deepEqual(content(text), ['card card card']);
  }
});

test('a standalone 1 stays with its word but its space still participates in justification', t => {
  const text = makeText(t, { text: 'Draw 1 card now', width: 142 });
  for (const first of ['Draw', '[Draw(d)]']) {
    text.set({ text: first + ' 1 card now' });
    assert.deepEqual(content(text), ['Draw', '1 card', 'now']);
    close(text.measureLayoutHeight(1), text.getLayoutHeight());
    const [one, space, card] = text.rubyLineMap.get(1);
    assert.ok(card.rubyNode.x > one.width + space.width);
    close(card.rubyNode.x + card.width, text.width);
  }
  text.set({ text: 'Draw 1 "card"' });
  assert.deepEqual(content(text), ['Draw', '1 "card"']);
  text.set({ text: '1 card', width: 90 });
  assert.deepEqual(content(text), ['1', 'card']);
  text.set({ width: 142 });
  assert.deepEqual(content(text), ['1 card']);
});

test('numeric suffixes, explicit groups and breaks keep their own boundaries', t => {
  const text = makeText(t, { text: 'Draw 1\ncard', width: 142 });
  assert.deepEqual(content(text), ['Draw 1\n', 'card']);
  for (const number of ['2', '11', '1+', '1.']) {
    text.set({ text: 'Draw ' + number + ' card' });
    assert.deepEqual(content(text), ['Draw ' + number, 'card']);
  }
  for (const phrase of ['[1()] card', '1 [card()]', '1  card']) {
    text.set({ text: 'Draw ' + phrase });
    assert.deepEqual(content(text), ['Draw 1', 'card']);
  }
  text.set({ text: 'Draw 1 card', enParagraph: undefined });
  assert.deepEqual(content(text), ['Draw 1', 'card']);
});

test('punctuation widens only the following word space in both size trials', t => {
  const text = makeText(t, { text: 'a, a. a: a; a a', height: pt(5.1), wordSpacing: 1 });
  const check = () => {
    const spaces = text.rubyList.filter(r => r.text === ' ');
    assert.equal(spaces.length, 5);
    for (const gap of spaces.slice(0, -1)) {
      close(gap.originalWidth - spaces.at(-1).originalWidth, text.getCurrentFontSize() * 0.035);
    }
  };
  check();
  const width = text.rubyList.reduce((sum, r) => sum + r.originalWidth * 0.7, 0);
  text.set({ width: width - 0.1 });
  assert.equal(text.isSmallSize, true);
  check();
  text.set({ width });
  assert.equal(text.isSmallSize, false);
  check();
});

test('word justification preserves hyphenated words and limits the extra space on every paragraph end', t => {
  const text = makeText(t, { text: 'long-term cards together\nGo now\nGo now', width: 310 });
  const [first, ...rest] = [...text.rubyLineMap.values()];
  assert.deepEqual(content(text), ['long-term cards', 'together\n', 'Go now\n', 'Go now']);
  assert.equal(first[0].text, 'long-');
  close(first[1].rubyNode.x, first[0].width);
  close(first.at(-1).rubyNode.x + first.at(-1).width, text.width);
  for (const [go, space, now] of rest.slice(1)) close(now.rubyNode.x - go.width, 1.2 * space.width);
  for (const textAlign of ['left', 'center', 'right']) {
    text.set({ textAlign });
    const [go, space, now] = text.rubyLineMap.get(3);
    const free = text.width - go.width - space.width - now.width;
    close(go.rubyNode.x, free * { left: 0, center: 0.5, right: 1 }[textAlign]);
  }
});

test('a typed space after the bullet supplies the gap without additional justification', t => {
  const text = makeText(t, { text: '● card card together', width: 280 });
  const [bullet, space, first] = text.rubyLineMap.get(0);
  assert.equal(text.currentLine, 1);
  assert.equal(space.text, ' ');
  close(first.rubyNode.x, bullet.normalWidth + space.width);
  close(text.bounds.width, 280);
});

test('explicit lines and blank lines survive every shared scale trial, with or without ruby', t => {
  for (const word of ['card', '[card(reading)]']) {
    const text = makeText(t, {
      text: '●' + (word + ' ').repeat(12) + '\r\n\r\nLast words\nLast words',
      width: 210, height: 205, compressSegments: [4], textAlign: 'left',
    });
    assert.equal(text.hardBreakSegments.length, 4);
    close(text.getMinimumLayoutHeight(), 4 * text.getLineHeight());
    assert.equal(text.segmentScaleX.get(3), 1);
    for (const scale of [1, 0.94, 0.7, 0.54, 0.1]) {
      const before = content(text);
      const height = text.measureLayoutHeight(scale);
      assert.deepEqual(content(text), before);
      text.lastSegmentScaleX = scale;
      text.relayoutBody();
      close(height, text.getLayoutHeight());
      assert.equal(text.rubyList[0].rubyNode.scaleX, 1);
      assert.equal(text.rubyList.at(-1).rubyNode.scaleX, 1);
    }
  }
});

test('a single paragraph or a leading bullet in a material frame remains ordinary effect text', t => {
  const words = Array(18).fill('card').join(' ');
  const text = makeText(t, { enParagraph: 'material', text: words, width: 300 });
  for (const value of [words, '●' + words + '\nEnd', '\n' + words]) {
    text.set({ text: value });
    assert.equal(text.segmentScaleX.size, 0);
    assert.ok(text.currentLine > 1);
  }
});
