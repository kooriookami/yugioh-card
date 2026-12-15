import type { JpReading } from './types.ts';
import { getRtStretchSpacing, rtStretchTargetWidthRatio } from './body-scale.ts';
import { jpParagraph } from './jp-paragraph.ts';
import type { JpRubyResolver } from './jp-ruby.ts';

export interface ReadingLayout {
  width: number;
  fontSize: number;
  fontSizeScale: number;
  maxLetterSpacing: number;
  resolveRuby?: JpRubyResolver;
}

interface Block {
  start: number;
  count: number;
  value: number;
  min: number;
  max: number;
}

/**
 * 减去前面各组的占宽和最小间隔后，不相交等价于左端坐标非递减。
 * 合并逆序块求最小平方位移，同时约束行边和各组的最大偏移。无解时只返回冲突区间。
 */
function align(widths: number[], readings: JpReading[], gap: number, lineWidth: number, shift: number) {
  const blocks: Block[] = [];
  const positions: number[] = [];
  let advance = 0;
  for (const [i, width] of widths.entries()) {
    const value = readings[i].center - width / 2 - advance;
    const min = i === 0 ? Math.max(0, value - shift) : value - shift;
    const max = i === widths.length - 1 ? Math.min(lineWidth - width - advance, value + shift) : value + shift;
    if (min > max) return { start: i, end: i };
    positions.push(advance);
    advance += width + gap;
    blocks.push({ start: i, count: 1, value, min, max });
    while (blocks.length > 1 && offset(blocks.at(-2)!) > offset(blocks.at(-1)!)) {
      const right = blocks.pop()!;
      const left = blocks.at(-1)!;
      left.min = Math.max(left.min, right.min);
      left.max = Math.min(left.max, right.max);
      if (left.min > left.max) return { start: left.start, end: i };
      left.value += (right.value - left.value) * right.count / (left.count + right.count);
      left.count += right.count;
    }
  }
  for (const block of blocks) {
    const x = offset(block);
    for (let i = block.start; i < block.start + block.count; i++) positions[i] += x + widths[i] / 2;
  }
  return { centers: positions };
}

const offset = (block: Block) => Math.min(block.max, Math.max(block.min, block.value));

const maxShift = (layout: ReadingLayout) => layout.fontSize / 4;

// 仅在原行无解时计算。相邻长注音可能连在一起，第二组也可能决定行首需要让出的空间。
export function getJpReadingInsets(readings: JpReading[], layout: ReadingLayout, bodyWidth: number) {
  const gap = jpParagraph.rubyGap * layout.fontSizeScale;
  const shift = maxShift(layout);
  const inset = (right: boolean) => {
    let advance = 0;
    let missing = 0;
    for (let i = 0; i < readings.length; i++) {
      const { center, rt } = readings[right ? readings.length - 1 - i : i];
      // 相对母字实际占宽计算，短行尚未用完的余白由调用方统一抵扣。
      const distance = right ? bodyWidth - center : center;
      missing = Math.max(missing, advance + rt.minWidth! / 2 - distance - shift);
      advance += rt.minWidth! + gap;
    }
    // 补白后本行会重新分配字距，给相邻母字的位移留一个注音间隔。
    return missing > 0 ? missing + gap : 0;
  };
  return { left: inset(false), right: inset(true) };
}

export function planJpReadings(readings: JpReading[], layout: ReadingLayout) {
  if (!readings.length) return [];
  const shapes = readings.map(item => layout.resolveRuby?.(item));
  const ideal = readings.map(({ rt, width }, i) => {
    const shape = shapes[i];
    if (shape) return shape.width * shape.scale;
    if (layout.resolveRuby && rt.text.length === 1) return rt.width!;
    const stretch = getRtStretchSpacing(width, rt.width!, rt.stretchGaps ?? 0, layout.maxLetterSpacing);
    const natural = stretch ? Math.min(width * rtStretchTargetWidthRatio,
      rt.width! + stretch * rt.stretchGaps! * (rt.stretchGapRatio ?? 1)) : rt.width!;
    return Math.max(rt.minWidth!, Math.min(natural, width));
  });
  const widths = ideal.slice();
  const gap = jpParagraph.rubyGap * layout.fontSizeScale;
  for (;;) {
    const result = align(widths, readings, gap, layout.width, maxShift(layout));
    if (result.centers) {
      const { centers } = result;
      return readings.map(({ rt }, i) => {
        const shape = shapes[i];
        const stretch = Math.max(0, widths[i] - rt.width!);
        const spacing = !shape && stretch && rt.stretchGaps ? stretch / rt.stretchGaps / (rt.stretchGapRatio ?? 1) : 0;
        const scale = shape ? widths[i] / shape.width : Math.min(1, widths[i] / rt.width!);
        return { rt, center: centers[i] + spacing / 2, scale, spacing, origins: shape?.origins };
      });
    }
    let changed = false;
    for (let i = result.start; i <= result.end; i++) {
      const { rt } = readings[i];
      // 保留母字试排已经预留的最小宽度，不能靠收窄注音改变段落的可行断点。
      const floor = rt.minWidth! * Math.max(1, (shapes[i]?.width ?? rt.width!) / rt.width!);
      if (widths[i] <= floor) continue;
      widths[i] = Math.max(floor, widths[i] - ideal[i] * 0.05);
      changed = true;
    }
    if (!changed) return;
  }
}
