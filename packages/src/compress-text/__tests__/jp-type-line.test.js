import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { useCanvas } from '#leafer';
import skia from 'skia-canvas';
import { YugiohCard } from '../../../index.ts';
import { getNodeFontResource } from '../../utils/font-loader.ts';
import { getGlyphMeasurements } from '../glyph-metrics.ts';
import { withTextLayoutContext } from '../layout-context.ts';

useCanvas('skia', skia);
const resourcePath = path.resolve('src/assets/yugioh-card');
const { fonts } = getNodeFontResource(`${resourcePath}/yugioh/font`, skia);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual} != ${expected}`);
const makeCard = async (t, monsterTypeLine) => {
  const card = new YugiohCard({ resourcePath, skia, data: { language: 'jp', renderScale: 0.12, monsterTypeLine } });
  t.after(() => card.leafer.destroy(true));
  await card.ready;
  return card;
};

test('Japanese type terms retain their internal spacing across break units and font reloads', async t => {
  const card = await makeCard(t, 'サイキック[族(ぞく)]／シンクロ／チューナー／[効(こう)][果(か)]');
  const line = card.monsterTypeLineNode;
  const check = () => {
    close(line.fontSize, 275 / 6);
    close(line.getLineHeight(), 325 / 6);
    assert.ok(line.rubyList.every(ruby => ruby.rubyNode.scaleX === 1));
    close(line.x + line.rubyList[0].rubyNode.x, 78.315);
    close(line.x + line.rubyList.at(-1).rubyNode.x, 1016.982);
    close(line.bounds.width, 918.22);
    const cluster = line.rubyList.find(ruby => ruby.text === 'チュー').rubyNode;
    close(cluster.children[1].x * cluster.scaleX, 40 + 1 / 3);
    close(cluster.children[2].x * cluster.scaleX, 80 + 2 / 3);
    return cluster;
  };
  const cluster = check();
  card.setData({ level: 4 });
  await card.ready;
  assert.equal(check(), cluster);
  card.setData({ cardLayout: 'pendulum' });
  await card.ready;
  close(line.y, 1528.75);
  assert.equal(check(), cluster);
  line.set({ color: 'red', rtColor: 'blue' });
  assert.ok(cluster.children.every(glyph => glyph.fill === 'red'));
  assert.ok(line.flatItemList.find(item => item.rt.text).rt.rtNode.children.every(glyph => glyph.fill === 'blue'));

  const reload = (fontVersion, loadedFonts) => withTextLayoutContext({ fontVersion, loadedFonts }, () => card.drawMonsterTypeLine());
  reload(100, new Map());
  assert.equal(line.rubyList[0].rubyNode.x, 0);
  reload(101, fonts);
  check();
});

test('Japanese type readings center the full ink span and leave custom content native', async t => {
  const monsterTypeLine = '[雷(いかずち)][族(ぞく)]／[特(とく)][殊(しゅ)][召(しょう)][喚(かん)]／効果';
  const card = await makeCard(t, monsterTypeLine);
  const line = card.monsterTypeLineNode;
  const { units, getMeasurement } = getGlyphMeasurements(line.rtFontFamily, fonts);
  let end = 0;
  for (const { ruby, rt } of line.flatItemList) {
    if (!rt.text) continue;
    const { children, x, y } = rt.rtNode;
    assert.equal(children.map(node => node.text).join(''), rt.text);
    close(y, -6.5);
    close(line.y + y + children[0].lineHeight / 2 + children[0].fontSize * 0.35, 1537.375);
    const first = children[0], last = children.at(-1);
    const left = x + first.x + getMeasurement(first.text).left * 15 / units;
    assert.ok(left > end);
    end = x + last.x + 15 - getMeasurement(last.text).right * 15 / units;
    close((left + end) / 2, ruby.rubyNode.x + 275 / 12);
  }
  for (const data of [
    { monsterTypeLine: 'ABC／シンクロ' },
    { monsterTypeLine: '[雷(いかずち)][族(いかずち)]' },
    { monsterTypeLine, textStylePreset: 'custom1' },
    { textStylePreset: '', language: 'sc' },
  ]) {
    card.setData(data);
    await card.ready;
    const first = line.rubyList[0];
    close(first.rubyNode.x, -(first.punctuationSpacing?.start ?? 0) * line.fontSize);
    close(line.currentX, line.rubyList.reduce((width, ruby) => width + ruby.originalWidth, 0));
    assert.ok(line.flatItemList.every(({ rt }) => !rt.text || rt.rtNode.tag === 'Text'));
  }
  card.setData({ language: 'jp', monsterTypeLine: 'シンクロ系／リンク' });
  await card.ready;
  // Neither a substring nor a shared pair like ンク is a whole term.
  close(line.currentX, 11 * 275 / 6);
});
