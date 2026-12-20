import { getBodyScaleX, getFittedRtWidth, getRtStretchSpacing } from './body-scale.ts';
import { isInvisibleLayoutText, LinePunctuation, type PunctuationLayout } from './line-punctuation.ts';
import type { BreakUnit, HardBreakSegment, RubyLayout, TextItem } from './types.ts';

export interface AnnotationOverhangLayout {
  fontSize: number;
  maxOverhang: number;
  /** 日文正文允许读音向行框外借用的宽度。 */
  edgeOverhang?: number;
  maxLetterSpacing: number;
  strokeOutset: number;
}

/** 相邻两组注音共用一段空白，每组以两侧可借宽度的较小值确定补白。 */
export class AnnotationLine {
  readonly punctuation = new LinePunctuation();
  advance = 0;
  #previousScale?: number;
  #lastRuby?: RubyLayout;
  #lastEnd = 0;
  #lastOutset = 0;
  #lastBorrowLeft = 0;
  #trailingSpace = 0;
  #layout: AnnotationOverhangLayout;
  #punctuationLayout?: PunctuationLayout;
  #commit: boolean;

  constructor(layout: AnnotationOverhangLayout, punctuationLayout?: PunctuationLayout, commit = false) {
    this.#layout = layout;
    this.#punctuationLayout = punctuationLayout;
    this.#commit = commit;
  }

  reset() {
    this.punctuation.reset();
    this.advance = this.#lastEnd = this.#lastOutset = this.#lastBorrowLeft = this.#trailingSpace = 0;
    this.#lastRuby = undefined;
    this.#previousScale = undefined;
  }

  #padding(borrowRight: number) {
    return Math.max(0, this.#lastOutset) - Math.min(this.#lastBorrowLeft, borrowRight);
  }

  get #endPadding() {
    const available = this.advance - this.#lastEnd - (this.punctuation.end ?? 0) - this.#trailingSpace;
    return this.#padding(Math.max(0, available + (this.#layout.edgeOverhang ?? 0)));
  }

  get width() {
    return this.advance + this.#endPadding * 2 - this.punctuation.reduction();
  }

  /** 后续正文最多让最后一组注音借满左侧额度，已确定的补白继续占宽。 */
  get minimumWidth() {
    return this.advance + this.#padding(this.#lastBorrowLeft) * 2
      - (this.punctuation.start ?? 0) - (this.punctuation.end ?? 0) - this.#trailingSpace;
  }

  finish() {
    this.#writeLastPadding(this.#endPadding);
  }

  #writeLastPadding(padding: number) {
    if (!this.#commit || !this.#lastRuby) return;
    this.#lastRuby.paddingLeft = this.#lastRuby.paddingRight = padding;
  }

  addItems(items: BreakUnit, segmentScaleX?: number, lastSegmentScaleX = 1) {
    for (const item of items) {
      if (item.ruby.text === '\n') continue;
      this.#add(item, getBodyScaleX(item.ruby.text, segmentScaleX, true, lastSegmentScaleX));
    }
  }

  #add(item: TextItem, scaleX: number) {
    const { ruby, rt } = item;
    // 字偶只属于同一行。末段有不缩放的符号时，按较小倍率调整间隔。
    const gap = ruby.pairGapEm && this.#previousScale !== undefined
      ? ruby.pairGapEm * this.#layout.fontSize * Math.min(this.#previousScale, scaleX) : 0;
    this.#previousScale = scaleX;
    this.advance += gap;
    if (this.#commit) ruby.gapBefore = gap;
    const bodyWidth = ruby.originalWidth * scaleX;
    const occupied = bodyWidth + (rt.minWidth === undefined ? (ruby.paddingLeft || 0) + (ruby.paddingRight || 0) : 0);
    if (this.#punctuationLayout) this.punctuation.add(item, bodyWidth, occupied, scaleX, this.#punctuationLayout);
    if (!isInvisibleLayoutText(ruby.text)) {
      this.#trailingSpace = ruby.text === ' ' && !ruby.atomic ? this.#trailingSpace + occupied : 0;
    }

    if (rt.width === undefined || !rt.minWidth) {
      this.advance += occupied;
      return;
    }

    const { maxOverhang, maxLetterSpacing, strokeOutset } = this.#layout;
    const fittedWidth = getFittedRtWidth(bodyWidth, rt.width, rt.spacedLetter ? 0 : rt.minWidth);
    const gaps = rt.stretchGaps ?? 0;
    const stretch = getRtStretchSpacing(bodyWidth, rt.width, gaps, maxLetterSpacing) * gaps * (rt.stretchGapRatio ?? 1);
    const outset = (fittedWidth + stretch - bodyWidth) / 2 + strokeOutset * (rt.width ? fittedWidth / rt.width : 1);
    const requestedLeft = Math.min(Math.max(0, outset), maxOverhang);
    let borrowLeft: number;
    if (this.#lastRuby) {
      const available = this.advance - this.#lastEnd + Math.max(0, -this.#lastOutset) + Math.max(0, -outset);
      // 负字距可以让正文的笔画交错，但不能让两组注音重叠。
      if (available < 0 && gap < 0) {
        const correction = Math.min(-available, -gap);
        this.advance += correction;
        if (this.#commit) ruby.gapBefore = gap + correction;
      }
      const requestedRight = Math.min(Math.max(0, this.#lastOutset), maxOverhang);
      const requested = requestedRight + requestedLeft;
      const share = requested ? Math.min(1, Math.max(0, available) / requested) : 0;
      const padding = this.#padding(requestedRight * share);
      this.advance += padding * 2;
      this.#writeLastPadding(padding);
      borrowLeft = requestedLeft * share;
    } else {
      const available = this.advance - (this.punctuation.start ?? 0) + (this.#layout.edgeOverhang ?? 0);
      borrowLeft = Math.min(requestedLeft, Math.max(0, available));
    }

    this.advance += bodyWidth;
    this.#lastRuby = ruby;
    this.#lastEnd = this.advance;
    this.#lastOutset = outset;
    this.#lastBorrowLeft = borrowLeft;
  }
}

type VisitLine = (segmentIndex: number, start: number, end: number, wrapped: boolean, hardBreak?: BreakUnit) => void;

/** 共用候选行宽来断行。只有确定属于同行的正文才提供借位空间。 */
export const layoutAnnotationLines = (
  segments: readonly HardBreakSegment[], width: number, segmentScales: ReadonlyMap<number, number>, lastSegmentScaleX: number,
  layout: AnnotationOverhangLayout, punctuation?: PunctuationLayout, visitLine?: VisitLine,
) => {
  const line = new AnnotationLine(layout, punctuation);
  let lineCount = 1;
  let hasItems = false;
  for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
    const segment = segments[segmentIndex];
    const lastItems = segment.at(-1);
    if (!lastItems) continue;
    hasItems = true;
    const endsWithBreak = lastItems.some(({ ruby }) => ruby.text === '\n');
    const segmentEnd = segment.length - Number(endsWithBreak);
    const segmentScale = segmentScales.get(segmentIndex);
    const lastScale = segmentIndex === segments.length - 1 ? lastSegmentScaleX : 1;
    let start = 0;
    do {
      line.reset();
      let fittingEnd = start;
      let firstNonEmpty = start;
      for (let index = start; index < segmentEnd; index++) {
        line.addItems(segment[index], segmentScale, lastScale);
        const occupiedWidth = line.width;
        if (firstNonEmpty === start && (line.advance || occupiedWidth)) firstNonEmpty = index + 1;
        if (!width || occupiedWidth <= width) fittingEnd = index + 1;
        // 右侧邻字可能减少两边的补白，候选行暂时超宽时仍可继续试排。
        else if (line.minimumWidth > width) break;
      }
      const end = Math.max(fittingEnd, firstNonEmpty);
      const wrapped = end < segmentEnd || endsWithBreak;
      const hardBreak = end === segmentEnd && endsWithBreak ? lastItems : undefined;
      visitLine?.(segmentIndex, start, end, wrapped, hardBreak);
      if (wrapped) lineCount++;
      start = end;
    } while (start < segmentEnd);
  }
  return hasItems ? lineCount : 0;
};
