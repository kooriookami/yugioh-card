import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Canvas, useCanvas } from '#leafer';
import skia from 'skia-canvas';
import { YugiohCard, YugiohSeries2Card } from '../../../index.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';
import { CompressText } from '../compress-text.ts';
import { getGlyphMeasurements } from '../glyph-metrics.ts';

useCanvas('skia', skia);
const resourcePath = path.resolve('src/assets/yugioh-card');
const { fonts } = getNodeFontResource(path.join(resourcePath, 'yugioh/font'), skia);
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);
const make = (t, data) => {
  const text = new CompressText({
    text: 'αⅢ', fontFamily: 'ygo-jp', fontSize: 80, rtFontFamily: 'ygo-jp', rtFontSize: 20,
    width: 500, textAlign: 'left', ...data,
  });
  t.after(() => text.destroy());
  return text;
};

test('feature changes invalidate shaping and metrics independently for base text and readings', t => {
  const flags = { OLDS: true, vert: false };
  const text = make(t, { text: '[αⅢ(αⅢ)]', fontFeatures: flags });
  const widths = (base, reading) => {
    const { ruby, rt } = text.flatItemList[0];
    close(ruby.normalWidth, base);
    close(rt.width, reading);
    assert.equal(ruby.rubyNode.fontFamily, 'ygo-jp');
  };
  widths(160, 26.88);
  const original = text.group;
  text.set({ fontFeatures: { vert: false, OLDS: true }, color: 'red' });
  assert.equal(text.group, original);
  flags.OLDS = false;
  assert.equal(text.fontFeatures.OLDS, true);
  widths(160, 26.88);
  text.set({ fontFeatures: flags, rtFontFeatures: { OLDS: true } });
  widths(107.52, 40);
  text.set({ fontFeatures: { olds: true }, rtFontFeatures: undefined });
  widths(107.52, 26.88);
  text.set({ fontFeatures: { OLDS: true } });
  widths(160, 26.88);
  text.set({ fontFeatures: {} });
  widths(107.52, 26.88);
  const defaults = text.group;
  text.set({ fontFeatures: { bad: true, '注音特性': true, OLDS: 1 } });
  assert.equal(text.group, defaults);

  const metrics = features => getGlyphMeasurements('ygo-jp', fonts, features);
  const old = metrics({ OLDS: true, vert: false });
  assert.equal(metrics({ vert: false, OLDS: true }), old);
  assert.equal(old.getMeasurement('α').advance, 1000);
  assert.equal(metrics().getMeasurement('α').advance, 573);
  assert.equal(metrics({ OLDS: false }).getMeasurement('Ⅲ').advance, 771);
  assert.notEqual(old.getMeasurement('Ａ').glyph, metrics().getMeasurement('Ａ').glyph);
});

test('equal-width alternates draw the selected outlines in Skia without leaking the setting', t => {
  const text = make(t, { text: 'Ａ' });
  const draw = enabled => {
    text.set({ fontFeatures: enabled ? { OLDS: true } : undefined });
    close(text.bounds.width, 80);
    const panel = new Canvas({ width: 128, height: 128, pixelRatio: 1 });
    t.after(() => panel.destroy());
    const context = panel.context;
    if (enabled) context.fontFeatureSettings = '"liga" 0';
    panel.draw(text, { x: 10, y: 12 });
    if (enabled) assert.equal(context.fontFeatureSettings, '"liga" 0');

    // 与 Skia 直接塑形的同一字形逐像素比较。全角英字切换后进宽不变。
    const reference = new skia.Canvas(128, 128).getContext('2d');
    reference.font = '400 80px ygo-jp';
    if (enabled) reference.fontFeatureSettings = '"OLDS" 1';
    reference.fillText('Ａ', 10, 12 + text.rubyList[0].rubyNode.__.__baseLine);
    const pixels = ctx => Buffer.from(ctx.getImageData(0, 0, 128, 128).data);
    const result = pixels(context);
    assert.ok(result.some(Boolean) && result.equals(pixels(reference)));
    return result;
  };
  const modern = draw(false);
  assert.ok(!draw(true).equals(modern));
  assert.ok(draw(false).equals(modern));
});

test('only the original Japanese Series 2 style enables OLDS and changing the preset clears it', async t => {
  for (const Card of [YugiohSeries2Card, YugiohCard]) {
    const old = Card === YugiohSeries2Card;
    const card = new Card({
      skia, resourcePath,
      data: { language: 'jp', renderScale: 0.15, name: 'αⅢ', cardText: 'αⅢ', monsterTypeLine: '機械族／効果' },
    });
    t.after(() => card.leafer.destroy(true));
    await card.ready;
    for (const text of [card.nameNode, card.monsterTypeLineNode, card.cardTextNode]) {
      assert.equal(text.fontFamily, 'ygo-jp');
      assert.deepEqual(text.fontFeatures, old ? { OLDS: true } : undefined);
      assert.equal(text.rtFontFeatures, undefined);
    }
    close(card.nameNode.rubyList[0].normalWidth, card.nameNode.fontSize * (old ? 2 : 1.344));
    if (!old) continue;
    assert.ok(card.battleStatsNode.children.every(text => !text.fontFeatures));
    card.setData({ textStylePreset: 'custom1' });
    await card.ready;
    assert.equal(card.nameNode.fontFeatures, undefined);
    assert.equal(card.cardTextNode.fontFeatures, undefined);
    card.setData({ textStylePreset: '', cardLayout: 'spell' });
    await card.ready;
    close(card.nameNode.rubyList[0].normalWidth, card.nameNode.fontSize * 2);
    const [right, , left] = card.spellTrapLabelNode.children;
    assert.ok(right.fontFeatures.OLDS && left.fontFeatures.OLDS);
  }
});
