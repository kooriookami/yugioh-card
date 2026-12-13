import type { Annotation } from './types.ts';
import { getRtStretchSpacing, rtStretchTargetWidthRatio } from './body-scale.ts';
import { jpParagraph } from './jp-paragraph.ts';

export interface JpReading {
  rt: Annotation;
  center: number;
  width: number;
}

interface Block {
  start: number;
  count: number;
  value: number;
}

/**
 * 保留注音在正文上的居中偏好。减去前面各组的占宽和最小间隔后，
 * 不相交等价于左端坐标非递减。合并逆序块得到总位移平方最小的位置。
 */
function align(widths: number[], readings: JpReading[], gap: number, lineWidth: number) {
  const blocks: Block[] = [];
  const positions: number[] = [];
  let advance = 0;
  for (const [i, width] of widths.entries()) {
    const value = readings[i].center - width / 2 - advance;
    positions.push(advance);
    advance += width + gap;
    blocks.push({ start: i, count: 1, value });
    while (blocks.length > 1 && blocks.at(-2)!.value > blocks.at(-1)!.value) {
      const right = blocks.pop()!;
      const left = blocks.at(-1)!;
      left.value += (right.value - left.value) * right.count / (left.count + right.count);
      left.count += right.count;
    }
  }
  const spare = lineWidth - advance + gap;
  if (spare < 0) return;
  for (const block of blocks) {
    const offset = Math.min(spare, Math.max(0, block.value));
    for (let i = block.start; i < block.start + block.count; i++) positions[i] += offset + widths[i] / 2;
  }
  return positions;
}

export function planJpReadings(
  readings: JpReading[], lineWidth: number, em: number, fontSizeScale: number, maxLetterSpacing: number,
) {
  if (!readings.length) return [];
  const ideal = readings.map(({ rt, width }) => {
    const stretch = getRtStretchSpacing(width, rt.width!, rt.stretchGaps ?? 0, maxLetterSpacing);
    const natural = stretch ? Math.min(width * rtStretchTargetWidthRatio,
      rt.width! + stretch * rt.stretchGaps! * (rt.stretchGapRatio ?? 1)) : rt.width!;
    return Math.max(rt.minWidth!, Math.min(natural, width));
  });
  for (const fraction of [1, 0.75, 0.5, 0.25, 0]) {
    const widths = readings.map(({ rt }, i) => rt.minWidth! + fraction * (ideal[i] - rt.minWidth!));
    const centers = align(widths, readings, jpParagraph.rubyGap * fontSizeScale, lineWidth);
    if (!centers || centers.some((x, i) => Math.abs(x - readings[i].center) > em / 4)) continue;
    return readings.map(({ rt }, i) => {
      const stretch = Math.max(0, widths[i] - rt.width!);
      const spacing = stretch && rt.stretchGaps ? stretch / rt.stretchGaps / (rt.stretchGapRatio ?? 1) : 0;
      return { rt, center: centers[i] + spacing / 2, scale: Math.min(1, widths[i] / rt.width!), spacing };
    });
  }
}
