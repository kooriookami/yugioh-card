import type { JpReading } from './types.ts';
import type { GlyphMeasurements } from '../glyph-metrics.ts';
import { getRtStretchSpacing, rtStretchTargetWidthRatio } from './body-scale.ts';
import { jpParagraph } from './jp-paragraph.ts';
import { fitJpRubyWidth, jpRubyAllowance, type JpRubyResolver } from './jp-ruby.ts';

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
    if (min > max + 1e-7) return { start: i, end: i };
    positions.push(advance);
    advance += width + gap;
    blocks.push({ start: i, count: 1, weight: weights[i], value, min, max });
    while (blocks.length > 1 && offset(blocks.at(-2)!) > offset(blocks.at(-1)!)) {
      const right = blocks.pop()!;
      const left = blocks.at(-1)!;
      left.min = Math.max(left.min, right.min);
      left.max = Math.min(left.max, right.max);
      if (left.min > left.max + 1e-7) return { start: left.start, end: i };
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

// 从最靠左的合法中心顺推即可判断冲突区能否容纳当前宽度。最终中心仍由 align 做加权避让。
function fitsRange(start: number, end: number, widths: number[], targets: number[], shifts: number[], gap: number, layout: ReadingLayout) {
  let x = start === 0 ? -layout.edgeOverhang : -Infinity;
  for (let i = start; i <= end; i++) {
    const half = widths[i] / 2;
    const center = Math.max(targets[i] - shifts[i], x + half);
    if (center > targets[i] + shifts[i]) return false;
    x = center + half + gap;
  }
  return end < widths.length - 1 || x - gap <= layout.width + layout.edgeOverhang;
}

// 正文短读音尽量居中，长读音可以借用更多空隙。移动上限相对于各自的目标中心。
function maxShift({ rt, width }: JpReading, layout: ReadingLayout, shaped: boolean) {
  const limit = layout.fontSize / 4;
  if (layout.region !== 'body') return limit;
  if (shaped) return Math.min(limit, layout.rubyEm * (rt.text.length <= 2 ? 0.2 : 0.45));
  if (rt.spacedLetter) return Math.min(limit, layout.rubyEm * 0.45);
  return rt.width! <= Math.min(width, 2 * layout.rubyEm) ? Math.min(limit, layout.rubyEm * 0.2) : limit;
}

const latin = /^[A-Za-z.]+$/u;

// 单汉字的分类留白可能不对称。用原生字身中心作为正文避让的起点。
function hanCenter({ ruby, width, center }: JpReading, layout: ReadingLayout) {
  const metrics = layout.parentMetrics;
  const part = ruby.bodyRun?.segments[0];
  if (!metrics || !part?.metric || !ruby.originalWidth || !/^\p{Script=Han}$/u.test(ruby.text)) return;
  const glyph = metrics.getMeasurement(ruby.text);
  if (!glyph) return;
  const native = (part.metric.offset + glyph.advance / (2 * metrics.units)) * layout.fontSize;
  return center + (native / ruby.originalWidth - 0.5) * width;
}

// 卡名在避让后微调，最多用掉两组间剩余空隙的一半。
function centerTitle(reading: JpReading, i: number, centers: number[], widths: number[], gap: number, layout: ReadingLayout) {
  const x = centers[i];
  const target = hanCenter(reading, layout);
  if (target === undefined) return x;
  const half = widths[i] / 2;
  const room = (j: number) => Math.max(0, Math.abs(centers[j] - x) - widths[j] / 2 - half - gap) / 2;
  const left = i > 0 ? room(i - 1) : x - half + layout.edgeOverhang;
  const right = i + 1 < widths.length ? room(i + 1) : layout.width + layout.edgeOverhang - x - half;
  const limit = 0.2 * layout.rubyEm;
  return Math.max(x - limit, x - left, Math.min(target, x + limit, x + right));
}

// 卡名缩写和带句点的正文缩写可分段标注。只合并连续母字的读音范围，不跨越空格和编号。
function shapeReadings(readings: JpReading[], layout: ReadingLayout) {
  const groups: { start: number; end: number; dotted: boolean }[] = [];
  const shapes = [];
  for (let start = 0; start < readings.length; start++) {
    let end = start;
    const abbreviation = latin.test(readings[start].ruby.text);
    if (abbreviation) {
      while (readings[end + 1]?.adjacent && latin.test(readings[end + 1].ruby.text)) end++;
    }
    // 卡名中的分段缩写含独立字母（如 C / i / No.）。连续的完整词（如 P.U.N.K. / JAM）各自展开。
    const split = end > start && (layout.region !== 'title' ||
      readings.slice(start, end + 1).some(item => /^[A-Za-z]\.?$/u.test(item.ruby.text)));
    // 独立缩写（如 R.B.）按母字组展开。紧接编号时，读音收在句点内。
    const dotted = abbreviation && readings[end].ruby.text.endsWith('.') &&
      (!layout.resolveRuby || split || /^[0-9０-９]/u.test(readings[end].following ?? ''));
    const grouped = dotted || (layout.region === 'title' && split);
    if (grouped) groups.push({ start, end, dotted });
    for (let i = start; i <= end; i++) shapes.push(layout.resolveRuby?.(readings[i], grouped));
    start = end;
  }
  return { groups, shapes };
}

export function planJpReadings(readings: JpReading[], layout: ReadingLayout) {
  if (!readings.length) return [];
  const gap = jpParagraph.rubyGap * layout.fontSizeScale;
  const { groups, shapes } = shapeReadings(readings, layout);
  const natural = readings.map(({ rt, width }, i) => {
    const shape = shapes[i];
    if (shape) return shape.width;
    if (layout.resolveRuby && rt.text.length === 1) return rt.width!;
    const stretch = getRtStretchSpacing(width, rt.width!, rt.stretchGaps ?? 0, layout.maxLetterSpacing);
    return stretch ? Math.min(width * rtStretchTargetWidthRatio,
      rt.width! + stretch * rt.stretchGaps! * (rt.stretchGapRatio ?? 1)) : rt.width!;
  });
  const widths = readings.map(({ rt, width, center }, i) => {
    let allowance = jpRubyAllowance(layout.region ?? 'body', !!rt.stretchGaps, layout.rubyEm, layout.fontSize);
    if (layout.region === 'title' && (readings[i].adjacent || readings[i + 1]?.adjacent)) allowance = 0;
    const body = layout.region === 'body' && !!shapes[i];
    if (layout.region === 'body' && !rt.spacedLetter && natural[i] > width) {
      // 先为邻组保留母字范围。至少让半个注音字身参与共同避让，避免正文横压时提前挤窄假名。
      const prev = readings[i - 1];
      const next = readings[i + 1];
      const left = prev ? prev.center + Math.min(prev.width, natural[i - 1]) / 2 + gap : -layout.edgeOverhang;
      const right = next ? next.center - Math.min(next.width, natural[i + 1]) / 2 - gap : layout.width + layout.edgeOverhang;
      const room = 2 * Math.min(center - left, right - center) - width;
      allowance = Math.min(allowance, Math.max(body ? layout.rubyEm / 2 : 0, room));
    }
    const initial = layout.region === 'title' && !rt.stretchGaps ? allowance : shapes[i]?.initialAllowance ?? layout.rubyEm;
    return fitJpRubyWidth(natural[i], width, allowance, initial, body);
  });
  const targets = readings.map(item => layout.region === 'body' ? hanCenter(item, layout) ?? item.center : item.center);
  const shifts = readings.map((item, i) => maxShift(item, layout, !!shapes[i]));
  // 读音越长，离开窄字母中心的代价越高。相邻读音仍受各自的偏移上限约束。
  const weights = readings.map(({ rt }) => rt.spacedLetter ? (rt.text.length / 3) ** 2 : 1);
  for (const { start, end, dotted } of groups) {
    const first = readings[start];
    const last = readings[end];
    let left = first.center - first.width / 2;
    let right = last.center + last.width / 2;
    // 句点后面紧接编号时，只用缩写首尾笔画之间的范围。整段选行尚未写入节点倍率。
    if (dotted && layout.parentMetrics) {
      const { getMeasurement, units } = layout.parentMetrics;
      const a = getMeasurement(first.ruby.text[0]);
      const b = getMeasurement(last.ruby.text.at(-1)!);
      if (a && b && first.ruby.originalWidth && last.ruby.originalWidth) {
        left += a.left / units * layout.fontSize * first.width / first.ruby.originalWidth;
        right -= b.right / units * layout.fontSize * last.width / last.ruby.originalWidth;
      }
    }
    const gaps = (end - start) * gap;
    const available = right - left - gaps;
    let total = 0;
    for (let i = start; i <= end; i++) total += natural[i];
    if (total <= available || available <= 0) continue;
    const allowance = dotted || first.adjacent || readings[end + 1]?.adjacent ? 0 : 2 * layout.rubyEm;
    const fitted = fitJpRubyWidth(total, available, allowance, layout.rubyEm);
    let x = (left + right - fitted - gaps) / 2;
    for (let i = start; i <= end; i++) {
      widths[i] = natural[i] * fitted / total;
      targets[i] = x + widths[i] / 2;
      x += widths[i] + gap;
    }
  }
  for (;;) {
    const result = align(widths, targets, shifts, weights, gap, layout);
    if (result.centers) {
      const { centers } = result;
      return readings.map(({ rt }, i) => {
        const shape = shapes[i];
        const stretch = Math.max(0, widths[i] - rt.width!);
        const spacing = !shape && stretch && rt.stretchGaps ? stretch / rt.stretchGaps / (rt.stretchGapRatio ?? 1) : 0;
        const scale = Math.min(1, widths[i] / (shape?.width ?? rt.width!));
        const center = layout.region === 'title' ? centerTitle(readings[i], i, centers, widths, gap, layout) : centers[i];
        return { rt, center: center + spacing / 2, scale, spacing, origins: shape?.origins };
      });
    }
    const { start, end } = result;
    // 先收回超出母字的部分。仍放不下时仅继续横压冲突区的读音，不重排母字。
    const before = widths.slice(start, end + 1);
    const reduce = (ratio: number, keepBase: boolean) => {
      for (let i = start; i <= end; i++) {
        const width = before[i - start];
        const room = keepBase ? Math.max(0, width - readings[i].width) : width;
        widths[i] = width - ratio * room;
      }
    };
    const fits = () => fitsRange(start, end, widths, targets, shifts, gap, layout);
    reduce(1, true);
    const keepBase = fits();
    if (!keepBase) {
      reduce(1, false);
      if (!fits()) return;
    }
    let low = 0;
    let high = 1;
    for (let k = 0; k < 16; k++) {
      const mid = (low + high) / 2;
      reduce(mid, keepBase);
      if (fits()) high = mid;
      else low = mid;
    }
    if (!keepBase && high === 1) return;
    reduce(high, keepBase);
  }
}
