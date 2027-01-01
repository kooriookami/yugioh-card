import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { useCanvas } from '#leafer';
import skia from 'skia-canvas';
import { textSnapshot } from '../../../../tools/perf/layout-cases.js';
import { textCases } from '../../../../tools/perf/breaking-cases.js';
import { getNodeFontResource } from '../../utils/font-loader.ts';
import { CompressText } from '../compress-text.ts';
import { layoutAnnotationLines } from '../layout/annotation-overhang.ts';

useCanvas('skia', skia);
getNodeFontResource(path.resolve('src/assets/yugioh-card/yugioh/font'), skia);

test('width trial can fit a previously overflowing prefix after adding a neighbor', () => {
  // のX 原占 40，加入右侧 8 像素的邻字后，两侧各省 8 像素，只占 32。
  const segment = [
    [{ ruby: { text: 'の', originalWidth: 10 }, rt: { text: '' } }],
    [{ ruby: { text: 'X', originalWidth: 10 }, rt: { text: 'エクシーズ', width: 50, minWidth: 30 } }],
    [{ ruby: { text: 'モ', originalWidth: 8 }, rt: { text: '' } }],
    [{ ruby: { text: '日', originalWidth: 12 }, rt: { text: '' } }],
  ];
  const lines = [];
  const count = layoutAnnotationLines(
    { hardBreakSegments: [segment], width: 35, segmentScaleX: new Map() }, 1,
    { fontSize: 38, maxOverhang: 13, maxLetterSpacing: 0, strokeOutset: 0 }, undefined,
    (_segment, start, end) => { lines.push([start, end]); },
  );
  assert.equal(count, 2);
  assert.deepEqual(lines, [[0, 3], [3, 4]]);
});

test('numeric trial height exactly matches committed layout without changing scene state', () => {
  for (const data of textCases) {
    const text = new CompressText({ fontFamily: 'ygo-jp', fontSize: 38, width: 1175, sideBearingMode: 'optical', ...data });
    try {
      for (const scaleX of [1, 0.75, 0.333333333333, 0.01, Number.EPSILON]) {
        const before = textSnapshot(text);
        const height = text.measureLayoutHeight(scaleX);
        assert.deepEqual(textSnapshot(text), before, 'trial cannot modify the scene or layout');
        text.lastSegmentScaleX = scaleX;
        text.relayoutBody();
        assert.equal(height, text.getLayoutHeight(), JSON.stringify(data));
      }
    } finally { text.destroy(); }
  }
});

test('custom layout callbacks remain involved in every compression trial', () => {
  class CustomText extends CompressText {
    layoutCount = 0;
    relayoutBody() {
      this.layoutCount = (this.layoutCount || 0) + 1;
      return super.relayoutBody();
    }
  }
  const text = new CustomText({ text: '日'.repeat(100), fontFamily: 'ygo-jp', fontSize: 38, width: 200 });
  try {
    text.layoutCount = 0;
    text.set({ height: 100 });
    assert.ok(text.layoutCount > 3);
    assert.ok(text.lastSegmentScaleX > 0 && text.lastSegmentScaleX < 1);
    assert.ok(text.bounds.height <= 100);
  } finally { text.destroy(); }
});
