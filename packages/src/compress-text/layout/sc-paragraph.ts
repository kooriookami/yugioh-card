import type { GlyphMeasurements, GlyphMetric, GlyphResolver } from '../glyph-metrics.ts';
import { fitSegmentScale, getBodyScaleX, unscaledSymbols } from './body-scale.ts';
import type { HardBreakSegment } from './types.ts';

// 简中效果栏的逻辑字框，单位 em。逗号和句号按全角框保留两侧各一半留白。
const punctuation = new Map<string, GlyphMetric>([
  ['，', { width: 0.5665, offset: -0.0915 }],
  ['。', { width: 0.602, offset: -0.0735 }],
  ['：', { width: 0.528, offset: 0.001, offsetY: -0.118 }],
  ['、', { width: 0.5, offset: 0 }],
  ['・', { width: 0.5, offset: -0.25 }],
]);

export function scGlyphs(metrics: GlyphMeasurements | null): GlyphResolver | null {
  if (!metrics) return null;
  return char => {
    if (!/^\S$/u.test(char)) return null;
    const glyph = metrics.getMeasurement(char);
    if (!glyph) return null;
    return punctuation.get(char) ?? { width: glyph.advance / metrics.units, offset: 0 };
  };
}

const words = new Intl.Segmenter('zh-CN', { granularity: 'word' });
const maxShrink = 0.075;
const terms = /此卡|该卡|回合|牌组|手牌|场上|表侧|里侧|守备力?|超量|怪兽|灵摆|魔法|陷阱|额外|墓地|连接|攻击力|情况下/gu;

// 词界只是偏好。一个术语占满行尾时，允许在词内换行来避免整段横压。
function breakCosts(text: string) {
  const cost = new Float64Array(text.length).fill(3);
  for (const word of words.segment(text)) cost[word.index] = 0;
  for (const match of text.matchAll(terms)) {
    for (let i = 1; i < match[0].length; i++) cost[match.index + i] += 3;
  }
  let quoted = false;
  for (let i = 1; i < text.length; i++) {
    const a = text[i - 1], b = text[i];
    if (a === '“' || a === '”') quoted = a === '“';
    if (quoted) cost[i]++;
    if ('。，、・”）'.includes(a) || '“（'.includes(b)) cost[i]--;
    if (b === '的') cost[i]++;
    if (a === '：' || (/[0-9０-９]/u.test(a) && '张只个次回种点体'.includes(b))) cost[i] += 3;
  }
  return cost;
}

interface Cut {
  index: number;
  count: number;
  width: number;
  fixed: number;
  spaces: number;
  spaceWidth: number;
  effect: boolean;
  cost: number;
}

// 每个断点记一份累计进宽。行尾普通空格随前文换行，只有排在行内时才占宽。
function measure(segment: HardBreakSegment, spacing: number, single?: number) {
  const items = segment.flat().map(item => item.ruby);
  const newline = items.at(-1)?.text === '\n' ? items.pop() : undefined;
  const text = items.map(item => item.text).join('');
  const costs = breakCosts(text);
  let index = 0, count = 0, width = 0, fixed = 0, spaces = 0, spaceWidth = 0, offset = 0;
  const cuts: Cut[] = [{ index, count, width, fixed, spaces, spaceWidth, effect: false, cost: 0 }];
  for (const unit of segment) {
    if (unit[0].ruby === newline) break;
    for (const { ruby } of unit) {
      const n = ruby.bodyRun?.segments.length ?? 1;
      const advance = ruby.originalWidth - n * spacing;
      count += n;
      width += advance;
      index++;
      offset += ruby.text.length;
      if (unscaledSymbols.includes(ruby.text)) fixed += advance;
      if (ruby.text === ' ' && !ruby.atomic) {
        spaces++;
        spaceWidth += advance;
      } else spaces = spaceWidth = 0;
    }
    // 清掉行尾空格后再查禁则，防止“●  ”单独落在上一行。
    const a = text[offset - spaces - 1], b = text[offset];
    if (b && (' ，。、；：）”！？．・》'.includes(b) || '（“●《'.includes(a) ||
      (/[①-⑳]/u.test(a) && /[①-⑳]/u.test(b)))) continue;
    const effect = b === '●' || (/[①-⑳]/u.test(b) && text[offset + 1] === '：');
    cuts.push({ index, count, width, fixed, spaces, spaceWidth, effect, cost: (costs[offset] ?? 0) - (effect ? 4 : 0) });
  }
  return { items, cuts, newline, single };
}

type Paragraph = ReturnType<typeof measure>;

interface Row {
  start: Cut;
  end: Cut;
  gap: number;
  cost: number;
  next?: Row;
}

// 横压只作用于可变宽的字，圈号与圆点保留原宽。字距按未缩放的局部坐标计算。
function available(start: Cut, end: Cut, box: number, scale: number) {
  const fixed = end.fixed - start.fixed;
  return (box - fixed) / scale - (end.width - start.width - end.spaceWidth - fixed);
}

function gaps(start: Cut, end: Cut) {
  return Math.max(0, end.count - start.count - end.spaces - 1);
}

// 用最紧字距估算给各段预留的最少行数。只在总行数不足时搜索可容纳的最大字宽。
function minimumRows(cuts: Cut[], box: number, scale: number, minGap: number) {
  let start = cuts[0], rows = 1;
  for (let i = 1; i < cuts.length; i++) {
    const end = cuts[i];
    if (available(start, end, box, scale) >= minGap * gaps(start, end)) continue;
    start = cuts[i - 1];
    if (available(start, end, box, scale) < minGap * gaps(start, end)) return Infinity;
    rows++;
  }
  return rows;
}

interface Layout {
  width: number;
  height: number;
  lineHeight: number;
  em: number;
  spacing: number;
  base: number;
}

// 从段末倒推。每个起点按剩余行数保留最优续排，段尾不主动拉宽。
function plan(cuts: Cut[], limit: number, layout: Layout, scale: number, tight: boolean): Row | undefined {
  const { width, em, base } = layout;
  const tail = cuts.at(-1)!;
  const best: Row[][] = cuts.map(() => []);
  for (let i = cuts.length - 2; i >= 0; i--) {
    const start = cuts[i];
    for (let j = i + 1; j < cuts.length; j++) {
      const end = cuts[j];
      const count = gaps(start, end);
      const room = available(start, end, width, scale);
      if (room < count * (base - (tight ? maxShrink : 0.047) * em)) break;
      const last = end === tail;
      const gap = room / Math.max(1, count);
      const stretch = (gap - base) / em;
      const max = end.effect ? 0.095 : 0.07;
      if (!last && !tight && stretch > max) continue;
      const adjust = last ? Math.min(0, stretch) : stretch - 0.005;
      const penalty = last ? 0 : end.cost + (tail.count - end.count < 3 ? 10 : 0);
      const cost = 5 + penalty + (adjust / 0.04) ** 2 * (last ? 0.5 : 1);
      for (let left = 1; left <= limit; left++) {
        const next = best[j][left - 1];
        if (!last && !next) continue;
        const total = cost + 0.5 * (next?.cost ?? 0);
        if (best[i][left] && best[i][left].cost <= total) continue;
        best[i][left] = {
          start, end, gap: last ? Math.min(base, gap) : Math.min(gap, base + 0.105 * em), cost: total, next,
        };
      }
    }
  }
  return best[0][limit];
}

function place(data: Paragraph, row: Row, layout: Layout, scale: number, line: number) {
  const { start, end, gap } = row;
  const y = line * layout.lineHeight;
  let x = 0;
  for (let i = start.index; i < end.index; i++) {
    const ruby = data.items[i];
    const node = ruby.rubyNode;
    if (i >= end.index - end.spaces) {
      node.visible = false;
      ruby.line = -1;
      continue;
    }
    const sx = getBodyScaleX(ruby.text, data.single, scale);
    const run = ruby.bodyRun;
    const n = run?.segments.length ?? 1;
    const w = ruby.originalWidth - n * layout.spacing + (n - 1) * gap;
    if (i > start.index) x += gap * scale;
    node.x = x;
    node.y = y;
    node.scaleX = sx;
    ruby.width = w * sx;
    ruby.line = line;
    if (run) {
      run.width = w;
      for (const [k, part] of run.segments.entries()) part.node!.x! += k * (gap - layout.spacing);
    }
    x += ruby.width;
  }
  if (!row.next && data.newline) {
    data.newline.line = line;
    data.newline.rubyNode.x = x;
    data.newline.rubyNode.y = y;
  }
  return x;
}

export function layoutScParagraphs(segments: HardBreakSegment[], singles: ReadonlyMap<number, number>, layout: Layout) {
  const capacity = Math.floor(layout.height / layout.lineHeight + 1e-8);
  if (capacity < segments.length) return;
  const paragraphs = segments.map((segment, i) => measure(segment, layout.spacing, singles.get(i)));
  const minGap = layout.base - maxShrink * layout.em;
  const rows = (p: Paragraph, scale: number) => p.single ? 1 : minimumRows(p.cuts, layout.width, scale, minGap);
  const common = fitSegmentScale(scale => paragraphs.reduce((n, p) => n + rows(p, scale), 0) <= capacity);
  if (!common) return;
  const reserved = paragraphs.map(p => rows(p, common));
  let spare = capacity - reserved.reduce((sum, n) => sum + n, 0);
  // 只收窄需要省行的段。独立段和空行各占一行，任何一段无解都交回通用排版。
  const lines: { paragraph: Paragraph; row: Row; scale: number }[] = [];
  for (const [index, p] of paragraphs.entries()) {
    const limit = Math.min(reserved[index] + spare, Math.max(1, p.cuts.length - 1));
    const scale = p.single ?? fitSegmentScale(s => rows(p, s) <= limit);
    const start = p.cuts[0], end = p.cuts.at(-1)!;
    let row: Row | undefined = p.single || available(start, end, layout.width, 1) >= layout.base * gaps(start, end)
      ? { start, end, gap: layout.base, cost: 0 }
      : (scale === 1 && plan(p.cuts, limit, layout, 1, false)) || plan(p.cuts, limit, layout, scale, true);
    if (!row) return;
    spare += reserved[index];
    while (row) {
      lines.push({ paragraph: p, row, scale });
      spare--;
      row = row.next;
    }
  }
  let width = 0;
  for (const [line, { paragraph, row, scale }] of lines.entries()) width = place(paragraph, row, layout, scale, line);
  const last = lines.at(-1)!;
  return { line: lines.length - 1, width, scale: last.paragraph.single ? 1 : last.scale };
}
