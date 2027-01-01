import type { IText } from '@leafer-ui/interface';
import type { GlyphMeasurements } from '../glyph-metrics.ts';
import type { BreakUnit, HardBreakSegment, RubyLayout } from './types.ts';
import { baseline } from './baseline.ts';

/** 单独成项的普通词空可随上一行收尾，不能拆开不换行空格或带注音的分组。 */
export const isWordSpace = (items: BreakUnit) => items.length === 1 && items[0].ruby.text === ' ' && !items[0].ruby.atomic;

/** 浏览器和 Skia 对小数 px 字号的取整不同。用整数 px 测量，再按实际字号还原进宽。 */
export function englishWidth(node: IText) {
  const size = node.fontSize!;
  const measureSize = Math.round(size);
  if (!measureSize || measureSize === size) return node.getBounds('content', 'inner').width;
  try {
    node.fontSize = measureSize;
    return node.getBounds('content', 'inner').width * size / measureSize;
  } finally {
    node.fontSize = size;
  }
}

/** 从段尾合并断行单元，保留空格节点供两端对齐分摊余量。 */
function prepareWords(segment: HardBreakSegment, em: number, width: number) {
  for (let i = segment.length - 2; i > 0; i--) {
    const gap = segment[i];
    if (!isWordSpace(gap)) continue;
    const before = segment[i - 1];
    const after = segment[i + 1];
    const left = before.at(-1)!.ruby;
    const right = after[0].ruby;
    if (left.atomic || right.atomic || /^\s/u.test(right.text)) continue;
    const space = gap[0].ruby;
    if (/[.,:;]$/u.test(left.text)) {
      space.normalWidth += 0.035 * em;
      space.width = space.originalWidth = space.normalWidth;
      continue;
    }
    // 独立的 1 跟随后词。整组比栏宽还大时保留原断点。
    if (left.text !== '1' || before.length !== 1 || after.length !== 1 || !/^["“A-Za-z]/u.test(right.text)) continue;
    if (i > 1 && !isWordSpace(segment[i - 2]) && segment[i - 2][0].ruby.text !== '●') continue;
    if (left.width + space.width + right.width <= width) {
      segment.splice(i - 1, 3, [...before, ...gap, ...after]);
    }
  }
}

/** 只在词空处两端对齐，连字符、斜杠和项目符号不分摊余量。 */
export function justifyEnglishLine(line: RubyLayout[], remaining: number, last: boolean) {
  const start = line[0].text === '●' && line[1]?.text === ' ' ? 2 : 0;
  let spaces = 0;
  let spaceWidth = 0;
  for (let i = start; i < line.length; i++) {
    const ruby = line[i];
    if (ruby.text !== ' ' || ruby.atomic) continue;
    spaces++;
    spaceWidth += ruby.width;
  }
  if (!spaces) return;
  // 段尾最多把试排词空的总宽放宽 20%，不把短句拉满。
  const step = (last ? Math.min(remaining, spaceWidth * 0.2) : remaining) / spaces;
  let offset = 0;
  for (let i = start; i < line.length; i++) {
    const ruby = line[i];
    ruby.rubyNode.x! += offset;
    if (ruby.text === ' ' && !ruby.atomic) offset += step;
  }
}

export function englishParagraph(
  segments: HardBreakSegment[], selected: number[], material: boolean, em: number, width: number,
) {
  // 只把有显式换行的素材首段单独压入一行，手动指定段保留原编号。
  let singleLines = selected;
  if (material && segments.length > 1 && selected[0] !== 1) {
    const first = segments[0].find(items => !isWordSpace(items))?.[0].ruby.text;
    if (first && first !== '\n' && first !== '●') singleLines = [1, ...selected];
  }
  const bullets: { ruby: RubyLayout; advance: number }[] = [];
  for (const segment of segments) {
    prepareWords(segment, em, width);
    const ruby = segment[0]?.[0].ruby;
    if (ruby?.text !== '●' || ruby.atomic || ruby.bodyRun) continue;
    // 实卡两档的首词均从常规字号的 1 em 处开始。输入已带空格时保留用户写的间隔。
    const space = segment[1] && isWordSpace(segment[1]);
    bullets.push({ ruby, advance: space ? ruby.normalWidth : em });
  }
  return {
    singleLines,
    measureBullets() {
      for (const { ruby, advance } of bullets) {
        ruby.width = ruby.originalWidth = advance;
        (ruby.rubyNode as IText).fontSize = em;
      }
    },
    positionBullets(size: number, pitch: number, metrics: () => GlyphMeasurements | null) {
      if (!bullets.length) return;
      const font = metrics();
      const left = font ? (font.getMeasurement('●')?.left ?? 0) * em / font.units : 0;
      const dy = baseline(size, pitch) - baseline(em, pitch);
      for (const { ruby: { rubyNode } } of bullets) {
        rubyNode.x! -= left * rubyNode.scaleX!;
        rubyNode.y! += dy;
      }
    },
  };
}
