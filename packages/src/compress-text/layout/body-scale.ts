export const lastSegmentUnscaledSymbols = '●①②③④⑤⑥⑦⑧⑨⑩';
export const rtStretchTargetWidthRatio = 0.9;
export const minRtScaleX = 0.6; // 通用排版的常规注音压缩下限。

export const getFittedRtWidth = (bodyWidth: number, rtWidth: number, minRtWidth: number) =>
  rtWidth > bodyWidth ? Math.max(bodyWidth, minRtWidth) : rtWidth;

export const getRtStretchSpacing = (bodyWidth: number, rtWidth: number, gapCount: number, maxSpacing: number) =>
  gapCount > 0 ? Math.max(0, Math.min((bodyWidth * rtStretchTargetWidthRatio - rtWidth) / gapCount, maxSpacing)) : 0;

/** 指定段的单行倍率优先，末段的自动倍率只作用于可压缩正文。 */
export const getBodyScaleX = (text: string, segmentScaleX: number | undefined, isLastSegment: boolean, lastSegmentScaleX: number) => {
  if (segmentScaleX !== undefined) return segmentScaleX;
  if (isLastSegment && !lastSegmentUnscaledSymbols.includes(text)) return lastSegmentScaleX;
  return 1;
};
