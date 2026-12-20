import type { JpReading } from './types.ts';
import type { GlyphMeasurements } from '../glyph-metrics.ts';
import { getRtStretchSpacing, minRtScaleX, rtStretchTargetWidthRatio } from './body-scale.ts';
import { jpParagraph } from './jp-paragraph.ts';
import type { JpRubyResolver } from './jp-ruby.ts';

export interface ReadingLayout {
  width: number;
  fontSize: number;
  fontSizeScale: number;
  maxLetterSpacing: number;
  region?: 'body' | 'title';
  rubyEm: number;
  edgeOverhang: number;
  parentMetrics?: GlyphMeasurements | null;
  resolveRuby?: JpRubyResolver;
}

interface Block {
  start: number;
  count: number;
  weight: number;
  value: number;
  min: number;
  max: number;
}

/**
 * 减去前面各组的占宽和最小间隔后，不相交等价于左端坐标非递减。
 * 合并逆序块求最小加权平方位移，同时约束行边和各组的最大偏移。无解时只返回冲突区间。
 */
function align(widths: number[], targets: number[], shifts: number[], weights: number[], gap: number, layout: ReadingLayout) {
  const blocks: Block[] = [];
  const positions: number[] = [];
  let advance = 0;
  for (const [i, width] of widths.entries()) {
    const value = targets[i] - width / 2 - advance;
    const shift = shifts[i];
    const min = i === 0 ? Math.max(-layout.edgeOverhang, value - shift) : value - shift;
    const max = i === widths.length - 1 ? Math.min(layout.width + layout.edgeOverhang - width - advance, value + shift) : value + shift;
    if (min > max) return { start: i, end: i };
    positions.push(advance);
    advance += width + gap;
    blocks.push({ start: i, count: 1, weight: weights[i], value, min, max });
    while (blocks.length > 1 && offset(blocks.at(-2)!) > offset(blocks.at(-1)!)) {
      const right = blocks.pop()!;
      const left = blocks.at(-1)!;
      left.min = Math.max(left.min, right.min);
      left.max = Math.min(left.max, right.max);
      if (left.min > left.max) return { start: left.start, end: i };
      left.value += (right.value - left.value) * right.weight / (left.weight + right.weight);
      left.weight += right.weight;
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

// 正文中一两个假名的短读音通常居中，给长读音让位时最多移约 2.6px（13px 字号）。
function maxShift({ rt, width }: JpReading, layout: ReadingLayout) {
  const limit = layout.fontSize / 4;
  if (layout.region !== 'body') return limit;
  if (rt.spacedLetter) return Math.min(limit, layout.rubyEm * 0.45);
  return rt.width! <= Math.min(width, 2 * layout.rubyEm) ? Math.min(limit, layout.rubyEm * 0.2) : limit;
}

// 仅在原行无解时计算。相邻长注音可能连在一起，第二组也可能决定行首需要让出的空间。
export function getJpReadingInsets(readings: JpReading[], layout: ReadingLayout, bodyWidth: number) {
  const gap = jpParagraph.rubyGap * layout.fontSizeScale;
  const inset = (right: boolean) => {
    let advance = 0;
    let missing = 0;
    for (let i = 0; i < readings.length; i++) {
      const reading = readings[right ? readings.length - 1 - i : i];
      const { center, rt } = reading;
      // 相对母字实际占宽计算，短行尚未用完的余白由调用方统一抵扣。
      const distance = right ? bodyWidth - center : center;
      missing = Math.max(missing, advance + rt.minWidth! / 2 - distance - maxShift(reading, layout) - layout.edgeOverhang);
      advance += rt.minWidth! + gap;
    }
    // 补白后本行会重新分配字距，给相邻母字的位移留一个注音间隔。
    return missing > 0 ? missing + gap : 0;
  };
  return { left: inset(false), right: inset(true) };
}

const latin = /^[A-Za-z.]+$/u;

// 连续标注的字母缩写共用一段空间。句点结尾的缩写在句点处收住，给编号留出位置。
function fitTitle(readings: JpReading[], layout: ReadingLayout, targets: number[], widths: number[], natural: number[], gap: number) {
  for (let i = 0; i < readings.length; i++) {
    const first = readings[i];
    const abbreviation = latin.test(first.ruby.text);
    let end = i;
    let measured = first.rt.width!;
    let total = natural[i];
    while (abbreviation && end + 1 < readings.length) {
      const prev = readings[end];
      const next = readings[end + 1];
      const space = next.center - next.width / 2 - (prev.center + prev.width / 2);
      if (!latin.test(next.ruby.text) || Math.abs(space - (next.ruby.gapBefore ?? 0)) > 1e-5) break;
      measured += next.rt.width!;
      end++;
      total += natural[end];
    }
    const last = readings[end];
    let left = first.center - first.width / 2;
    let right = last.center + last.width / 2;
    const baseWidth = right - left;
    const dotted = abbreviation && last.ruby.text.endsWith('.');
    if ((dotted && measured > baseWidth) || measured * minRtScaleX > baseWidth + layout.rubyEm) {
      // 比例字母保留原始边距，用首尾笔画定位。
      const font = layout.parentMetrics;
      if (font && abbreviation) {
        const a = font.getMeasurement(first.ruby.text[0]);
        const b = font.getMeasurement(last.ruby.text.at(-1)!);
        if (a && b) {
          left += a.left / font.units * layout.fontSize * first.ruby.rubyNode.scaleX!;
          right -= b.right / font.units * layout.fontSize * last.ruby.rubyNode.scaleX!;
        }
      }
      const scale = Math.min(1, (right - left - (end - i) * gap) / total);
      if (scale > 0) {
        for (let j = i; j <= end; j++) {
          widths[j] = natural[j] * scale;
          targets[j] = left + widths[j] / 2;
          left += widths[j] + gap;
        }
      }
    }
    i = end;
  }
}

// 普通借位仍放不下的读音只使用相邻读音之间的对称空白，不推走邻字。
function fitLongBodyReadings(readings: JpReading[], layout: ReadingLayout, widths: number[], gap: number) {
  for (const [i, { rt, center, width }] of readings.entries()) {
    if (rt.minWidth !== 0) continue;
    const room = (j: number) => {
      const other = readings[j];
      if (!other) return (j < 0 ? center : layout.width - center) + layout.edgeOverhang;
      const distance = Math.abs(other.center - center) - gap;
      return other.rt.minWidth === 0 ? distance / 2 : distance - widths[j] / 2;
    };
    const borrow = layout.rubyEm * (rt.stretchGaps ? 2 : 1);
    const available = Math.min(room(i - 1), room(i + 1), width / 2 + borrow);
    widths[i] = Math.min(widths[i], Math.max(width, 2 * available));
  }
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
    return rt.minWidth === 0 ? natural : Math.max(rt.minWidth!, Math.min(natural, width));
  });
  const gap = jpParagraph.rubyGap * layout.fontSizeScale;
  const targets = readings.map(item => item.center);
  const shifts = readings.map(item => maxShift(item, layout));
  // 读音越长，离开窄字母中心的代价越高。相邻读音仍受各自的偏移上限约束。
  const weights = readings.map(({ rt }) => rt.spacedLetter ? (rt.text.length / 3) ** 2 : 1);
  if (layout.region === 'title') {
    fitTitle(readings, layout, targets, ideal, readings.map(({ rt }, i) => shapes[i]?.width ?? rt.width!), gap);
  } else if (layout.region === 'body') {
    fitLongBodyReadings(readings, layout, ideal, gap);
  }
  const widths = ideal.slice();
  for (;;) {
    const result = align(widths, targets, shifts, weights, gap, layout);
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
      // 保留试排时的最小宽度。没有预留的读音最多缩到最后一个正步长，避免缩成零宽。
      const step = ideal[i] * 0.05;
      const floor = rt.minWidth ? rt.minWidth * Math.max(1, (shapes[i]?.width ?? rt.width!) / rt.width!) : step;
      if (widths[i] <= floor) continue;
      widths[i] = Math.max(floor, widths[i] - step);
      changed = true;
    }
    if (!changed) return;
  }
}
