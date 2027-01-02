import type { HardBreakSegment, TextSettings } from './types.ts';

export const unscaledSymbols = '●①②③④⑤⑥⑦⑧⑨⑩';
export const segmentScaleSteps = 1000;

/** 指定单行段和简中正文按千分位取能容纳文字的最大倍率，0 表示无解。 */
export function fitSegmentScale(fits: (scale: number) => boolean) {
  if (fits(1)) return 1;
  let low = 0, high = segmentScaleSteps;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (fits(mid / segmentScaleSteps)) low = mid;
    else high = mid;
  }
  return low / segmentScaleSteps;
}

export const rtStretchTargetWidthRatio = 0.9;
export const minRtScaleX = 0.6; // 通用排版的常规注音压缩下限。

export const getFittedRtWidth = (bodyWidth: number, rtWidth: number, minRtWidth: number) =>
  rtWidth > bodyWidth ? Math.max(bodyWidth, minRtWidth) : rtWidth;

export const getRtStretchSpacing = (bodyWidth: number, rtWidth: number, gapCount: number, maxSpacing: number) =>
  gapCount > 0 ? Math.max(0, Math.min((bodyWidth * rtStretchTargetWidthRatio - rtWidth) / gapCount, maxSpacing)) : 0;

export interface BodyLayout extends Pick<TextSettings, 'width' | 'enParagraph'> {
  hardBreakSegments: readonly HardBreakSegment[];
  segmentScaleX: ReadonlyMap<number, number>;
}

/** 独立段取自身倍率，通用排版的前缀固定为 1，其余段跟随自动倍率。 */
export const fixedScaleX = (body: BodyLayout, index: number) =>
  body.segmentScaleX.get(index) ?? (body.enParagraph || index === body.hardBreakSegments.length - 1 ? undefined : 1);

export const getBodyScaleX = (text: string, fixed: number | undefined, auto: number) =>
  fixed ?? (unscaledSymbols.includes(text) ? 1 : auto);
