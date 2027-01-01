import { pt } from '../card/style-types.ts';
import { createGlyphGroup } from '../compress-text/body-run.ts';
import type { CompressText } from '../compress-text/index.ts';
import { getGlyphMeasurements, type GlyphMeasurements } from '../compress-text/glyph-metrics.ts';
import { getTextLayoutContext } from '../compress-text/layout-context.ts';
import { jpKanaOrigins } from '../compress-text/layout/jp-ruby.ts';

// 单位为横向字身的 2%。同一个「ンク」在「シンクロ」「リンク」中不同，只匹配完整术语。
const termGaps = new Map<string, number[]>([
  ['アンデット族', [-3, 0, 0, -7, 0]],
  ['エクシーズ', [-1, -3, 0, -1]],
  ['サイキック族', [0, -2, 0, -5, 0]],
  ['シンクロ', [0, -1, -3]],
  ['スピリット', [-1, 1, -1, -2]],
  ['チューナー', [-6, -6, -1, -2]],
  ['トゥーン', [-4, 0, 0]],
  ['ドラゴン族', [-2, -2, 0, 0]],
  ['ペンデュラム', [0, -1, -2, -4, -4]],
  ['特殊召喚', [4, 0, -1]],
]);

function readingOrigins(metrics: GlyphMeasurements, text: string, em: number) {
  const origins = jpKanaOrigins(metrics, text, em, 0.055);
  if (!origins) return;
  const first = metrics.getMeasurement(text[0]);
  const last = metrics.getMeasurement(text.at(-1)!);
  if (first?.advance !== metrics.units || last?.advance !== metrics.units) return;
  // 让读音首末两侧墨迹的中点对准母字字身中心。
  const start = first.left * em / metrics.units;
  const end = origins.at(-1)! + em - last.right * em / metrics.units;
  return { origins: origins.map(x => x - (start + end) / 2), half: (end - start) / 2 };
}

/** 只调整排成单行的全角日文。混排、长注音和缺字体时保留通用布局。 */
export function positionMonsterTypeLine(line: CompressText) {
  const { flatItemList: items, fontSize, group, rubyList } = line;
  const start = rubyList[0]?.punctuationSpacing?.start;
  const end = rubyList.at(-1)?.punctuationSpacing?.end;
  if (!group || start === undefined || end === undefined || line.currentLine || line.lastSegmentScaleX !== 1) return;
  const body = rubyList.map(ruby => ruby.text).join('');
  if (!/^【[\p{Script=Han}ぁ-ゖァ-ヺー／]+】$/u.test(body)) return;

  const gaps = Array<number>(body.length).fill(0);
  for (const term of body.matchAll(/[^【／】]+/gu)) {
    termGaps.get(term[0])?.forEach((gap, i) => { gaps[term.index + i] = gap; });
  }

  const em = pt(5.5);
  const stroke = Math.max(0, line.strokeWidth) / 2;
  // 保留左括号约 0.59px 的墨迹边距，容器坐标仍为整数。
  const left = 0.59 - start * em + stroke;
  const positions = [left];
  for (const gap of gaps) positions.push(positions.at(-1)! + em * (1 + 0.02 * gap));
  const width = positions.at(-1)! - end * em + stroke;
  if (width > line.width) return;

  // 先校验整行，再写回节点。包括「雷（いかずち）」在内的常规读音最多四个假名。
  const metrics = getGlyphMeasurements(line.rtFontFamily, getTextLayoutContext()?.loadedFonts, line.rtFontFeatures);
  const placements = [];
  let index = 0;
  let lastEnd = 0;
  for (const { ruby, rt } of items) {
    if (Math.abs(ruby.originalWidth - ruby.text.length * fontSize) > 0.1) return;
    const x = positions[index];
    const next = index + ruby.text.length;
    let reading;
    if (rt.text) {
      if (!metrics || ruby.text.length !== 1 || rt.text.length > 4) return;
      reading = readingOrigins(metrics, rt.text, line.rtFontSize);
      const center = x + em / 2;
      if (!reading || center - reading.half < lastEnd) return;
      lastEnd = center + reading.half;
    }
    placements.push({ ruby, rt, x, index, next, reading });
    index = next;
  }

  for (const { ruby, rt, x, index, next, reading } of placements) {
    // 禁则可能将「チュー」之类的多个字合为一个 Text，仍要保留内部字隙。
    if (gaps.slice(index, next - 1).some(Boolean)) {
      const offsets = positions.slice(index, next).map(origin => (origin - x) * fontSize / em);
      ruby.rubyNode.destroy();
      ruby.rubyNode = createGlyphGroup(line.getRubyTextStyle(ruby), offsets);
      group.add(ruby.rubyNode);
    }
    ruby.rubyNode.set({ x, scaleX: em / fontSize });
    ruby.width = positions[next - 1] + em - x;
    if (reading && rt.rtNode) {
      rt.rtNode.destroy();
      rt.rtNode = createGlyphGroup(line.getRtTextStyle(rt), reading.origins);
      rt.rtNode.set({ x: x + em / 2, y: line.rtOffsetY });
      group.add(rt.rtNode);
    }
  }
  line.currentX = positions.at(-1)! - left;
  line.bounds.width = width;
}
