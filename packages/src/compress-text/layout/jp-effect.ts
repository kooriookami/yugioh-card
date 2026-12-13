import type { GlyphResolver } from '../glyph-metrics.ts';
import type { HardBreakSegment, TextItem } from './types.ts';
import { distributeJpGaps, jpParagraph, planJpParagraph, type JpGlyph, type JpParagraphOptions } from './jp-paragraph.ts';
import { planJpReadings, type JpReading } from './jp-readings.ts';

interface Layout {
  width: number;
  height: number;
  fontSize: number;
  fontSizeScale: number;
  lineHeight: number;
  maxLetterSpacing: number;
  rtOffset: number;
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

// 每个现有断行单元只提供一个合法断点。单元内单独绘制的字形仍可分配字距。
function measureSegment(segment: HardBreakSegment, metrics: GlyphResolver, fontSize: number, shrink: number) {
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
        // 原生塑形段、空白和组合字保留通用引擎的测量及行尾处理。
        if (Array.from(char).length !== 1 || /[\s\u200B\u2060]/u.test(char) || (part && !part.metric)) return;
        const prev = glyphs.at(-1);
        const pinned = fixed.test(char);
        const width = (part?.metric?.width ?? ruby.originalWidth / fontSize) * 1024;
        const pair = (i ? part?.gap : ruby.pairGapEm) ?? 0;
        const clearance = prev ? metrics.clearance!(prev.char, char) : 0;
        glyphs.push({
          char, width, pair: pair * 1024, fixed: pinned,
          room: pinned && prev?.fixed ? 0 : Math.max(0, Math.min(shrink, clearance - jpParagraph.clearance)),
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
  return { glyphs, spans, cuts, newline };
}

// 所有段落及注音都适配后才提交，任一段无解时原场景可以继续按通用流程排版。
function planRows(segments: HardBreakSegment[], metrics: GlyphResolver, layout: Layout, options: JpParagraphOptions) {
  const em = layout.fontSize * jpParagraph.emRatio;
  const px = em / 1024;
  const maxLines = Math.floor(layout.height / layout.lineHeight + 1e-8);
  if (maxLines < segments.length) return;
  const rows: Row[] = [];
  let lastScale = 1;
  for (const [index, segment] of segments.entries()) {
    const data = measureSegment(segment, metrics, layout.fontSize, options.shrink ?? jpParagraph.shrink);
    if (!data) return;
    const { glyphs, spans, cuts, newline } = data;
    if (!glyphs.length) {
      rows.push({ spans: [], positions: [], readings: [], width: 0, trimStart: 0, trimEnd: 0, newline });
      continue;
    }
    const remaining = maxLines - rows.length - (segments.length - index - 1);
    const plan = planJpParagraph(glyphs, cuts, layout.width / px, remaining,
      !!options.material && index === 1, options.compact);
    if (!plan) return;
    const { scale } = plan;
    if (index === segments.length - 1) lastScale = scale;
    const positions: Placement[] = [];
    let cursor = 0;
    for (const { start, end, adjustment } of plan.lines) {
      const gaps = distributeJpGaps(glyphs, start, end, adjustment, scale);
      const trimStart = glyphs[start].trimStart * px * (glyphs[start].fixed ? 1 : scale);
      const trimEnd = glyphs[end - 1].trimEnd * px * (glyphs[end - 1].fixed ? 1 : scale);
      let x = -trimStart;
      for (let i = start; i < end; i++) {
        const g = glyphs[i];
        const sx = g.fixed ? 1 : scale;
        const gap = i === start ? 0 : px * (g.pair * Math.min(sx, positions[i - 1].scale) + gaps[i - start - 1]);
        const width = g.width * px * sx;
        x += gap;
        positions.push({ x, width, scale: sx, gap });
        x += width;
      }
      const begin = cursor;
      const marks: JpReading[] = [];
      while (cursor < spans.length && spans[cursor].start < end) {
        const span = spans[cursor++];
        if (!span.item.rt.text) continue;
        const left = positions[span.start].x;
        const last = positions[span.end - 1];
        const width = last.x + last.width - left;
        marks.push({ rt: span.item.rt, center: left + width / 2, width });
      }
      const readings = planJpReadings(marks, layout.width, em, layout.fontSizeScale, layout.maxLetterSpacing);
      if (!readings || x - trimEnd > layout.width + 1e-5) return;
      rows.push({ spans: spans.slice(begin, cursor), positions, readings, width: x, trimStart, trimEnd });
    }
    rows.at(-1)!.newline = newline;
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
      ruby.rubyNode.scaleX = run ? first.scale : first.scale * jpParagraph.emRatio;
      if (!run) continue;
      // 同一注音下的多个字仍共用 Group，字缝调整落实到组内各个字的原点。
      run.width = ruby.width / first.scale;
      for (const [i, part] of run.segments.entries()) {
        const pos = row.positions[start + i];
        const sx = pos.scale * jpParagraph.emRatio / first.scale;
        part.node!.scaleX = sx;
        part.node!.x = (pos.x - first.x) / first.scale + part.metric!.offset * layout.fontSize * sx;
      }
    }
    for (const { rt, center, scale, spacing } of row.readings) {
      const node = rt.rtNode!;
      node.x = center;
      node.y = y + layout.rtOffset;
      node.scaleX = scale;
      node.letterSpacing = spacing;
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
