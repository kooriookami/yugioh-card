import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { useCanvas } from 'leafer-unified';
import skia from 'skia-canvas';
import { YugiohCard } from '../../../index.ts';
import { CompressText } from '../compress-text.ts';
import { withTextLayoutContext } from '../layout-context.ts';
import { jpParagraph } from '../layout/jp-paragraph.ts';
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
const checkLine = text => {
  let last;
  for (const { ruby, rt } of text.flatItemList) {
    if (!rt.rtNode) continue;
    const { x, width } = rt.rtNode.getBounds('content', 'local');
    assert.ok(x >= -1e-5 && x + width <= text.width + 1e-5, rt.text);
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
  close(span(title.flatItemList[0]), 959, 6);
  card.setData({ name: '[鉄獣式撃滅兵装(トライブリゲード・アームズ)]“[Mouser(マウザー)]”', applyNameGradient: true, nameTextAlign: 'right' });
  await card.ready;
  check();
  assert.equal(find(title, 'Mouser').rt.rtNode.scaleX, 1);
  assert.match((await card.leafer.export('png', { screenshot: true })).data, /^data:image\/png;base64,/);
  card.setData({ name: '[世(せ)]', nameTextAlign: 'center', applyNameGradient: false });
  await card.ready;
  close(title.lastSegmentScaleX, 1);
  close(find(title, '世').rt.rtNode.x, title.width / 2);
});

test('overlong readings share one title frame even when the normal minimum widths cannot fit', async t => {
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
      assert.ok(rtNode.scaleX > 0 && rtNode.scaleX < 0.6);
      const { x, width } = rtNode.getBounds('content', 'local');
      assert.ok(x >= edge - 1e-5);
      edge = x + width;
    }
    assert.ok(edge <= title.width + 1e-5);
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
  for (const [width, height, expands] of [[470, 385, true], [510, 385, false], [545, 96, true]]) {
    text.set({ width, height });
    const item = find(text, '転生炎獣');
    const before = item.ruby.originalWidth * jpParagraph.emRatio * text.lastSegmentScaleX;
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

test('material readings keep the original spread across wrapped lines in both layout paths', t => {
  const term = '[捕食植物(プレデター・プランツ)]';
  const text = body(t, term + 'の'.repeat(12) + term + '\nこの' + term + 'の'.repeat(24), {
    width: 475, jpParagraph: { material: true },
  });
  for (const textAlign of ['justify', 'left']) {
    text.set({ textAlign });
    const [first, second, effect] = text.flatItemList.filter(item => item.rt.text);
    assert.ok(second.ruby.line > first.ruby.line);
    for (const item of [first, second]) close(span(item), item.ruby.width * 0.9 - 13);
    const before = textAlign === 'justify' ? effect.ruby.originalWidth * jpParagraph.emRatio : effect.ruby.width;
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
    close(span(plant), plant.ruby.width * 0.9 - 6.5 * scale);
    close(span(kana), kana.ruby.width * 0.9 - 13 * scale);
    // RV02 的「海晶乙女」若直接套用 0.96，会比原来的注音窄约 6px。
    close(span(find(text, '海晶乙女')), 116.8 * scale, 0.01);
    checkLine(text);
  }
});

test('long readings borrow horizontal space and condense independently of the parent', async t => {
  const card = await cardWith(t, {
    name: '[動(どう)][点(てん)]する[P(ペンデュラム)]',
    cardText: 'の[P(ペンデュラム)]モンスターと[EX(エクストラ)]デッキの[罠(トラップ)]カード',
  });
  const titleP = find(card.nameNode, 'P');
  const bodyP = find(card.cardTextNode, 'P');
  close(titleP.rt.rtNode.scaleX, 1);
  close(bodyP.rt.rtNode.scaleX, 0.8);
  close(span(bodyP), 42, 1);
  for (const item of [titleP, bodyP]) {
    assert.ok(span(item) > item.ruby.width);
    close(displacement(item), 0);
  }
  for (const base of ['EX', '罠']) close(find(card.cardTextNode, base).rt.rtNode.scaleX, 1);
  const vs = '[VS(ヴァンキッシュ・ソウル)]';
  card.setData({ name: 'Start for ' + vs + '!', cardText: 'の「' + vs + '」モンスター' });
  await card.ready;
  for (const line of [card.nameNode, card.cardTextNode]) {
    close(find(line, 'VS').rt.rtNode.scaleX, 0.8);
    checkLine(line);
  }
});

test('neighboring readings move apart without narrowing independent groups on the same line', t => {
  const text = body(t, 'の[L(リンク)][召(しょう)][喚(かん)]を[竜(りゅう)]');
  assert.ok(displacement(find(text, 'L')) < -2);
  assert.ok(displacement(find(text, '召')) > 2);
  close(find(text, 'L').rt.rtNode.scaleX, 1);
  const original = span(find(text, '竜'));
  checkLine(text);
  text.set({ text: 'の[L(リンク)][L(リンク)][L(リンク)][L(リンク)]を[竜(りゅう)]' });
  checkLine(text);
  assert.ok(find(text, 'L').rt.rtNode.scaleX < 1);
  close(span(find(text, '竜')), original);
  close(displacement(find(text, '竜')), 0);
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
