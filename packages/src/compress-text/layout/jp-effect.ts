import type { GlyphResolver } from '../glyph-metrics.ts';
import type { HardBreakSegment, JpReading, TextItem } from './types.ts';
import { distributeJpGaps, jpParagraph, planJpParagraph, tightJpParagraphs, type JpGlyph, type JpParagraphOptions } from './jp-paragraph.ts';
import { planJpReadings, type ReadingLayout } from './jp-readings.ts';
import { jpUnitsPerEm } from '../jp-units.ts';

interface Layout extends ReadingLayout {
  height: number;
  lineHeight: number;
}

interface ParagraphLayout extends Layout {
  box: number;
  expand: number;
}

interface Span {
  item: TextItem;
  start: number;
  end: number;
}

interface Placement {
  x: number;
  width: number;
  scale: number;
  gap: number;
}

interface Row {
  spans: Span[];
  positions: Placement[];
  readings: NonNullable<ReturnType<typeof planJpReadings>>;
  trimStart: number;
  trimEnd: number;
  width: number;
  newline?: TextItem;
}

const fixed = /^[①-⑳●]$/u;
// 原生片段按实测总宽排。组合记号（含异体选择符）、控制符及特殊空白保留通用排版。
const nativeRun = /^(?:[ 　]+|[^\s\p{M}\p{Cc}\p{Cf}]+)$/u;
const singleGlyph = /^\S$/u;

// 每个现有断行单元只提供一个合法断点。单元内单独绘制的字形仍可分配字距。
function measureSegment(
  segment: HardBreakSegment, metrics: GlyphResolver, fontSize: number, shrink: number, maxShrink: number, material: boolean,
) {
  const glyphs: JpGlyph[] = [];
  const spans: Span[] = [];
  const cuts = [0];
  let newline: TextItem | undefined;
  for (const unit of segment) {
    for (const item of unit) {
      const { ruby, rt } = item;
      if (ruby.text === '\n') {
        newline = item;
        continue;
      }
      const start = glyphs.length;
      const parts = ruby.bodyRun?.segments;
      const count = parts?.length ?? 1;
      const space = ruby.text === ' ' && !ruby.atomic;
      for (let i = 0; i < count; i++) {
        const part = parts?.[i];
        const char = part?.text ?? ruby.text;
        if (!part?.metric && !nativeRun.test(char)) return;
        const pinned = fixed.test(char);
        const width = (part?.metric?.width ?? (part?.nativeWidth ?? ruby.originalWidth) / fontSize) * jpUnitsPerEm;
        if (!(width > 0) || !Number.isFinite(width)) return;
        const pair = (i ? part?.gap : ruby.pairGapEm) ?? 0;
        // 连续数字等原生字组内部不拆分，两侧缺少单字轮廓时也不借位收紧。
        const prev = glyphs.at(-1);
        const single = singleGlyph.test(char);
        const edges = single ? metrics.lineEdges?.(char, width / jpUnitsPerEm, part?.metric?.offset ?? 0) : undefined;
        const spacing = prev && single && singleGlyph.test(prev.char) ? metrics.pairMetrics!(prev.char, char) : undefined;
        const startTrim = edges?.start ?? (i === 0 ? Math.max(0, ruby.punctuationSpacing?.start ?? 0) : 0);
        const endTrim = edges?.end ?? (i === count - 1 ? Math.max(0, ruby.punctuationSpacing?.end ?? 0) : 0);
        glyphs.push({
          char, width, pair: pair * jpUnitsPerEm, fixed: pinned,
          room: pinned && prev?.fixed ? 0 : Math.max(0, Math.min(maxShrink, (spacing?.clearance ?? 0) - jpParagraph.clearance)),
          longMark: spacing?.longMark ?? 0,
          trimStart: space ? width : startTrim * jpUnitsPerEm,
          trimEnd: space ? width : endTrim * jpUnitsPerEm,
        });
      }
      if (rt.text && !rt.width) return;
      spans.push({ item, start, end: glyphs.length });
    }
    if (glyphs.length > cuts.at(-1)!) cuts.push(glyphs.length);
  }
  // 只有显式分开的纯素材首段保留原间距。编号、列表或完整句子表明首段可能已混入效果。
  const separateMaterial = material && !/[①-⑳][：:]|[●。]/u.test(glyphs.map(g => g.char).join(''));
  if (separateMaterial) for (const g of glyphs) g.longMark = 0;
  // 先保护相邻笔画，再分别限制常规行与紧排行。读音在母字定位后适配。
  const normal = maxShrink === shrink ? glyphs : glyphs.map(g => g.room > shrink ? { ...g, room: shrink } : g);
  return { glyphs: normal, tightGlyphs: glyphs, spans, cuts, newline, separateMaterial };
}

function planRow(
  glyphs: JpGlyph[], spans: Span[], positions: Placement[], scale: number, adjustment: number,
  layout: Layout, material: boolean,
): Row | undefined {
  const start = spans[0].start;
  const end = spans.at(-1)!.end;
  const px = layout.fontSize / jpUnitsPerEm;
  const trimStart = glyphs[start].trimStart * px * (glyphs[start].fixed ? 1 : scale);
  const trimEnd = glyphs[end - 1].trimEnd * px * (glyphs[end - 1].fixed ? 1 : scale);
  const gaps = distributeJpGaps(glyphs, start, end, adjustment, scale);
  let x = -trimStart;
  for (let i = start; i < end; i++) {
    const g = glyphs[i];
    const sx = g.fixed ? 1 : scale;
    const gap = i === start ? 0 : px * (g.pair * Math.min(sx, positions[i - 1].scale) + gaps[i - start - 1]);
    const width = g.width * px * sx;
    x += gap;
    positions[i] = { x, width, scale: sx, gap };
    x += width;
  }
  if (x - trimEnd > layout.width + 1e-5) return;
  const marks: JpReading[] = [];
  for (const [index, span] of spans.entries()) {
    if (!span.item.rt.text) continue;
    const left = positions[span.start].x;
    const last = positions[span.end - 1];
    const width = last.x + last.width - left;
    // 只扣掉组内分摊的字距，保留光学字偶距和固定宽度字符的实际占宽。
    let before = width;
    for (let i = span.start; i < span.end - 1; i++) before -= gaps[i - start] * px;
    marks.push({
      ...span.item, center: left + width / 2, width,
      adjacent: !!spans[index - 1]?.item.rt.text,
      following: spans[index + 1]?.item.ruby.text,
      bodyWidthBeforeJustify: material ? undefined : before,
    });
  }
  const readings = planJpReadings(marks, layout);
  // 一行仅有一个普通空格时，左端已扣完它的宽度。
  if (readings) return { spans, positions, readings, width: x, trimStart, trimEnd: Math.min(x, trimEnd) };
}

type Segment = NonNullable<ReturnType<typeof measureSegment>>;
type Paragraph = NonNullable<ReturnType<typeof planJpParagraph>>;

function placeSegment(data: Segment, plan: Paragraph, layout: Layout, material: boolean) {
  const { glyphs, spans, newline } = data;
  const rows: Row[] = [];
  const positions: Placement[] = [];
  let cursor = 0;
  for (const { end, adjustment } of plan.lines) {
    const begin = cursor;
    while (cursor < spans.length && spans[cursor].start < end) cursor++;
    const row = planRow(glyphs, spans.slice(begin, cursor), positions, plan.scale, adjustment, layout, material);
    if (!row) return;
    rows.push(row);
  }
  rows.at(-1)!.newline = newline;
  return rows;
}

function emptyRow(newline?: TextItem): Row {
  return { spans: [], positions: [], readings: [], width: 0, trimStart: 0, trimEnd: 0, newline };
}

interface Choice {
  rows: Row[];
  lastScale: number;
  compression: number;
  score: number;
}

// 不缩短的段保留原来的字距。每个更短的行数先试原宽，连同注音一起验证。
function segmentChoices(data: Segment, normal: Paragraph | undefined, excess: number, layout: ParagraphLayout) {
  const { box, expand } = layout;
  const choices: Choice[] = [];
  if (!normal) return [{ rows: [emptyRow(data.newline)], lastScale: 1, compression: 0, score: 0 }];
  const add = (source: Segment, plan: Paragraph) => {
    const rows = placeSegment(source, plan, layout, false);
    if (!rows) return false;
    choices.push({ rows, lastScale: plan.scale, compression: (1 - plan.scale) ** 2, score: plan.score });
    return true;
  };
  add(data, normal);
  const count = normal.lines.length;
  if (count === 1) return choices;
  const tight = { ...data, glyphs: data.tightGlyphs };
  const min = Math.max(1, count - excess);
  for (const { count: n, plan } of tightJpParagraphs(tight.glyphs, tight.cuts, box, min, count - 1, expand)) {
    if (plan && add(tight, plan)) continue;
    const compressed = planJpParagraph(data.glyphs, data.cuts, box, n, expand);
    if (compressed?.lines.length === n) add(data, compressed);
  }
  return choices;
}

// 以省下的行数为状态。先最小化各段横压损失的平方和，再比较断点和字距。
function tightenBody(body: Segment[], layout: ParagraphLayout, limit: number) {
  const plans = [];
  let total = 0;
  let multiline = 0;
  for (const { glyphs, cuts } of body) {
    const normal = glyphs.length ? planJpParagraph(glyphs, cuts, layout.box, limit, layout.expand) : undefined;
    if (glyphs.length && normal?.scale !== 1) return;
    const count = normal?.lines.length ?? 1;
    total += count;
    if (count > 1) multiline++;
    plans.push(normal);
  }
  // 单行说明加一段长效果没有可互换的行数，沿用该效果自己的横压规则。
  const excess = total - limit;
  if (excess <= 0 || multiline < 2) return;

  let best = new Map<number, Choice>([[0, { score: 0, compression: 0, rows: [], lastScale: 1 }]]);
  for (const [index, data] of body.entries()) {
    const normal = plans[index];
    const count = normal?.lines.length ?? 1;
    const candidates = segmentChoices(data, normal, excess, layout);
    const next = new Map<number, Choice>();
    for (const [saved, prev] of best) {
      for (const candidate of candidates) {
        const savedLines = saved + count - candidate.rows.length;
        if (savedLines > excess) continue;
        const compression = prev.compression + candidate.compression;
        const score = prev.score + candidate.score;
        const current = next.get(savedLines);
        if (current && (compression > current.compression ||
          (compression === current.compression && score >= current.score))) continue;
        next.set(savedLines, { score, compression, rows: prev.rows.concat(candidate.rows), lastScale: candidate.lastScale });
      }
    }
    if (!next.size) return;
    best = next;
  }
  return best.get(excess);
}

function planRows(measured: Segment[], layout: ParagraphLayout, maxLines: number, options: JpParagraphOptions) {
  const { box, expand } = layout;
  const start = options.material === true ? 1 : 0;
  let canTighten = !options.pendulum && (options.shrink ?? jpParagraph.shrink) > 0 && measured.length - start > 1;
  const rows: Row[] = [];
  let lastScale = 1;
  let materialLines = 0;
  for (const [index, data] of measured.entries()) {
    if (index === start) materialLines = rows.length;
    if (!data.glyphs.length) {
      rows.push(emptyRow(data.newline));
      continue;
    }
    const remaining = maxLines - rows.length - (measured.length - index - 1);
    let plan = planJpParagraph(data.glyphs, data.cuts, box, remaining, expand);
    if (index < start && data.separateMaterial && plan && plan.lines.length > 1) {
      const single = planJpParagraph(data.glyphs, data.cuts, box, 1, expand);
      if (single) plan = single;
    }
    const hasOtherLines = index < measured.length - 1 || rows.length - materialLines > index - start;
    if (canTighten && index >= start && hasOtherLines && (!plan || plan.scale < 1)) {
      canTighten = false;
      const body = tightenBody(measured.slice(start), layout, maxLines - materialLines);
      if (body) return { rows: rows.slice(0, materialLines).concat(body.rows), lastScale: body.lastScale };
    }
    if (!plan) return;
    const placed = placeSegment(data, plan, layout, index < start);
    if (!placed) return;
    if (index === measured.length - 1) lastScale = plan.scale;
    rows.push(...placed);
  }
  return { rows, lastScale };
}

export function layoutJpEffect(
  segments: HardBreakSegment[], metrics: GlyphResolver, layout: Layout, options: JpParagraphOptions,
) {
  const maxLines = Math.floor(layout.height / layout.lineHeight + 1e-8);
  if (maxLines < segments.length) return;
  const box = layout.width * jpUnitsPerEm / layout.fontSize;
  const expand = options.pendulum ? jpParagraph.maxExpand : jpParagraph.expand;
  const shrink = options.shrink ?? jpParagraph.shrink;
  const maxShrink = options.shrink ?? jpParagraph.overflowShrink;
  const measured: Segment[] = [];
  for (const segment of segments) {
    const material = !!options.material && segments.length > 1 && !measured.length;
    const data = measureSegment(segment, metrics, layout.fontSize, shrink, maxShrink, material);
    if (!data) return;
    measured.push(data);
  }
  // 常规选行无解才放宽一次。复用实测字宽和安全净空，显式字距限制始终优先。
  let plan = planRows(measured, { ...layout, box, expand }, maxLines, options);
  if (!plan && options.shrink === undefined) {
    const tight = measured.map(data => ({ ...data, glyphs: data.tightGlyphs }));
    plan = planRows(tight, { ...layout, box, expand: jpParagraph.maxExpand }, maxLines, options);
  }
  // 所有段落及注音都适配后才提交，失败时原场景仍可按通用流程排版。
  if (!plan) return;
  for (const [line, row] of plan.rows.entries()) {
    const y = line * layout.lineHeight;
    for (const { item: { ruby }, start, end } of row.spans) {
      const first = row.positions[start];
      const last = row.positions[end - 1];
      const run = ruby.bodyRun;
      ruby.line = line;
      ruby.width = last.x + last.width - first.x;
      ruby.gapBefore = first.gap;
      ruby.paddingLeft = ruby.paddingRight = 0;
      ruby.rubyNode.x = first.x;
      ruby.rubyNode.y = y;
      ruby.rubyNode.scaleX = first.scale;
      if (!run) continue;
      // 同一注音下的多个字仍共用 Group，字缝调整落实到组内各个字的原点。
      run.width = ruby.width / first.scale;
      for (const [i, part] of run.segments.entries()) {
        const pos = row.positions[start + i];
        const sx = pos.scale / first.scale;
        part.node!.scaleX = sx;
        part.node!.x = (pos.x - first.x) / first.scale + (part.metric?.offset ?? 0) * layout.fontSize * sx;
      }
    }
    if (row.newline) {
      const { ruby } = row.newline;
      ruby.line = line;
      ruby.rubyNode.x = row.width;
      ruby.rubyNode.y = y;
    }
  }
  return plan;
}
