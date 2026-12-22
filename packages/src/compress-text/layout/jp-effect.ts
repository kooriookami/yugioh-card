import type { GlyphResolver } from '../glyph-metrics.ts';
import type { HardBreakSegment, JpReading, TextItem } from './types.ts';
import { distributeJpGaps, jpParagraph, planJpParagraph, tightJpParagraphs, type JpGlyph, type JpParagraphOptions } from './jp-paragraph.ts';
import { getJpReadingInsets, planJpReadings, type ReadingLayout } from './jp-readings.ts';

interface Layout extends ReadingLayout {
  height: number;
  lineHeight: number;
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
  paddingLeft: number;
  paddingRight: number;
  width: number;
  newline?: TextItem;
}

const fixed = /^[①-⑳●]$/u;

// 每个现有断行单元只提供一个合法断点。单元内单独绘制的字形仍可分配字距。
function measureSegment(segment: HardBreakSegment, metrics: GlyphResolver, fontSize: number, shrink: number, maxShrink: number) {
  const glyphs: JpGlyph[] = [];
  const spans: Span[] = [];
  const cuts = [0];
  let newline: TextItem | undefined;
  let rightRoom: number | undefined;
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
      for (let i = 0; i < count; i++) {
        const part = parts?.[i];
        const char = part?.text ?? ruby.text;
        // 混排中的原生单字（如 K9 的 9）复用实测宽度。多字塑形段、空白和组合字仍交回通用排版。
        if (Array.from(char).length !== 1 || /[\s\u200B\u2060]/u.test(char)) return;
        const prev = glyphs.at(-1);
        const pinned = fixed.test(char);
        const width = (part?.metric?.width ?? (part?.nativeWidth ?? ruby.originalWidth) / fontSize) * 1024;
        if (!(width > 0)) return;
        const pair = (i ? part?.gap : ruby.pairGapEm) ?? 0;
        const clearance = prev ? metrics.clearance!(prev.char, char) : 0;
        glyphs.push({
          char, width, pair: pair * 1024, fixed: pinned,
          room: pinned && prev?.fixed ? 0 : Math.max(0, Math.min(maxShrink, clearance - jpParagraph.clearance)),
          trimStart: i === 0 ? Math.max(0, ruby.punctuationSpacing?.start ?? 0) * 1024 : 0,
          trimEnd: i === count - 1 ? Math.max(0, ruby.punctuationSpacing?.end ?? 0) * 1024 : 0,
        });
      }
      if (rt.text) {
        if (!rt.width || rt.minWidth === undefined) return;
        const fitted = Math.max(rt.minWidth, Math.min(ruby.originalWidth, rt.width));
        const space = (ruby.originalWidth - fitted) * 512 / fontSize;
        if (rightRoom !== undefined) {
          const first = glyphs[start];
          first.room = Math.min(first.room, Math.max(0, rightRoom + first.pair + space));
        }
        rightRoom = space;
      } else rightRoom = undefined;
      spans.push({ item, start, end: glyphs.length });
    }
    if (glyphs.length > cuts.at(-1)!) cuts.push(glyphs.length);
  }
  // 先扣除笔画和读音的保护量，再分别限制常规行与紧排行。两种方案共用字形测量。
  const normal = maxShrink === shrink ? glyphs : glyphs.map(g => g.room > shrink ? { ...g, room: shrink } : g);
  return { glyphs: normal, tightGlyphs: glyphs, spans, cuts, newline };
}

function planRow(
  glyphs: JpGlyph[], spans: Span[], positions: Placement[], scale: number, adjustment: number,
  layout: Layout, material: boolean,
): Row | undefined {
  const start = spans[0].start;
  const end = spans.at(-1)!.end;
  const px = layout.fontSize * jpParagraph.emRatio / 1024;
  const trimStart = glyphs[start].trimStart * px * (glyphs[start].fixed ? 1 : scale);
  const trimEnd = glyphs[end - 1].trimEnd * px * (glyphs[end - 1].fixed ? 1 : scale);
  let paddingLeft = 0;
  let paddingRight = 0;
  for (;;) {
    const gaps = distributeJpGaps(glyphs, start, end, adjustment, scale);
    let x = paddingLeft - trimStart;
    for (let i = start; i < end; i++) {
      const g = glyphs[i];
      const sx = g.fixed ? 1 : scale;
      const gap = i === start ? 0 : px * (g.pair * Math.min(sx, positions[i - 1].scale) + gaps[i - start - 1]);
      const width = g.width * px * sx;
      x += gap;
      positions[i] = { x, width, scale: sx, gap };
      x += width;
    }
    const remaining = layout.width - (x + paddingRight - trimEnd);
    if (remaining < -1e-5) return;
    const marks: JpReading[] = [];
    for (const span of spans) {
      if (!span.item.rt.text) continue;
      const left = positions[span.start].x;
      const last = positions[span.end - 1];
      const width = last.x + last.width - left;
      // 只扣掉组内分摊的字距，保留光学字偶距和固定宽度字符的实际占宽。
      let before = width;
      for (let i = span.start; i < span.end - 1; i++) before -= gaps[i - start] * px;
      marks.push({
        ...span.item, center: left + width / 2, width,
        bodyWidthBeforeJustify: material ? undefined : before,
      });
    }
    const readings = planJpReadings(marks, layout);
    if (readings) {
      return { spans, positions, readings, width: x + paddingRight, trimStart, trimEnd, paddingLeft, paddingRight };
    }

    // 行边长注音先借用本行余白，再从可收紧的字缝腾出差额。只重排一次，保留断点和倍率。
    if (paddingLeft || paddingRight) return;
    const { left, right } = getJpReadingInsets(marks, layout, x - trimEnd);
    if (!left && !right) return;
    paddingLeft = left;
    paddingRight = right;
    adjustment -= Math.max(0, left + right - remaining) / px;
  }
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
  return { spans: [], positions: [], readings: [], width: 0, trimStart: 0, trimEnd: 0, paddingLeft: 0, paddingRight: 0, newline };
}

interface Choice {
  rows: Row[];
  lastScale: number;
  compression: number;
  score: number;
}

// 不缩短的段保留原来的字距。每个更短的行数先试原宽，连同注音一起验证。
function segmentChoices(data: Segment, normal: Paragraph | undefined, excess: number, box: number, layout: Layout, afterMaterial: boolean) {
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
  for (const { count: n, plan } of tightJpParagraphs(tight.glyphs, tight.cuts, box, min, count - 1)) {
    if (plan && add(tight, plan)) continue;
    const compressed = planJpParagraph(data.glyphs, data.cuts, box, n, afterMaterial);
    if (compressed?.lines.length === n) add(data, compressed);
  }
  return choices;
}

// 以省下的行数为状态。先最小化各段横压损失的平方和，再比较断点和字距。
function tightenBody(body: Segment[], layout: Layout, box: number, limit: number, material: boolean) {
  const plans = [];
  let total = 0;
  let multiline = 0;
  for (const { glyphs, cuts } of body) {
    const normal = glyphs.length ? planJpParagraph(glyphs, cuts, box, limit, false) : undefined;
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
    const candidates = segmentChoices(data, normal, excess, box, layout, material && index === 0);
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

// 所有段落及注音都适配后才提交，任一段无解时原场景可以继续按通用流程排版。
function planRows(segments: HardBreakSegment[], metrics: GlyphResolver, layout: Layout, options: JpParagraphOptions) {
  const em = layout.fontSize * jpParagraph.emRatio;
  const box = layout.width * 1024 / em;
  const expand = options.pendulum ? jpParagraph.pendulumExpand : jpParagraph.expand;
  const maxLines = Math.floor(layout.height / layout.lineHeight + 1e-8);
  if (maxLines < segments.length) return;
  const start = options.material ? 1 : 0;
  const shrink = options.shrink ?? jpParagraph.shrink;
  let canTighten = !options.pendulum && shrink > 0 && segments.length - start > 1;
  const maxShrink = canTighten ? options.shrink ?? jpParagraph.overflowShrink : shrink;
  const measured: Segment[] = [];
  for (const segment of segments) {
    const data = measureSegment(segment, metrics, layout.fontSize, shrink, maxShrink);
    if (!data) return;
    measured.push(data);
  }
  const rows: Row[] = [];
  let lastScale = 1;
  let materialLines = 0;
  for (const [index, data] of measured.entries()) {
    if (index === start) materialLines = rows.length;
    if (!data.glyphs.length) {
      rows.push(emptyRow(data.newline));
      continue;
    }
    const remaining = maxLines - rows.length - (segments.length - index - 1);
    const plan = planJpParagraph(data.glyphs, data.cuts, box, remaining, !!options.material && index === 1, expand);
    const hasOtherLines = index < measured.length - 1 || rows.length - materialLines > index - start;
    if (canTighten && index >= start && hasOtherLines && (!plan || plan.scale < 1)) {
      canTighten = false;
      const body = tightenBody(measured.slice(start), layout, box, maxLines - materialLines, !!options.material);
      if (body) return { rows: rows.slice(0, materialLines).concat(body.rows), lastScale: body.lastScale };
    }
    if (!plan) return;
    const placed = placeSegment(data, plan, layout, index < start);
    if (!placed) return;
    if (index === segments.length - 1) lastScale = plan.scale;
    rows.push(...placed);
  }
  return { rows, lastScale };
}

export function layoutJpEffect(
  segments: HardBreakSegment[], metrics: GlyphResolver, layout: Layout, options: JpParagraphOptions,
) {
  const plan = planRows(segments, metrics, layout, options);
  if (!plan) return;
  for (const [line, row] of plan.rows.entries()) {
    const y = line * layout.lineHeight;
    for (const [index, { item: { ruby }, start, end }] of row.spans.entries()) {
      const first = row.positions[start];
      const last = row.positions[end - 1];
      const run = ruby.bodyRun;
      ruby.line = line;
      ruby.width = last.x + last.width - first.x;
      ruby.gapBefore = first.gap;
      ruby.paddingLeft = index === 0 ? row.paddingLeft : 0;
      ruby.paddingRight = index === row.spans.length - 1 ? row.paddingRight : 0;
      ruby.rubyNode.x = first.x;
      ruby.rubyNode.y = y;
      ruby.rubyNode.scaleX = run ? first.scale : first.scale * jpParagraph.emRatio;
      if (!run) continue;
      // 同一注音下的多个字仍共用 Group，字缝调整落实到组内各个字的原点。
      run.width = ruby.width / first.scale;
      for (const [i, part] of run.segments.entries()) {
        const pos = row.positions[start + i];
        const sx = pos.scale * jpParagraph.emRatio / first.scale;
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
