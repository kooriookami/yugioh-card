import { fixedScaleX, getBodyScaleX, type BodyLayout } from './body-scale.ts';
import { isWordSpace } from './en-paragraph.ts';
import { layoutAnnotationLines, type AnnotationOverhangLayout } from './annotation-overhang.ts';
import { LinePunctuation, type PunctuationLayout } from './line-punctuation.ts';
import type { BreakUnit } from './types.ts';

/** 硬换行由调用方处理。英文行尾词空跟随上一行，清理后不占行宽。 */
export const wrapsAtWidth = (body: BodyLayout, x: number, items: BreakUnit, itemWidth: number) =>
  body.width && x && x + itemWidth > body.width && !(body.enParagraph && isWordSpace(items));

/**
 * 只计算候选的行框高度。运算次序与逐项布局一致，不写入节点或 ruby 状态。
 * 行尾空格在 addLine 中被清理后 currentX 立即归零，因此高度试算无需修改空格。
 */
export const trialLayoutHeight = (
  body: BodyLayout, lineHeight: number, auto: number, layout?: PunctuationLayout, annotationOverhang?: AnnotationOverhangLayout,
) => {
  if (annotationOverhang) {
    const lineCount = layoutAnnotationLines(body, auto, annotationOverhang, layout);
    return lineCount ? (lineCount - 1) * lineHeight + lineHeight : 0;
  }

  const segments = body.hardBreakSegments;
  const linePunctuation = layout && new LinePunctuation();
  const itemPunctuation = layout && new LinePunctuation();
  let x = 0;
  let line = 0;
  let hasRuby = false;
  for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
    const fixed = fixedScaleX(body, segmentIndex);
    for (const items of segments[segmentIndex]) {
      hasRuby = true;
      if (items.some(({ ruby }) => ruby.text === '\n')) {
        x = 0;
        linePunctuation?.reset();
        line++;
        continue;
      }
      let itemWidth = 0;
      // 同时累计单元宽度和同行终点，保留逐项放置的浮点运算顺序。
      let nextX = x;
      itemPunctuation?.reset();
      for (const item of items) {
        const { ruby } = item;
        const scaleX = getBodyScaleX(ruby.text, fixed, auto);
        const bodyWidth = ruby.originalWidth * scaleX;
        const padding = (ruby.paddingLeft || 0) + (ruby.paddingRight || 0);
        const occupied = bodyWidth + padding;
        itemWidth += occupied;
        nextX += occupied;
        if (layout) itemPunctuation!.add(item, bodyWidth, occupied, scaleX, layout);
      }
      const reduction = linePunctuation?.reduction(itemPunctuation) ?? 0;
      if (wrapsAtWidth(body, x, items, itemWidth - reduction)) {
        x = itemWidth;
        linePunctuation?.reset();
        line++;
      } else x = nextX;
      if (itemPunctuation) linePunctuation!.append(itemPunctuation);
    }
  }
  // 保留 currentY + lineHeight 的运算次序，避免重组为 (line + 1) * lineHeight。
  return hasRuby ? line * lineHeight + lineHeight : 0;
};
