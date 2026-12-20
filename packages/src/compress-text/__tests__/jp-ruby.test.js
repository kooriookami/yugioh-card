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

test('a long title abbreviation uses its own ink width with either split or grouped readings', async t => {
  const suffix = '1000 [夢(む)][幻(げん)][虚(きょ)][光(こう)][神(しん)]ヌメロニアス・ヌメロニア';
  const card = await cardWith(t, { name: 'CiNo.' + suffix });
  const title = card.nameNode;
  const before = [title.lastSegmentScaleX, title.bounds.width, find(title, '夢').ruby.rubyNode.x];
  for (const prefix of ['[C(カオス)][i(イマジナリー)][No.(ナンバーズ)]', '[CiNo.(カオスイマジナリーナンバーズ)]']) {
    card.setData({ name: prefix + suffix });
    await card.ready;
    const digits = title.flatItemList.findIndex(({ ruby }) => ruby.text === '1000');
    assert.equal(digits, prefix.startsWith('[C(') ? 3 : 1);
    const group = title.flatItemList.slice(0, digits);
    const boxes = group.map(({ rt }) => rt.rtNode.getBounds('content', 'local'));
    const right = boxes.at(-1).x + boxes.at(-1).width;
    close(right - boxes[0].x, 120, 2);
    assert.ok(right <= title.rubyList[digits].rubyNode.x);
    for (const { ruby, rt } of group) {
      close(ruby.paddingLeft ?? 0, 0);
      close(ruby.paddingRight ?? 0, 0);
      assert.ok(rt.rtNode.scaleX > 0 && rt.rtNode.scaleX < 0.6);
    }
    close(title.lastSegmentScaleX, before[0]);
    close(title.bounds.width, before[1]);
    close(find(title, '夢').ruby.rubyNode.x, before[2]);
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
  close(displacement(find(text, 'L')), -1.6, 0.2);
  close(displacement(find(text, '召')), 1.6, 0.2);
  close(find(text, 'L').rt.rtNode.scaleX, 1);
  const original = span(find(text, '竜'));
  checkLine(text);
  text.set({ text: 'の[L(リンク)][L(リンク)][L(リンク)][L(リンク)]を[竜(りゅう)]' });
  checkLine(text);
  assert.ok(find(text, 'L').rt.rtNode.scaleX < 1);
  close(span(find(text, '竜')), original);
  close(displacement(find(text, '竜')), 0);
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
    close(displacement(find(text, '喚')), 0);
    checkLine(text);
  }
  text.set({ fontSizeScale: 1, text: 'て[X(エクシーズ)][素(そ)][材(ざい)]' });
  for (const base of ['X', '素', '材']) close(displacement(find(text, base)), 0);
  text.set({ text: 'の[P(ペンデュラム)][召(しょう)][喚(かん)]' });
  assert.ok(displacement(find(text, '召')) > 5);
  assert.ok(Math.abs(displacement(find(text, '喚'))) <= 2.6 + 1e-5);
  checkLine(text);
});

test('mixed letter spacing excludes short, grouped and explicit readings and never leaks into titles', t => {
  const value = body(t, 'の[X(エクシーズ)]モ');
  for (const [text, options] of [
    ['の[X(え)]モ', {}], ['の[EX(エクストラ)]モ', {}], ['の[X(エクシーズ)]モ', { rtScaleXOverride: 1 }],
    ['の[X(エクシーズ)]モ', { rtScaleXOverride: null, jpParagraph: undefined }],
    ['の[X(エクシーズ)]モ', { jpTitle: true, sideBearingMode: 'title' }],
  ]) {
    value.set({ text, ...options });
    for (const ruby of value.rubyList) close(ruby.gapBefore ?? 0, 0);
  }
  value.set({ jpTitle: false, sideBearingMode: 'optical', jpParagraph: {} });
  assert.ok(find(value, 'X').ruby.gapBefore > 6);
});

test('an infeasible line restores conservative letter widths and the next update can use optical spacing', t => {
  const sample = 'の[P(ペンデュラム)]モンスター';
  const text = body(t, sample.repeat(5), { width: 160, height: 45 });
  for (const { ruby, rt } of text.flatItemList.filter(item => item.rt.text)) {
    close(rt.rtNode.scaleX, 0.6);
    close(ruby.gapBefore ?? 0, 0);
  }
  text.set({ text: sample, width: 500, height: 270 });
  const letter = find(text, 'P');
  close(letter.rt.rtNode.scaleX, 0.8);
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

test('extreme kana and mixed readings condense around their own base without displacing neighbors', t => {
  const ritual = reading => 'カード１[枚(まい)]で[儀(' + reading + ')][式(しき)][召(しょう)][喚(かん)]の';
  for (const wrap of [false, true]) {
    const sample = reading => wrap ? 'このカードは魔法カードである。' + 'モンスター'.repeat(4) + ritual(reading) + 'モンスター'.repeat(8) : ritual(reading);
    const text = body(t, sample('ぎ'));
    const positions = () => text.rubyList.map(r => [r.line, r.rubyNode.x, r.width]);
    const original = positions();
    for (const reading of ['ぎ5666666555666656', 'ぎ' + 'あ'.repeat(16)]) {
      text.set({ text: sample(reading) });
      assert.deepEqual(positions(), original);
      const item = find(text, '儀');
      const node = item.rt.rtNode;
      close(displacement(item), 0);
      assert.ok(node.scaleX > 0 && node.scaleX < 0.6);
      assert.ok(node.getBounds('content', 'local').width <= item.ruby.width + 2 * text.rtFontSize);
      for (const base of ['枚', '式', '喚']) {
        const neighbor = find(text, base);
        close(displacement(neighbor), 0);
        close(neighbor.rt.rtNode.scaleX, 1);
      }
      checkLine(text, 9.75);
    }
  }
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
